const puppeteer = require('puppeteer');
const cheerio = require('cheerio');
const axios = require('axios');
const fs = require('fs');
const path = require('path');

/**
 * Scrape products from a category using Puppeteer (for JS-rendered sites)
 */
async function scrapeWithPuppeteer(categoryUrl, selectors, websiteName, options = {}) {
  console.log(`Scraping ${websiteName} - ${categoryUrl} with Puppeteer...`);
  
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    const page = await browser.newPage();
    await page.setUserAgent(options.userAgent || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
    if (options.navigationTimeout) page.setDefaultNavigationTimeout(options.navigationTimeout);
    
    await page.goto(categoryUrl, { 
      waitUntil: options.waitUntil || 'domcontentloaded',
      timeout: options.navigationTimeout || 60000
    });

    // Optional wait after navigation
    if (options.waitTime) {
      await sleep(options.waitTime);
    }

    // Optional scroll to bottom (for lazy-loaded content)
    if (options.scrollToBottom) {
      const steps = options.maxScrollSteps || 6;
      for (let i = 0; i < steps; i++) {
        await page.evaluate(() => {
          window.scrollBy(0, window.innerHeight);
        });
        await sleep(500);
      }
    }

    // Wait for products to load
    const waitForMs = Math.min((options.navigationTimeout || 60000) / 2, 20000);
    await page.waitForSelector(selectors.productList, { timeout: waitForMs }).catch(() => {
      console.log(`Warning: Could not find products with selector: ${selectors.productList}`);
    });

    // Log how many product containers were found in the DOM
    try {
      const count = await page.$$eval(selectors.productList, els => els.length);
      console.log(`Product containers found: ${count}`);
    } catch (_) { /* ignore */ }

    // Get page content
    const content = await page.content();
    const products = extractProducts(content, selectors, categoryUrl);

    await browser.close();
    console.log(`Found ${products.length} products`);
    if (products.length === 0) {
      await saveDebugHtml(content, websiteName);
      console.log('Saved debug HTML snapshot to help adjust selectors.');
    }
    return { products, html: content };
  } catch (error) {
    await browser.close();
    console.error(`Error scraping ${categoryUrl}:`, error.message);
    return { products: [], html: '' };
  }
}

/**
 * Scrape products using Axios and Cheerio (for static sites)
 */
async function scrapeWithAxios(categoryUrl, selectors, websiteName, options = {}) {
  console.log(`Scraping ${websiteName} - ${categoryUrl} with Axios...`);

  try {
    const response = await axios.get(categoryUrl, {
      headers: {
        'User-Agent': options.userAgent || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      }
    });

    const products = extractProducts(response.data, selectors, categoryUrl);
    console.log(`Found ${products.length} products`);
    return { products, html: response.data };
  } catch (error) {
    console.error(`Error scraping ${categoryUrl}:`, error.message);
    return { products: [], html: '' };
  }
}

/**
 * Extract products from HTML content using Cheerio
 */
function extractProducts(html, selectors, baseUrl = '') {
  const $ = cheerio.load(html);
  const products = [];

  $(selectors.productList).each((index, element) => {
    const $element = $(element);
    
    // Extract product information
    const name = $element.find(selectors.productName).first().text().trim();

    const priceEl = $element.find(selectors.productPrice).first();
    const priceAttr = priceEl.attr('content') || priceEl.attr('data-price') || priceEl.attr('data-price-amount') || priceEl.attr('data-product-price');
    const priceTextRaw = priceEl.text();
    const priceText = priceTextRaw ? priceTextRaw.replace(/\s+/g, ' ').trim() : '';
  const price = parsePrice(priceAttr || priceText);
  const capturedPriceText = priceText || (priceAttr !== undefined ? String(priceAttr) : '');

    const relativeUrl = $element.find(selectors.productUrl).first().attr('href');
  const url = buildAbsoluteUrl(baseUrl, relativeUrl);
    const sku = $element.find(selectors.productSku).text().trim();
    
    // Enhanced stock detection
    const elementText = $element.text().toLowerCase();
    const elementHtml = $element.html().toLowerCase();
    
    // Check out of stock indicator
    const hasOutOfStockElement = $element.find(selectors.outOfStock).length > 0;
    
    // Check for out of stock keywords in text
    const outOfStockKeywords = [
      'out of stock', 'sold out', 'rupture', 'rupture de stock',
      'épuisé', 'epuise', 'indisponible', 'unavailable',
      'hors stock', 'non disponible', 'not available'
    ];
    
    const hasOutOfStockText = outOfStockKeywords.some(keyword => 
      elementText.includes(keyword) || elementHtml.includes(keyword)
    );
    
    // Check for in-stock indicators
    const inStockKeywords = [
      'in stock', 'en stock', 'disponible', 'available',
      'ajouter au panier', 'add to cart', 'acheter'
    ];
    
    const hasInStockIndicator = inStockKeywords.some(keyword => 
      elementText.includes(keyword) || elementHtml.includes(keyword)
    );
    
    // Determine stock status
    let inStock = true;
    if (hasOutOfStockElement || hasOutOfStockText) {
      inStock = false;
    } else if (!hasInStockIndicator && price === null) {
      // If no price and no stock indicator, likely out of stock
      inStock = false;
    }

    // Only add if we have at least a name
    if (name) {
      products.push({
        name,
        price,
        priceText: capturedPriceText,
        url,
        sku,
        inStock
      });
    }
  });

  return products;
}

