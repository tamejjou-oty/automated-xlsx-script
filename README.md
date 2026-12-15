# Dropship Price Checker

A Node.js script that compares the products of two online shops and writes the result to an Excel file.

It is made for dropshipping: **YourStore** (`yourstore.example`) stands for your own shop, and **Supplier** (`supplier.example`) for the supplier you buy from. Replace both with your real shops in `config.js`.

## What it does

1. Opens every category page of both shops (with Puppeteer, page after page) and reads each product's name, price, reference and stock status.
2. Matches the same product in both shops by its reference (SKU). Products without a reference are not matched.
3. Writes `reports/price_comparison_*.xlsx` with:
   - one sheet per category, showing price and stock differences (for example "Your price is higher" or "Out of stock here, in stock at supplier"),
   - products that exist in only one of the two shops,
   - an overall summary sheet.

## Use it with your own shops

1. Install [Node.js](https://nodejs.org/) 18 or newer.
2. In this folder, run:

   ```bash
   npm install
   ```

3. Edit `config.js`:
   - `website1`: your shop. `website2`: your supplier.
   - `baseUrl` and the list of `categories` (name and URL). Keep the categories in the same order for both shops.
   - `selectors`: the CSS selectors of the product list, name, price, link, reference and out-of-stock badge. The ones included fit a WooCommerce (Flatsome) shop and a PrestaShop shop; other themes need their own selectors.
   - `pagination`: how the next page is reached (`/page/2/` or `?page=2`) and the text that shows the last page was passed.
4. Run:

   ```bash
   npm start
   ```

The Excel file appears in the `reports` folder.

## Good to know

- Only scrape shops you are allowed to scrape, and keep the waiting times in `scrapingOptions` so you do not overload them.
- Prices and stock are read from the public pages, so a change in a shop's theme can require new selectors.
