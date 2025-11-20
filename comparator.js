const { fuzzy } = require('fast-fuzzy');
const fuzzball = require('fuzzball');

/**
 * Compare products from two websites and find differences
 */

/**
 * Find matching products between two lists
 * Matches ONLY by product reference (SKU)
 */
function findMatches(products1, products2) {
  const matches = [];
  const unmatched1 = [];
  const unmatched2 = [...products2];

  products1.forEach(product1 => {
    // Only match by reference - skip if no reference
    if (!product1.reference || !product1.reference.trim()) {
      unmatched1.push(product1);
      return;
    }

    // Try to find a match in products2 by reference only
    const matchIndex = unmatched2.findIndex(product2 => 
      product2.reference && 
      normalizeReference(product1.reference) === normalizeReference(product2.reference)
    );

    if (matchIndex !== -1) {
      const product2 = unmatched2[matchIndex];
      matches.push({
        product1,
        product2,
        matchMethod: 'reference'
      });
      unmatched2.splice(matchIndex, 1);
    } else {
      unmatched1.push(product1);
    }
  });

  return {
    matches,
    unmatchedWebsite1: unmatched1,
    unmatchedWebsite2: unmatched2
  };
}

/**
 * Normalize reference/SKU for comparison
 */
function normalizeReference(ref) {
  return String(ref)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, ''); // Remove all non-alphanumeric characters
}

/**
 * Check if two product names match (with strict fuzzy matching)
 */
function isProductMatch(name1, name2) {
  const normalized1 = normalizeName(name1);
  const normalized2 = normalizeName(name2);

  if (!normalized1 || !normalized2) return false;

  // CRITICAL: All numeric specs (capacity, speed, CL, etc.) must match
  const numericAnalysis = analyzeNumericTokens(name1, name2);
  if (!numericAnalysis.passed) {
    return false;
  }

  const metrics = computeTitleMetrics(name1, name2, normalized1, normalized2);
  
  // Extract brand and core product name for stricter comparison
  const brand1 = extractBrand(name1);
  const brand2 = extractBrand(name2);
  
  // Brands must match
  if (brand1 && brand2 && brand1 !== brand2) {
    return false;
  }

  // Best fuzzy score from multiple algorithms
  const bestFuzzball = Math.max(
    metrics.tokenSet,
    metrics.tokenSort
  );

  // Weighted aggregate score
  const aggregateScore = (
    metrics.tokenSet * 0.40 +
    metrics.tokenSort * 0.30 +
    metrics.jaccard * 0.20 +
    metrics.prefixScore * 0.10
  );

  // Stricter matching thresholds
  // High fuzzy match + good word overlap
  if (bestFuzzball >= 0.92 && metrics.jaccard >= 0.70) {
    return true;
  }

  // Very high aggregate + strong prefix match
  if (aggregateScore >= 0.88 && metrics.prefixScore >= 0.6) {
    return true;
  }

  // Excellent token overlap + high numeric match
  if (
    metrics.jaccard >= 0.75 &&
    metrics.tokenSet >= 0.90 &&
    numericAnalysis.matchRatio >= 0.8
  ) {
    return true;
  }

  return false;
}

function extractBrand(name) {
  const lower = String(name).toLowerCase();
  const brands = [
    'kingston', 'corsair', 'crucial', 'gskill', 'g.skill', 'teamgroup', 
    'samsung', 'hyperx', 'patriot', 'pny', 'adata', 'mushkin', 'thermaltake',
    'gigabyte', 'aorus', 'asus', 'msi', 'evga', 'western digital', 'wd',
    'seagate', 'toshiba', 'sandisk', 'intel', 'amd', 'nvidia', 'geforce',
    'radeon', 'ryzen', 'core'
  ];
  
  for (const brand of brands) {
    if (lower.includes(brand)) {
      return brand;
    }
  }
  
  return null;
}

/**
 * Normalize product name for comparison
 */
function normalizeName(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '') // Remove special characters
    .replace(/\s+/g, ' ')         // Normalize whitespace
    .trim();
}

