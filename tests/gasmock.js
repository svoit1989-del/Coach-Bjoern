// Minimaler SpreadsheetApp-Mock fuer Code.gs
const fs = require('fs'), vm = require('vm');
module.exports = function load(codePath, name) {
  const sheets = [];
  function mkSheet(n) {
    const sh = { name: n, data: [], maxR: 1000, maxC: 26,
      getName() { return this.name; }, setFrozenRows() { return this; },
      getLastRow() { for (let r = this.data.length; r > 0; r--) if ((this.data[r-1]||[]).some(v => v !== '' && v != null)) return r; return 0; },
      getLastColumn() { let m = 0; this.data.forEach(r => { for (let c = r.length; c > 0; c--) if (r[c-1] !== '' && r[c-1] != null) { m = Math.max(m, c); break; } }); return m; },
      getMaxRows() { return this.maxR; }, getMaxColumns() { return this.maxC; },
      insertRowsAfter(a, n) { this.maxR += n; }, insertColumnsAfter(a, n) { this.maxC += n; },
      getRange(r, c, nr, nc) { const s = this; if (r + nr - 1 > s.maxR || c + nc - 1 > s.maxC) throw new Error('out of grid'); return {
        getValues() { const o = []; for (let i = 0; i < nr; i++) { const row = []; for (let j = 0; j < nc; j++) { const v = (s.data[r-1+i]||[])[c-1+j]; row.push(v == null ? '' : v); } o.push(row); } return o; },
        getDisplayValues() { return this.getValues().map(r => r.map(v => String(v))); },
        setValues(vals) { vals.forEach((row, i) => { s.data[r-1+i] = s.data[r-1+i] || []; row.forEach((v, j) => {
            // Sheets: fuehrendes ' = Text; sonst Zahl-Erkennung
            if (typeof v === 'string' && v[0] === "'") v = v.slice(1); else if (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v)) v = +v;
            s.data[r-1+i][c-1+j] = v; }); }); },
        clearContent() { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) if (s.data[r-1+i]) s.data[r-1+i][c-1+j] = ''; }
      }; } };
    return sh;
  }
  const ss = { getName: () => name, getSheets: () => sheets, getSheetByName: n => sheets.find(s => s.name === n) || null,
    insertSheet(n) { const s = mkSheet(n); sheets.push(s); return s; } };
  const props = {};
  const ctx = {
    SpreadsheetApp: { getActive: () => ss, getUi: () => ({ alert() {}, ButtonSet: {}, Button: {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; }, deleteProperty: k => { delete props[k]; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { createTextOutput: t => ({ text: t, setMimeType() { return this; } }), MimeType: { JSON: 'json' } },
    Utilities: { getUuid: () => require('crypto').randomUUID() },
    console
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(codePath, 'utf8'), ctx);
  ctx.__ss = ss; ctx.__props = props;
  return ctx;
};