/**
 * Parse price from text (handles various formats)
 */
function parsePrice(value) {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'number') return value;

  let str = String(value).trim();
  if (!str) return 0;

  // Replace HTML entities and uncommon spaces
  str = str.replace(/&nbsp;/gi, ' ');
  str = str.replace(/[\u00A0\u202F\u2007\u2009\s]/g, '');

  // Remove currency symbols and keep only digits, separators and minus sign
  str = str.replace(/[^0-9.,-]/g, '');
  if (!str) return 0;

  // If we now have a simple integer or decimal with dot, parse directly
  if (/^-?\d+(\.\d+)?$/.test(str)) {
    return parseFloat(str);
  }

  const hasDot = str.includes('.');
  const hasComma = str.includes(',');

  if (hasDot && hasComma) {
    // e.g. 2,299.00 or 2.299,00 depending on locale.
    // Determine which separator is at the end to treat as decimal.
    if (str.lastIndexOf('.') > str.lastIndexOf(',')) {
      // Dot is decimal: remove commas
      str = str.replace(/,/g, '');
    } else {
      // Comma is decimal: remove dots, change comma to dot
      str = str.replace(/\./g, '');
      str = str.replace(/,/g, '.');
    }
  } else if (hasComma) {
    // Determine if comma is decimal separator
    const commaIndex = str.lastIndexOf(',');
    const decimals = str.length - commaIndex - 1;
    if (decimals > 0 && decimals <= 2) {
      str = str.replace(/,/g, '.');
    } else {
      // Thousands separator
      str = str.replace(/,/g, '');
    }
  } else if (hasDot) {
    const dotMatches = str.match(/\./g) || [];
    if (dotMatches.length > 1) {
      // Assume dot was thousands separator
      str = str.replace(/\./g, '');
    }
  }

  const price = parseFloat(str);
  return isNaN(price) ? 0 : price;
}

/**
 * Fetch product references from detail pages
 */
async function enrichWithReferences(products, detailSelectors, websiteName, usePuppeteer, baseUrl) {
  console.log(`Fetching references for ${products.length} products from ${websiteName}...`);
  
  const browser = usePuppeteer ? await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  }) : null;

  let fetched = 0;
  const batchSize = 5;
  
  for (let i = 0; i < products.length; i += batchSize) {
    const batch = products.slice(i, Math.min(i + batchSize, products.length));
    
    await Promise.all(batch.map(async (product) => {
      if (!product.url) return;
      
      try {
        const fullUrl = buildAbsoluteUrl(baseUrl, product.url);
        let html;
        
        if (usePuppeteer && browser) {
          const page = await browser.newPage();
          await page.setUserAgent(globalScrapeOptions.userAgent || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36');
          await page.goto(fullUrl, { 
            waitUntil: 'domcontentloaded',
            timeout: 30000 
          }).catch(() => {});
          html = await page.content();
          await page.close();
        } else {
          const response = await axios.get(fullUrl, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
            timeout: 30000
          }).catch(() => ({ data: '' }));
          html = response.data;
        }
        
        if (html) {
          const $ = cheerio.load(html);
          const refElement = $(detailSelectors.productReference).first();
          let reference = refElement.text().trim();
          
          // Clean up reference text (remove label like "Reference:" or "Référence:")
          reference = reference
            .replace(/reference\s*:?\s*/gi, '')
            .replace(/référence\s*:?\s*/gi, '')
            .trim();
          
          if (reference) {
            product.reference = reference;
            fetched++;
          }
        }
      } catch (error) {
        // Silently continue on error
      }
    }));
    
    // Progress update
    if ((i + batchSize) % 20 === 0 || (i + batchSize) >= products.length) {
      console.log(`Progress: ${Math.min(i + batchSize, products.length)}/${products.length} products processed`);
    }
    
    // Small delay between batches to avoid overwhelming the server
    await sleep(500);
  }
  
  if (browser) {
    await browser.close();
  }
  
  console.log(`Successfully fetched ${fetched} references out of ${products.length} products\n`);
}

/**
 * Main scraping function
 */