function analyzeNumericTokens(name1, name2) {
  // Parse memory-specific attributes (capacity, module config)
  const memory1 = parseMemoryAttributes(name1);
  const memory2 = parseMemoryAttributes(name2);

  // Check memory capacity mismatch
  if (memory1.total !== null && memory2.total !== null && memory1.total !== memory2.total) {
    return { passed: false, matchRatio: 0 };
  }

  if (memory1.moduleSize !== null && memory2.moduleSize !== null && memory1.moduleSize !== memory2.moduleSize) {
    return { passed: false, matchRatio: 0 };
  }

  if (memory1.moduleCount !== null && memory2.moduleCount !== null && memory1.moduleCount !== memory2.moduleCount) {
    return { passed: false, matchRatio: 0 };
  }

  // Check memory speed (MHz) - must match exactly
  const speed1 = parseMemorySpeed(name1);
  const speed2 = parseMemorySpeed(name2);

  if (speed1 !== null && speed2 !== null && speed1 !== speed2) {
    return { passed: false, matchRatio: 0 };
  }

  // Check CAS Latency (CL) - must match exactly
  const cl1 = parseCASLatency(name1);
  const cl2 = parseCASLatency(name2);

  if (cl1 !== null && cl2 !== null && cl1 !== cl2) {
    return { passed: false, matchRatio: 0 };
  }

  if (memory1.total !== null && memory2.total === null) {
    return { passed: false, matchRatio: 0 };
  }

  if (memory2.total !== null && memory1.total === null) {
    return { passed: false, matchRatio: 0 };
  }

  // Extract all numeric tokens for general comparison
  const numbersSet1 = extractNumericTokenSet(name1);
  const numbersSet2 = extractNumericTokenSet(name2);
  const numbers1 = Array.from(numbersSet1);
  const numbers2 = Array.from(numbersSet2);

  // Large numbers (>= 100) must match exactly
  const largeSet1 = new Set(numbers1.filter(value => value >= 100));
  const largeSet2 = new Set(numbers2.filter(value => value >= 100));

  if (largeSet1.size && largeSet2.size && hasSetMismatch(largeSet1, largeSet2)) {
    return { passed: false, matchRatio: 0 };
  }

  if (!numbersSet1.size && !numbersSet2.size) {
    return { passed: true, matchRatio: 1 };
  }

  if (!numbersSet1.size || !numbersSet2.size) {
    const soleValues = numbersSet1.size ? numbers1 : numbers2;
    const largestValue = soleValues.length ? Math.max(...soleValues) : 0;
    if (soleValues.length <= 2 && (!Number.isFinite(largestValue) || largestValue < 100)) {
      return { passed: true, matchRatio: 0 };
    }
    return { passed: false, matchRatio: 0 };
  }

  const intersection = countIntersection(numbersSet1, numbersSet2);
  const minSize = Math.min(numbersSet1.size, numbersSet2.size);
  const ratio = minSize === 0 ? 0 : intersection / minSize;

  // Require higher match ratio for numeric tokens
  const passed = ratio >= 0.8 || (minSize <= 2 && intersection > 0);
  return { passed, matchRatio: ratio };
}

function parseMemorySpeed(name) {
  const lower = String(name).toLowerCase();
  // Match patterns like "5600 MHz", "6000MHz", "DDR5 5600", etc.
  const speedRegex = /(\d{4,5})\s*mhz|ddr[345]\s+(\d{4,5})/i;
  const match = speedRegex.exec(lower);
  
  if (match) {
    const speed = parseInt(match[1] || match[2], 10);
    if (Number.isFinite(speed) && speed >= 800 && speed <= 10000) {
      return speed;
    }
  }
  
  return null;
}

function parseCASLatency(name) {
  const lower = String(name).toLowerCase();
  // Match patterns like "CL40", "CL30", "C40", etc.
  const clRegex = /\bc[l]?(\d{1,2})\b/i;
  const match = clRegex.exec(lower);
  
  if (match) {
    const cl = parseInt(match[1], 10);
    if (Number.isFinite(cl) && cl >= 10 && cl <= 50) {
      return cl;
    }
  }
  
  return null;
}

