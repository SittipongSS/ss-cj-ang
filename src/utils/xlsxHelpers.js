import * as XLSX from 'xlsx';

const formatCellValue = (col, value) => {
  if (value === undefined || value === null || value === '') return '';
  if (col.type === 'number') {
    const n = Number(value);
    return isNaN(n) ? value : n;
  }
  if (col.type === 'date') {
    // Keep ISO date string YYYY-MM-DD as plain text for predictable parsing
    return String(value);
  }
  return String(value);
};

// Build and download an .xlsx workbook seeded with the latest data
export const downloadTemplate = ({
  fileName,
  sheetName,
  columns,
  currentRows = [],
  instructions = []
}) => {
  const headerLabels = columns.map(c => c.label);
  const dataRows = currentRows.map(row =>
    columns.map(c => formatCellValue(c, row[c.key]))
  );

  // If no current data, seed one empty row so users see structure
  if (dataRows.length === 0) {
    dataRows.push(columns.map(() => ''));
  }

  const aoa = [headerLabels, ...dataRows];
  const ws = XLSX.utils.aoa_to_sheet(aoa);

  // Auto column widths (max of header, sample values)
  ws['!cols'] = columns.map((c, idx) => {
    const headerLen = c.label.length;
    let maxLen = headerLen;
    dataRows.forEach(row => {
      const v = row[idx];
      if (v !== undefined && v !== null) {
        const len = String(v).length;
        if (len > maxLen) maxLen = len;
      }
    });
    return { wch: Math.min(Math.max(maxLen + 2, 10), 40) };
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);

  // Optional INSTRUCTIONS sheet
  if (instructions.length > 0) {
    const instAoa = [['คำแนะนำการใช้งาน Template'], [''], ...instructions.map(line => [line])];
    const wsInst = XLSX.utils.aoa_to_sheet(instAoa);
    wsInst['!cols'] = [{ wch: 90 }];
    XLSX.utils.book_append_sheet(wb, wsInst, 'README');
  }

  XLSX.writeFile(wb, fileName);
};

// Parse an uploaded .xlsx file → array of row objects keyed by column key
export const parseXlsxFile = (file, columns, sheetName) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('อ่านไฟล์ไม่สำเร็จ'));
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const wb = XLSX.read(data, { type: 'array' });
        const targetSheetName = wb.SheetNames.includes(sheetName)
          ? sheetName
          : wb.SheetNames[0];
        const ws = wb.Sheets[targetSheetName];
        if (!ws) throw new Error('ไม่พบ Sheet ในไฟล์');

        // Use raw=false to get formatted strings, defval='' to keep empty cells
        const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false });
        if (aoa.length < 1) throw new Error('ไฟล์ว่างเปล่า');

        const headerRow = aoa[0].map(h => String(h).trim());
        // Map header label → column index in file
        const headerToIdx = {};
        headerRow.forEach((h, i) => { headerToIdx[h] = i; });

        // Map our columns to file indices (try label, then key)
        const columnIndices = columns.map(c => {
          if (headerToIdx[c.label] !== undefined) return headerToIdx[c.label];
          if (headerToIdx[c.key] !== undefined) return headerToIdx[c.key];
          return -1;
        });

        const rows = [];
        for (let r = 1; r < aoa.length; r++) {
          const rawRow = aoa[r];
          // Skip fully empty rows
          if (rawRow.every(v => v === '' || v === null || v === undefined)) continue;
          const obj = {};
          columns.forEach((c, ci) => {
            const idx = columnIndices[ci];
            const v = idx >= 0 ? rawRow[idx] : '';
            obj[c.key] = v === undefined || v === null ? '' : String(v).trim();
          });
          rows.push(obj);
        }
        resolve(rows);
      } catch (err) {
        reject(err);
      }
    };
    reader.readAsArrayBuffer(file);
  });

/**
 * Download Forecast in pivot/grid format:
 * Rows = products, Columns = months (YYYY-MM), Cells = qty
 */
