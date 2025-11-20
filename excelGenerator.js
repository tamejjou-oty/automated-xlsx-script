const ExcelJS = require('exceljs');
const path = require('path');
const fs = require('fs');

/**
 * Generate Excel report with product differences
 * Now supports multiple categories with one sheet per category
 */
async function generateExcelReport(categoryResults, config) {
  const workbook = new ExcelJS.Workbook();
  
  // Set workbook properties
  workbook.creator = 'Dropship Price Checker';
  workbook.created = new Date();
  
  // Create a sheet for each category
  categoryResults.forEach((catResult, index) => {
    createCategorySheet(workbook, catResult, config, index + 1);
  });
  
  // Create overall summary sheet
  createOverallSummarySheet(workbook, categoryResults, config);

  // Save the file
  const filename = await saveWorkbook(workbook, config);
  
  return filename;
}

/**
 * Create a sheet for a single category with all data in one place
 */
function createCategorySheet(workbook, catResult, config, sheetIndex) {
  const { categoryName, comparisonResults } = catResult;
  const sheet = workbook.addWorksheet(categoryName);
  
  let currentRow = 1;
  
  // ===== SECTION 1: MATCHING PRODUCTS =====
  sheet.mergeCells(`A${currentRow}:K${currentRow}`);
  sheet.getCell(`A${currentRow}`).value = `✓ MATCHING PRODUCTS - ${categoryName}`;
  sheet.getCell(`A${currentRow}`).font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
  sheet.getCell(`A${currentRow}`).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF4472C4' }
  };
  sheet.getCell(`A${currentRow}`).alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(currentRow).height = 25;
  currentRow++;
  
  // Headers for matching products
  const matchHeaders = ['Product Name', 'Reference', `${config.website1.name} Price`, `${config.website2.name} Price`, 
                        'Difference', 'Diff %', `${config.website1.name} Stock`, `${config.website2.name} Stock`, 
                        'Status', `${config.website1.name} URL`, `${config.website2.name} URL`];
  matchHeaders.forEach((header, colIndex) => {
    const cell = sheet.getCell(currentRow, colIndex + 1);
    cell.value = header;
    cell.font = { bold: true };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9E1F2' } };
    cell.border = {
      top: { style: 'thin' },
      left: { style: 'thin' },
      bottom: { style: 'thin' },
      right: { style: 'thin' }
    };
  });
  currentRow++;
  
  const matchStartRow = currentRow;
  if (comparisonResults.matchResults && comparisonResults.matchResults.length > 0) {
    comparisonResults.matchResults.forEach(match => {
      const row = sheet.getRow(currentRow);
      row.values = [
        match.productName,
        match.reference || 'N/A',
        match.website1Price,
        match.website2Price,
        match.priceDifference,
        match.priceDifferencePercent / 100,
        match.website1Stock,
        match.website2Stock,
        match.status,
        match.website1Url,
        match.website2Url
      ];
      
      // Format
      row.getCell(3).numFmt = '#,##0.00" MAD"';
      row.getCell(4).numFmt = '#,##0.00" MAD"';
      row.getCell(5).numFmt = '#,##0.00" MAD"';
      row.getCell(6).numFmt = '0.00%';
      
      // Highlight identical matches in green
      if (!match.hasPriceDifference && !match.hasStockDifference) {
        row.eachCell(cell => {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC6EFCE' } };
        });
      }
      
      // Add borders
      row.eachCell(cell => {
        cell.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' }
        };
      });
      
      currentRow++;
    });
  } else {
    sheet.getCell(currentRow, 1).value = 'No matching products found';
    currentRow++;
  }
  
  currentRow++; // Empty row
  
  // ===== SECTION 2: PRODUCTS ONLY IN YOURSTORE (IN STOCK) =====
  sheet.mergeCells(`A${currentRow}:K${currentRow}`);
  sheet.getCell(`A${currentRow}`).value = `📦 IN STOCK at ${config.website1.name} - NOT in ${config.website2.name}`;
  sheet.getCell(`A${currentRow}`).font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
  sheet.getCell(`A${currentRow}`).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF70AD47' }
  };
  sheet.getCell(`A${currentRow}`).alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(currentRow).height = 25;
  currentRow++;
  
  // Filter in-stock products from website1
  const website1InStockUnmatched = comparisonResults.unmatchedWebsite1.filter(p => p.inStock);
  
  if (website1InStockUnmatched.length > 0) {
    const unmatchedHeaders = ['Product Name', 'Reference', 'Price', 'URL'];
    unmatchedHeaders.forEach((header, colIndex) => {
      const cell = sheet.getCell(currentRow, colIndex + 1);
      cell.value = header;
      cell.font = { bold: true };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2EFDA' } };
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' }
      };
    });
    currentRow++;
    
    website1InStockUnmatched.forEach(product => {
      const row = sheet.getRow(currentRow);
      row.values = [
        product.name,
        product.reference || 'N/A',
        product.price,
        product.url
      ];
      row.getCell(3).numFmt = '#,##0.00" MAD"';
      
      row.eachCell((cell, colNumber) => {
        if (colNumber <= 4) {
          cell.border = {
            top: { style: 'thin' },
            left: { style: 'thin' },
            bottom: { style: 'thin' },
            right: { style: 'thin' }
          };
        }
      });
      
      currentRow++;
    });
  } else {
    sheet.getCell(currentRow, 1).value = 'All in-stock products from YourStore are matched or accounted for';
    currentRow++;
  }
  
  currentRow++; // Empty row
  
  // ===== SECTION 3: PRODUCTS IN STOCK AT SUPPLIER - NOT IN YOURSTORE =====
  sheet.mergeCells(`A${currentRow}:K${currentRow}`);
  sheet.getCell(`A${currentRow}`).value = `🔴 OPPORTUNITIES: In Stock at ${config.website2.name} - NOT in ${config.website1.name}`;
  sheet.getCell(`A${currentRow}`).font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
  sheet.getCell(`A${currentRow}`).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFFF6B6B' }
  };
  sheet.getCell(`A${currentRow}`).alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(currentRow).height = 25;
  currentRow++;
  
  if (comparisonResults.unmatchedWebsite2.length > 0) {
    const oppHeaders = ['Product Name', 'Reference', 'Price', 'URL'];
    oppHeaders.forEach((header, colIndex) => {
      const cell = sheet.getCell(currentRow, colIndex + 1);
      cell.value = header;
      cell.font = { bold: true };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFE4E1' } };
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' }
      };
    });
    currentRow++;
    
    comparisonResults.unmatchedWebsite2.forEach(product => {
      const row = sheet.getRow(currentRow);
      row.values = [
        product.name,
        product.reference || 'N/A',
        product.price,
        product.url
      ];
      row.getCell(3).numFmt = '#,##0.00" MAD"';
      
      row.eachCell((cell, colNumber) => {
        if (colNumber <= 4) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF4CC' } };
          cell.border = {
            top: { style: 'thin' },
            left: { style: 'thin' },
            bottom: { style: 'thin' },
            right: { style: 'thin' }
          };
        }
      });
      
      currentRow++;
    });
  } else {
    sheet.getCell(currentRow, 1).value = 'No unique products found at Supplier';
    currentRow++;
  }
  
  currentRow++; // Empty row
  
  // ===== SECTION 4: CATEGORY SUMMARY =====
  sheet.mergeCells(`A${currentRow}:K${currentRow}`);
  sheet.getCell(`A${currentRow}`).value = `📊 SUMMARY - ${categoryName}`;
  sheet.getCell(`A${currentRow}`).font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
  sheet.getCell(`A${currentRow}`).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF7030A0' }
  };
  sheet.getCell(`A${currentRow}`).alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(currentRow).height = 25;
  currentRow++;
  
  const totalMatches = comparisonResults.totalMatches || 0;
  const differenceCount = comparisonResults.differences ? comparisonResults.differences.length : 0;
  const identicalCount = totalMatches - differenceCount;
  
  sheet.getCell(currentRow, 1).value = 'Total Matching Products (by reference):';
  sheet.getCell(currentRow, 2).value = totalMatches;
  sheet.getCell(currentRow, 1).font = { bold: true };
  currentRow++;
  
  sheet.getCell(currentRow, 1).value = 'Products with Differences:';
  sheet.getCell(currentRow, 2).value = differenceCount;
  sheet.getCell(currentRow, 1).font = { bold: true };
  currentRow++;
  
  sheet.getCell(currentRow, 1).value = 'Identical Matches (price & stock):';
  sheet.getCell(currentRow, 2).value = identicalCount;
  sheet.getCell(currentRow, 1).font = { bold: true };
  sheet.getCell(currentRow, 2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC6EFCE' } };
  currentRow++;
  
  sheet.getCell(currentRow, 1).value = `In Stock at ${config.website1.name} Only:`;
  sheet.getCell(currentRow, 2).value = website1InStockUnmatched.length;
  sheet.getCell(currentRow, 1).font = { bold: true };
  currentRow++;
  
  sheet.getCell(currentRow, 1).value = `🔴 Opportunities (in stock at ${config.website2.name}):`;
  sheet.getCell(currentRow, 2).value = comparisonResults.unmatchedWebsite2.length;
  sheet.getCell(currentRow, 1).font = { bold: true, color: { argb: 'FFFF0000' } };
  sheet.getCell(currentRow, 2).font = { bold: true, color: { argb: 'FFFF0000' } };
  currentRow++;
  
  // Set column widths
  sheet.getColumn(1).width = 50;
  sheet.getColumn(2).width = 20;
  sheet.getColumn(3).width = 15;
  sheet.getColumn(4).width = 15;
  sheet.getColumn(5).width = 15;
  sheet.getColumn(6).width = 12;
  sheet.getColumn(7).width = 15;
  sheet.getColumn(8).width = 15;
  sheet.getColumn(9).width = 40;
  sheet.getColumn(10).width = 40;
  sheet.getColumn(11).width = 40;
}

