const config = require('./config');
const { scrapeCategory, setScrapeOptions } = require('./scraper');
const { compareProducts } = require('./comparator');
const { generateExcelReport } = require('./excelGenerator');

/**
 * Main function to run the dropship price checker
 */
async function main() {
  console.log('=================================================');
  console.log('   Dropship Price & Stock Comparison Tool');
  console.log('=================================================\n');

  try {
    // Provide scraper-wide options
    setScrapeOptions({
      userAgent: config.scrapingOptions.userAgent,
      waitTime: config.scrapingOptions.waitTime,
      navigationTimeout: config.scrapingOptions.navigationTimeout,
      waitUntil: config.scrapingOptions.waitUntil,
      scrollToBottom: config.scrapingOptions.scrollToBottom,
      maxScrollSteps: config.scrapingOptions.maxScrollSteps,
    });

    // Process each category separately
    const categoryResults = [];
    
    for (let i = 0; i < config.website1.categories.length; i++) {
      const cat1 = config.website1.categories[i];
      const cat2 = config.website2.categories[i];
      
      console.log(`\n${'='.repeat(60)}`);
      console.log(`   Processing Category: ${cat1.name}`);
      console.log('='.repeat(60));

      // Step 1: Scrape Website 1 for this category
      console.log(`\n--- Scraping ${config.website1.name} - ${cat1.name} ---`);
      const products1 = await scrapeCategory(
        cat1.url,
        config.website1.selectors,
        `${config.website1.name} - ${cat1.name}`,
        config.scrapingOptions.usePuppeteer,
        config.website1.pagination,
        config.website1.detailSelectors,
        config.website1.baseUrl
      );
      
      // Add delay between websites
      await delay(1000);

      // Step 2: Scrape Website 2 for this category
      console.log(`\n--- Scraping ${config.website2.name} - ${cat2.name} ---`);
      const products2 = await scrapeCategory(
        cat2.url,
        config.website2.selectors,
        `${config.website2.name} - ${cat2.name}`,
        config.scrapingOptions.usePuppeteer,
        config.website2.pagination,
        config.website2.detailSelectors,
        config.website2.baseUrl,
        true  // Filter out-of-stock products for Supplier
      );

      // Step 3: Compare products for this category
      console.log(`\n--- Comparing ${cat1.name} Products ---`);
      const comparisonResults = compareProducts(products1, products2);
      
      categoryResults.push({
        categoryName: cat1.name,
        website1Products: products1,
        website2Products: products2,
        comparisonResults
      });

      // Add delay before next category
      await delay(2000);
    }

    // Step 4: Generate Excel report with all categories
    console.log('\n--- Generating Excel Report ---');
    const reportPath = await generateExcelReport(categoryResults, config);

    // Step 5: Display summary
    console.log('\n=================================================');
    console.log('                   SUMMARY');
    console.log('=================================================');
    
    categoryResults.forEach(catResult => {
      const { categoryName, website1Products, website2Products, comparisonResults } = catResult;
      console.log(`\n--- ${categoryName} ---`);
      console.log(`  ${config.website1.name}: ${website1Products.length} products`);
      console.log(`  ${config.website2.name} (in stock): ${website2Products.length} products`);
      console.log(`  Matching products (by reference): ${comparisonResults.totalMatches}`);
      console.log(`  Products with differences: ${comparisonResults.differences.length}`);
      const identicalCount = comparisonResults.matchResults
        ? comparisonResults.matchResults.length - comparisonResults.differences.length
        : 0;
      console.log(`  Identical matches: ${identicalCount}`);
      const supplierInStockOnly = comparisonResults.unmatchedWebsite2.length;
      console.log(`  🔴 Opportunities (in stock at ${config.website2.name}): ${supplierInStockOnly}`);
    });
    
    console.log(`\nReport saved to: ${reportPath}`);
    console.log('=================================================\n');

  } catch (error) {
    console.error('\n❌ Error:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

/**
 * Helper function to add delay
 */
function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Run the script
if (require.main === module) {
  main();
}

module.exports = { main };