export const downloadForecastGridTemplate = ({ products, forecasts, months, fileName = 'forecast_grid_template.xlsx' }) => {
  const infoHeaders = ['SKU', 'ชื่อสินค้า', 'หมวดสินค้า', 'ราคา/หน่วย'];
  const headerRow = [...infoHeaders, ...months]; // month keys YYYY-MM kept as-is for round-trip parsing

  const dataRows = products.map(p => {
    const infoVals = [p.sku, p.name, p.category || '', p.price];
    const monthVals = months.map(m => {
      const fc = forecasts.find(f => f.productSku === p.sku && f.effectiveMonth === m);
      return fc ? fc.quantity : '';
    });
    return [...infoVals, ...monthVals];
  });

  const aoa = [headerRow, ...dataRows];
  const ws = XLSX.utils.aoa_to_sheet(aoa);

  ws['!cols'] = [
    { wch: 28 }, { wch: 36 }, { wch: 18 }, { wch: 12 },
    ...months.map(() => ({ wch: 11 }))
  ];
  // Freeze pane: first 4 info columns + header row
  ws['!freeze'] = { xSplit: 4, ySplit: 1 };

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Forecast Grid');

  const instAoa = [
    ['คำแนะนำการใช้งาน Forecast Grid Template'],
    [''],
    ['1. กรอกตัวเลข Forecast ในช่องเดือน (หัวคอลัมน์รูปแบบ YYYY-MM เช่น 2026-06)'],
    ['2. ปล่อยช่องว่างถ้าไม่มี Forecast ในเดือนนั้น (ระบบจะข้ามช่องนั้น)'],
    ['3. อย่าแก้ไขคอลัมน์ SKU หรือหัว Column เด็ดขาด'],
    ['4. บันทึกไฟล์ แล้วอัปโหลดกลับผ่านปุ่ม "อัปโหลด Template Grid (Excel)"'],
    ['5. ระบบจะนำเข้าแบบ Upsert: ถ้ามี Forecast เดือนนั้นอยู่แล้วจะอัปเดต ไม่ลบข้อมูลเก่า'],
  ];
  const wsInst = XLSX.utils.aoa_to_sheet(instAoa);
  wsInst['!cols'] = [{ wch: 80 }];
  XLSX.utils.book_append_sheet(wb, wsInst, 'README');

  XLSX.writeFile(wb, fileName);
};

/**
 * Parse uploaded Forecast Grid (pivot format) → [{productSku, month, quantity}]
 * Header row must have YYYY-MM month keys; first column must be SKU.
 */
export const parseForecastGridFile = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('อ่านไฟล์ไม่สำเร็จ'));
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const wb = XLSX.read(data, { type: 'array' });
        const sheetName = wb.SheetNames.includes('Forecast Grid') ? 'Forecast Grid' : wb.SheetNames[0];
        const ws = wb.Sheets[sheetName];
        if (!ws) throw new Error('ไม่พบ Sheet ในไฟล์');

        const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false });
        if (aoa.length < 2) throw new Error('ไฟล์ว่างเปล่า');

        const headerRow = aoa[0].map(h => String(h).trim());
        const monthCols = [];
        headerRow.forEach((h, i) => {
          if (/^\d{4}-\d{2}$/.test(h)) monthCols.push({ month: h, colIdx: i });
        });
        if (monthCols.length === 0) throw new Error('ไม่พบคอลัมน์เดือน (YYYY-MM) — กรุณาใช้ไฟล์ที่ดาวน์โหลดจากระบบ');

        const rows = [];
        for (let r = 1; r < aoa.length; r++) {
          const row = aoa[r];
          const sku = String(row[0] || '').trim();
          if (!sku) continue;
          monthCols.forEach(({ month, colIdx }) => {
            const val = String(row[colIdx] || '').trim();
            if (val === '') return;
            const qty = Number(String(val).replace(/,/g, ''));
            if (!isNaN(qty) && qty >= 0) rows.push({ productSku: sku, month, quantity: qty });
          });
        }
        resolve(rows);
      } catch (err) {
        reject(err);
      }
    };
    reader.readAsArrayBuffer(file);
  });

// Validate parsed rows against column definitions
export const validateRows = (rows, columns) => {
  const errors = [];
  rows.forEach((row, idx) => {
    columns.forEach(c => {
      const v = row[c.key];
      if (c.required && (v === '' || v === undefined || v === null)) {
        errors.push({ row: idx + 1, column: c.label, message: `กรอก ${c.label} ไม่ครบ` });
        return;
      }
      if (v === '' || v === undefined || v === null) return;
      if (c.type === 'number' && isNaN(Number(v))) {
        errors.push({ row: idx + 1, column: c.label, message: `${c.label} ต้องเป็นตัวเลข` });
      }
      if (c.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(String(v))) {
        errors.push({ row: idx + 1, column: c.label, message: `${c.label} ต้องเป็นรูปแบบ YYYY-MM-DD` });
      }
      if (c.type === 'month' && !/^\d{4}-\d{2}$/.test(String(v))) {
        errors.push({ row: idx + 1, column: c.label, message: `${c.label} ต้องเป็นรูปแบบ YYYY-MM` });
      }
      if (c.options && !c.options.includes(String(v))) {
        errors.push({ row: idx + 1, column: c.label, message: `${c.label} "${v}" ไม่อยู่ในรายการที่กำหนด` });
      }
    });
  });
  return errors;
};