async function scrapeCategory(categoryUrl, selectors, websiteName, usePuppeteer = false, paginationConfig, detailSelectors = null, baseUrl = '', filterOutOfStock = false) {
  if (!paginationConfig || !paginationConfig.enabled) {
    const result = await fetchPage(categoryUrl, selectors, websiteName, usePuppeteer);
    let products = result.products;
    
    // Filter out-of-stock products if requested
    if (filterOutOfStock) {
      const beforeCount = products.length;
      products = products.filter(p => p.inStock);
      console.log(`Filtered out ${beforeCount - products.length} out-of-stock products (${products.length} remaining)`);
    }
    
    if (detailSelectors && products.length > 0) {
      await enrichWithReferences(products, detailSelectors, websiteName, usePuppeteer, baseUrl);
    }
    return products;
  }

  const results = [];
  const seen = new Set();
  const startPage = paginationConfig.startPage || 1;
  const maxPages = paginationConfig.maxPages || 20;

  for (let page = startPage; page <= maxPages; page++) {
    const pageUrl = buildPagedUrl(categoryUrl, paginationConfig, page, startPage);
    console.log(`--> Pagination page ${page}: ${pageUrl}`);

    const pageLabel = page === startPage ? websiteName : `${websiteName} (page ${page})`;
    const { products, html } = await fetchPage(pageUrl, selectors, pageLabel, usePuppeteer);

    if (html && shouldStop(html, paginationConfig.stopConditions)) {
      console.log('Stop condition detected on this page. Ending pagination.');
      break;
    }

    if (!products.length) {
      console.log('No products found on this page. Ending pagination.');
      break;
    }

    let addedThisPage = 0;
    for (const product of products) {
      // Skip out-of-stock products if filtering is enabled
      if (filterOutOfStock && !product.inStock) {
        continue;
      }
      
      const keyBase = product.url || `${product.name}|${product.priceText}`;
      const key = `${page}|${keyBase}`;
      if (!seen.has(key)) {
        seen.add(key);
        results.push(product);
        addedThisPage++;
      }
    }
    console.log(`Added ${addedThisPage} new products from this page (total ${results.length}).`);

    // If this page returned identical count but no new products (all duplicates), stop to avoid loops
    if (addedThisPage === 0) {
      console.log('No new products added from this page. Ending pagination.');
      break;
    }
  }

  // Fetch references from detail pages if needed
  if (detailSelectors && results.length > 0) {
    console.log(`\n--- Fetching product references from detail pages ---`);
    await enrichWithReferences(results, detailSelectors, websiteName, usePuppeteer, baseUrl);
  }

  return results;
}

// A simple way to provide options from config without circular imports
let globalScrapeOptions = {};
function setScrapeOptions(options) {
  globalScrapeOptions = options || {};
}

async function saveDebugHtml(html, websiteName) {
  try {
    const folder = path.join(process.cwd(), 'reports', 'debug_html');
    if (!fs.existsSync(folder)) fs.mkdirSync(folder, { recursive: true });
    const safeName = websiteName.replace(/[^a-z0-9-_]+/gi, '_').slice(0, 50);
    const file = path.join(folder, `${safeName}_${Date.now()}.html`);
    fs.writeFileSync(file, html, 'utf-8');
  } catch (_) { /* ignore */ }
}

function sleep(ms) {
  return new Promise(res => setTimeout(res, ms));
}

async function fetchPage(url, selectors, websiteName, usePuppeteer) {
  if (usePuppeteer) {
    return await scrapeWithPuppeteer(url, selectors, websiteName, globalScrapeOptions);
  }
  return await scrapeWithAxios(url, selectors, websiteName, globalScrapeOptions);
}

function buildPagedUrl(baseUrl, paginationConfig, page, startPage) {
  if (page === startPage) {
    return baseUrl;
  }

  if (paginationConfig.type === 'pageSuffix') {
    const template = paginationConfig.suffixTemplate || '/page/{page}/';
    const suffix = template.replace('{page}', page);
    if (baseUrl.endsWith('/')) {
      return `${baseUrl.replace(/\/+$/, '')}${suffix}`;
    }
    return `${baseUrl}${suffix}`;
  }

  if (paginationConfig.type === 'queryParam') {
    const param = paginationConfig.paramName || 'page';
    try {
      const url = new URL(baseUrl);
      url.searchParams.set(param, page);
      return url.toString();
    } catch (_) {
      const separator = baseUrl.includes('?') ? '&' : '?';
      return `${baseUrl}${separator}${param}=${page}`;
    }
  }

  if (paginationConfig.type === 'custom' && typeof paginationConfig.buildUrl === 'function') {
    return paginationConfig.buildUrl(baseUrl, page);
  }

  return baseUrl;
}

function shouldStop(html, stopConditions = []) {
  if (!stopConditions.length) return false;
  const $ = cheerio.load(html);

  return stopConditions.some(condition => {
    if (!condition.selector) return false;
    const elements = $(condition.selector);
    if (!elements.length) return false;
  if (!condition.textIncludes) return true;
  const needle = condition.textIncludes.toLowerCase();
  const textMatch = elements.toArray().some(el => $(el).text().replace(/\s+/g, ' ').trim().toLowerCase().includes(needle));
    return textMatch;
  });
}

function buildAbsoluteUrl(baseUrl, relativeUrl) {
  if (!relativeUrl) return relativeUrl;
  try {
    return new URL(relativeUrl, baseUrl).toString();
  } catch (_) {
    return relativeUrl;
  }
}

module.exports = {
  scrapeCategory,
  scrapeWithPuppeteer,
  scrapeWithAxios,
  setScrapeOptions
};