function parseMemoryAttributes(name) {
  const lower = String(name).toLowerCase();
  const attributes = {
    total: null,
    moduleCount: null,
    moduleSize: null
  };

  const moduleRegex = /(\d+)\s*x\s*(\d+)\s*(?:g(?:o|b))?/g;
  let moduleMatch;
  while ((moduleMatch = moduleRegex.exec(lower)) !== null) {
    const count = parseInt(moduleMatch[1], 10);
    const size = parseInt(moduleMatch[2], 10);

    if (!Number.isFinite(count) || !Number.isFinite(size)) {
      continue;
    }

    if (attributes.moduleCount === null) {
      attributes.moduleCount = count;
      attributes.moduleSize = size;
    }

    const inferredTotal = count * size;
    if (attributes.total === null) {
      attributes.total = inferredTotal;
    }
  }

  const totalRegex = /(\d+)\s*(?:g(?:o|b))/g;
  let totalMatch;
  while ((totalMatch = totalRegex.exec(lower)) !== null) {
    const value = parseInt(totalMatch[1], 10);
    if (!Number.isFinite(value)) {
      continue;
    }

    if (attributes.total === null) {
      attributes.total = value;
    }
  }

  return attributes;
}

function extractNumericTokenSet(name) {
  const matches = String(name).match(/\d+(?:[\.,]\d+)?/g) || [];
  const normalizedValues = matches
    .map(token => token.replace(',', '.'))
    .map(token => {
      const value = parseFloat(token);
      return Number.isFinite(value) ? value : null;
    })
    .filter(value => value !== null)
    .filter(value => value >= 10);

  return new Set(normalizedValues);
}

function computeTitleMetrics(original1, original2, normalized1, normalized2) {
  const tokens1 = extractTokens(normalized1);
  const tokens2 = extractTokens(normalized2);

  const intersectionSize = countIntersection(tokens1.set, tokens2.set);
  const unionSize = tokens1.set.size + tokens2.set.size - intersectionSize;
  const jaccard = unionSize === 0 ? 0 : intersectionSize / unionSize;
  const dice = (tokens1.set.size + tokens2.set.size) === 0
    ? 0
    : (2 * intersectionSize) / (tokens1.set.size + tokens2.set.size);

  const prefixMatches = countPrefixMatches(tokens1.list, tokens2.list);
  const prefixBase = Math.min(tokens1.list.length, tokens2.list.length);
  const prefixScore = prefixBase === 0 ? 0 : prefixMatches / prefixBase;

  const ratioScore = fuzzball.ratio(original1, original2) / 100;
  const partial = fuzzball.partial_ratio(original1, original2) / 100;
  const tokenSort = fuzzball.token_sort_ratio(original1, original2) / 100;
  const tokenSet = fuzzball.token_set_ratio(original1, original2) / 100;

  const fastFuzzyScore = fuzzy(normalized1, normalized2, FAST_FUZZY_OPTIONS);
  const collapsedScore = fuzzy(tokens1.collapsed, tokens2.collapsed, FAST_FUZZY_COLLAPSED_OPTIONS);

  return {
    ratio: ratioScore,
    partial,
    tokenSort,
    tokenSet,
    fastFuzzy: fastFuzzyScore,
    collapsedFastFuzzy: collapsedScore,
    jaccard,
    dice,
    prefixScore,
    tokens1,
    tokens2
  };
}

function extractTokens(normalized) {
  const list = normalized.split(' ').filter(Boolean);
  const filtered = list.filter(token => token.length > 2);
  const set = new Set(filtered);
  const collapsed = normalized.replace(/\s+/g, '');

  return {
    list,
    set,
    collapsed
  };
}

function countIntersection(setA, setB) {
  if (!setA.size || !setB.size) return 0;
  let count = 0;
  setA.forEach(value => {
    if (setB.has(value)) {
      count++;
    }
  });
  return count;
}