/**
 * Create overall summary sheet
 */
function createOverallSummarySheet(workbook, categoryResults, config) {
  const sheet = workbook.addWorksheet('Overall Summary');
  
  sheet.addRow(['Dropship Price Comparison Report']);
  sheet.getRow(1).font = { bold: true, size: 16 };
  sheet.addRow(['Generated:', new Date().toLocaleString()]);
  sheet.addRow([]);
  
  sheet.addRow(['Summary by Category']);
  sheet.getRow(sheet.rowCount).font = { bold: true, size: 14 };
  sheet.addRow([]);
  
  categoryResults.forEach(catResult => {
    const { categoryName, website1Products, website2Products, comparisonResults } = catResult;
    const totalMatches = comparisonResults.totalMatches || 0;
    const differenceCount = comparisonResults.differences ? comparisonResults.differences.length : 0;
    const identicalCount = totalMatches - differenceCount;
    const opportunities = comparisonResults.unmatchedWebsite2.length;
    const website1InStockUnmatched = comparisonResults.unmatchedWebsite1.filter(p => p.inStock).length;
    
    sheet.addRow([`--- ${categoryName} ---`]);
    sheet.getRow(sheet.rowCount).font = { bold: true, size: 12, color: { argb: 'FF4472C4' } };
    sheet.addRow([`  ${config.website1.name} products:`, website1Products.length]);
    sheet.addRow([`  ${config.website2.name} products (in stock):`, website2Products.length]);
    sheet.addRow([`  Matching products:`, totalMatches]);
    sheet.addRow([`  Identical matches:`, identicalCount]);
    sheet.addRow([`  Products with differences:`, differenceCount]);
    sheet.addRow([`  In stock at ${config.website1.name} only:`, website1InStockUnmatched]);
    sheet.addRow([`  🔴 Opportunities:`, opportunities]);
    const oppRow = sheet.getRow(sheet.rowCount);
    oppRow.getCell(1).font = { bold: true, color: { argb: 'FFFF0000' } };
    oppRow.getCell(2).font = { bold: true, color: { argb: 'FFFF0000' } };
    sheet.addRow([]);
  });
  
  sheet.getColumn(1).width = 50;
  sheet.getColumn(2).width = 20;
}

/**
 * Save workbook to file
 */
async function saveWorkbook(workbook, config) {
  // Create reports folder if it doesn't exist
  const folderPath = config.output.folder;
  if (!fs.existsSync(folderPath)) {
    fs.mkdirSync(folderPath, { recursive: true });
  }

  // Generate filename with timestamp
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').split('T')[0];
  const filename = `${config.output.filename}_${timestamp}.xlsx`;
  const filepath = path.join(folderPath, filename);

  // Save file
  await workbook.xlsx.writeFile(filepath);
  console.log(`\nExcel report generated: ${filepath}`);

  return filepath;
}

module.exports = {
  generateExcelReport
};
