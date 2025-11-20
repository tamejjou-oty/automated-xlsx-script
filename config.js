// Configuration file for the dropshipping price checker
module.exports = {
  // Website 1 - Your website
  website1: {
    name: 'YourStore',
    baseUrl: 'https://yourstore.example',
    // Common selectors for all categories
    selectors: {
      productList: '#main ul.products li.product, #main .products .product, #main .products .product-small',
      productName: '.box-text .title-wrapper a, .product-title a',
      productPrice: '.price, .box-text .price-wrapper .price',
      productUrl: '.box-text .title-wrapper a, .product-title a',
      productSku: '.product-sku, .sku',
      outOfStock: '.out-of-stock, .badge.out-of-stock'
    },
    detailSelectors: {
      productReference: '.reference'
    },
    pagination: {
      enabled: true,
      type: 'pageSuffix',
      startPage: 1,
      maxPages: 50,
      suffixTemplate: '/page/{page}/',
      stopConditions: [
        {
          selector: 'header.page-title',
          textIncludes: "Oooops ! La page demandée n'existe pas."
        }
      ]
    },
    // Categories to scrape
    categories: [
      {
        name: 'RAM Memory',
        url: 'https://yourstore.example/product-category/composants/memoire-vive'
      },
        
      {
        name: 'carte graphique',
        url: 'https://yourstore.example/product-category/composants/carte-graphique/'
      },
        
      {
        name: 'Stockage Interne',
        url: 'https://yourstore.example/product-category/stockage-interne/'
      },
        
      {
        name: 'Processeurs',
        url: 'https://yourstore.example/product-category/composants/processeurs/'
      },
        
      {
        name: 'ALIMENTATION PC',
        url: 'https://yourstore.example/product-category/composants/alimentation-pc/'
      },
        
      {
        name: 'Carte mère',
        url: 'https://yourstore.example/product-category/composants/carte-mere/'
      },
        
      {
        name: 'Refroidissement PC',
        url: 'https://yourstore.example/product-category/composants/refroidissement-pc/'
      },
        
      {
        name: 'Boîtier PC',
        url: 'https://yourstore.example/product-category/composants/boitier-pc-gamer/'
      },
        
      {
        name: 'Chaise Gamer',
        url: 'https://yourstore.example/product-category/chaise-bureau/chaise-gamer/'
      },
        
      {
        name: 'Moniteurs',
        url: 'https://yourstore.example/product-category/image-son/ecran-pc/'
      }
    ]
  },

  // Website 2 - Supplier website
  website2: {
    name: 'Supplier',
    baseUrl: 'https://supplier.example',
    // Common selectors for all categories
    selectors: {
      productList: '#js-product-list .products.grid article, #js-product-list article.product-miniature',
      productName: 'h3 a, .product-title a',
      productPrice: '.product-price-and-shipping .price, .price',
      productUrl: 'h3 a, .product-title a',
      productSku: '.product-sku',
      outOfStock: '.product-availability .out-of-stock, .availability.out-of-stock'
    },
    detailSelectors: {
      productReference: '.product-reference [itemprop="sku"], .product-reference span'
    },
    pagination: {
      enabled: true,
      type: 'queryParam',
      paramName: 'page',
      startPage: 1,
      maxPages: 20,
      stopConditions: [
        {
          selector: 'div.card.card-block h2',
          textIncludes: 'Veuillez nous excuser'
        }
      ]
    },
    // Categories to scrape (must match order with website1)
    categories: [
      {
        name: 'RAM Memory',
        url: 'https://supplier.example/35-memoire-vive-pc'
      },
    // Add more categories here (same order as website1):
      {
         name: 'carte graphique',
         url: 'https://supplier.example/39-cartes-graphiques'
      },
    // Add more categories here (same order as website1):
      {
         name: 'Stockage Interne',
         url: 'https://supplier.example/34-disques-durs-et-ssd'
      },
    // Add more categories here (same order as website1):
      {
         name: 'Processeurs',
         url: 'https://supplier.example/21-processeurs'
      },
    // Add more categories here (same order as website1):
      {
         name: 'ALIMENTATION PC',
         url: 'https://supplier.example/43-alimentations-pc'
      },
    // Add more categories here (same order as website1):
      {
         name: 'Carte mère',
         url: 'https://supplier.example/28-cartes-meres'
      },
    // Add more categories here (same order as website1):
      {
         name: 'Refroidissement PC',
         url: 'https://supplier.example/44-refroidissement'
      },
    // Add more categories here (same order as website1):
      {
         name: 'Boîtier PC',
         url: 'https://supplier.example/48-boitier-pc'
      },
    // Add more categories here (same order as website1):
      {
         name: 'Chaise Gamer',
         url: 'https://supplier.example/257-chaise-gamer'
      },
    // Add more categories here (same order as website1):
      {
         name: 'Moniteurs',
         url: 'https://supplier.example/62-moniteurs'
      }
    ]
  },

  // Scraping options
  scrapingOptions: {
    usePuppeteer: true, // Set to true if websites use JavaScript rendering
    waitTime: 3000, // Time to wait after navigation (ms)
    navigationTimeout: 60000, // Max navigation time (ms)
    waitUntil: 'domcontentloaded', // More tolerant than 'networkidle0' on sites with trackers
    scrollToBottom: true, // Scroll to load lazy content
    maxScrollSteps: 8,
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  },

  // Output options
  output: {
    filename: 'price_comparison',
    folder: './reports'
  }
};