function countPrefixMatches(listA, listB) {
  const limit = Math.min(listA.length, listB.length);
  let matches = 0;
  for (let i = 0; i < limit; i++) {
    if (listA[i] === listB[i]) {
      matches++;
    } else {
      break;
    }
  }
  return matches;
}

function hasSetMismatch(setA, setB) {
  let mismatch = false;
  setA.forEach(value => {
    if (!setB.has(value)) {
      mismatch = true;
    }
  });
  if (mismatch) return true;
  setB.forEach(value => {
    if (!setA.has(value)) {
      mismatch = true;
    }
  });
  return mismatch;
}

const FAST_FUZZY_OPTIONS = {
  ignoreCase: false,
  ignoreSymbols: true,
  normalizeWhitespace: true,
  useDamerau: true,
  useSellers: true
};

const FAST_FUZZY_COLLAPSED_OPTIONS = {
  ignoreCase: false,
  ignoreSymbols: true,
  normalizeWhitespace: true,
  useDamerau: true,
  useSellers: false
};

/**
 * Analyze differences between matched products
 */
function buildMatchResults(matches) {
  return matches.map(({ product1, product2, matchMethod }) => {
    const priceDiff = product1.price - product2.price;
    const priceDiffPercent = product2.price > 0
      ? parseFloat(((priceDiff / product2.price) * 100).toFixed(2))
      : 0;

    const hasPriceDifference = Math.abs(priceDiff) > 0.01;
    const hasStockDifference = product1.inStock !== product2.inStock;

    return {
      productName: product1.name,
      reference: product1.reference || product2.reference || 'N/A',
      matchMethod: matchMethod || 'reference', // How the match was found
      website1Name: product1.name,
      website2Name: product2.name,
      website1Price: product1.price,
      website1PriceText: product1.priceText,
      website2Price: product2.price,
      website2PriceText: product2.priceText,
      priceDifference: priceDiff,
      priceDifferencePercent: priceDiffPercent,
      website1Stock: product1.inStock ? 'In Stock' : 'Out of Stock',
      website2Stock: product2.inStock ? 'In Stock' : 'Out of Stock',
      website1Url: product1.url,
      website2Url: product2.url,
      status: getStatus(hasPriceDifference, hasStockDifference, priceDiff, product1.inStock, product2.inStock),
      hasPriceDifference,
      hasStockDifference
    };
  });
}

/**
 * Determine the status of the difference
 */
function getStatus(hasPriceDiff, hasStockDiff, priceDiff, stock1, stock2) {
  const statuses = [];

  if (hasPriceDiff) {
    if (priceDiff > 0) {
      statuses.push('Your price is higher');
    } else {
      statuses.push('Your price is lower');
    }
  }

  if (hasStockDiff) {
    if (stock1 && !stock2) {
      statuses.push('In stock here, out of stock at supplier');
    } else if (!stock1 && stock2) {
      statuses.push('Out of stock here, in stock at supplier');
    }
  }

  if (!hasPriceDiff && !hasStockDiff) {
    statuses.push('No differences');
  }

  return statuses.join(' | ');
}

/**
 * Main comparison function
 */
function compareProducts(website1Products, website2Products) {
  console.log('\nComparing products...');
  console.log(`Website 1: ${website1Products.length} products`);
  console.log(`Website 2: ${website2Products.length} products`);

  const { matches, unmatchedWebsite1, unmatchedWebsite2 } = findMatches(
    website1Products,
    website2Products
  );

  console.log(`Found ${matches.length} matching products`);
  console.log(`Unmatched in Website 1: ${unmatchedWebsite1.length}`);
  console.log(`Unmatched in Website 2: ${unmatchedWebsite2.length}`);

  const matchResults = buildMatchResults(matches);
  const differences = matchResults.filter(result => result.hasPriceDifference || result.hasStockDifference);
  console.log(`Products with differences: ${differences.length}`);

  return {
    matchResults,
    differences,
    unmatchedWebsite1,
    unmatchedWebsite2,
    totalMatches: matches.length
  };
}

module.exports = {
  compareProducts,
  findMatches,
  buildMatchResults
};
