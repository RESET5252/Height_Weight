const SPREADSHEET_ID = '1tyCSDZwu77pMg9d6KpdptAbfmLo3iYmx6ZSQtQbFNg4';
const SHEET_NAME = '아이들';

// Deploy as a web app that executes as the spreadsheet owner.
// Keep SYNC_TOKEN in Script Properties; never put it in this source file.
function doGet(e) {
  const p = (e && e.parameter) ? e.parameter : {};
  const callback = String(p.callback || '');
  const token = PropertiesService.getScriptProperties().getProperty('SYNC_TOKEN');

  if (!token || p.token !== token) {
    return output_({ ok: false, error: 'unauthorized' }, callback);
  }

  try {
    if (p.action === 'list') {
      return output_({ ok: true, records: readRecords_() }, callback);
    }
    if (p.action === 'upsert') {
      const record = JSON.parse(p.record || '{}');
      upsertRecord_(record);
      return output_({ ok: true }, callback);
    }
    return output_({ ok: false, error: 'unknown_action' }, callback);
  } catch (err) {
    return output_({ ok: false, error: String(err && err.message ? err.message : err) }, callback);
  }
}

function readRecords_() {
  const sh = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(SHEET_NAME);
  if (!sh) throw new Error('시트 탭을 찾을 수 없습니다: ' + SHEET_NAME);

  const lastRow = sh.getLastRow();
  if (lastRow < 3) return [];

  const values = sh.getRange(3, 1, lastRow - 2, 9).getValues();
  const out = [];

  values.forEach(row => {
    const date = normalizeSheetDate_(row[0]);
    if (!date) return;
    [
      { child: 'JAY', age: row[1], height: row[2], weight: row[3] },
      { child: 'RUI', age: row[4], height: row[5], weight: row[6] },
      { child: 'YUI', age: row[4], height: row[7], weight: row[8] }
    ].forEach(x => {
      const hasHeight = x.height !== '' && x.height != null;
      const hasWeight = x.weight !== '' && x.weight != null;
      if (!hasHeight && !hasWeight) return;

      out.push({
        child: x.child,
        date: date,
        ageMonths: x.age === '' || x.age == null ? null : Math.round(Number(x.age) * 120) / 10,
        height: hasHeight ? Number(x.height) : null,
        weight: hasWeight ? Number(x.weight) : null
      });
    });
  });

  return out;
}

function upsertRecord_(r) {
  if (!r || !['JAY', 'RUI', 'YUI'].includes(r.child) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(String(r.date || ''))) {
    throw new Error('기록의 아이 이름 또는 날짜 형식이 올바르지 않습니다.');
  }

  const sh = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(SHEET_NAME);
  if (!sh) throw new Error('시트 탭을 찾을 수 없습니다: ' + SHEET_NAME);

  const date = new Date(r.date + 'T12:00:00');
  const last = sh.getLastRow();
  let rowNum = 0;

  if (last >= 3) {
    const dates = sh.getRange(3, 1, last - 2, 1).getValues();
    for (let i = 0; i < dates.length; i++) {
      if (dates[i][0] instanceof Date &&
          Utilities.formatDate(dates[i][0], Session.getScriptTimeZone(), 'yyyy-MM-dd') === r.date) {
        rowNum = i + 3;
        break;
      }
    }
  }

  if (!rowNum) {
    rowNum = Math.max(last + 1, 3);
    sh.getRange(rowNum, 1).setValue(date);
    sh.getRange(rowNum, 2).setFormula('=YEARFRAC(DATE(2009,11,11),A' + rowNum + ',1)');
    sh.getRange(rowNum, 5).setFormula('=YEARFRAC(DATE(2015,5,20),A' + rowNum + ',1)');
  }

  const map = r.child === 'JAY'
    ? { age: 2, height: 3, weight: 4 }
    : r.child === 'RUI'
      ? { age: 5, height: 6, weight: 7 }
      : { age: 5, height: 8, weight: 9 };

  // Keep the spreadsheet's age formula intact; the app must not overwrite it.
  sh.getRange(rowNum, map.height).setValue(r.height == null ? '' : Number(r.height));
  sh.getRange(rowNum, map.weight).setValue(r.weight == null ? '' : Number(r.weight));
}

function output_(obj, callback) {
  const json = JSON.stringify(obj);
  if (callback && /^[A-Za-z_$][\w$]*$/.test(callback)) {
    return ContentService.createTextOutput(callback + '(' + json + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json)
    .setMimeType(ContentService.MimeType.JSON);
}


// Accept native date cells as well as dates imported/stored as text.
function normalizeSheetDate_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  if (typeof value === 'string') {
    const s = value.trim();
    let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
    if (m) return m[1] + '-' + String(m[2]).padStart(2, '0') + '-' + String(m[3]).padStart(2, '0');
    m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
    if (m) return m[3] + '-' + String(m[1]).padStart(2, '0') + '-' + String(m[2]).padStart(2, '0');
  }
  if (typeof value === 'number' && isFinite(value)) {
    const d = new Date(Date.UTC(1899, 11, 30) + value * 86400000);
    if (!isNaN(d.getTime())) return Utilities.formatDate(d, 'UTC', 'yyyy-MM-dd');
  }
  return '';
}

// Run this function manually in the Apps Script editor to diagnose why the app receives zero records.
// It logs counts and cell types only; it does not modify the spreadsheet.
function diagnoseSheet() {
  const sh = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(SHEET_NAME);
  if (!sh) throw new Error('시트 탭을 찾을 수 없습니다: ' + SHEET_NAME);
  const lastRow = sh.getLastRow();
  if (lastRow < 3) {
    Logger.log(JSON.stringify({ sheet: sh.getName(), lastRow: lastRow, rowsRead: 0 }));
    return;
  }
  const range = sh.getRange(3, 1, lastRow - 2, 9);
  const values = range.getValues();
  const displayed = range.getDisplayValues();
  let validDates = 0, populatedMeasurements = 0, returnedRecords = 0;
  const samples = [];
  values.forEach((row, i) => {
    const normalized = normalizeSheetDate_(row[0]);
    const hasMeasurement = [row[2], row[3], row[5], row[6], row[7], row[8]]
      .some(v => v !== '' && v != null);
    if (normalized) validDates++;
    if (hasMeasurement) populatedMeasurements++;
    if (normalized && hasMeasurement) returnedRecords += [
      [row[2], row[3]], [row[5], row[6]], [row[7], row[8]]
    ].filter(pair => pair.some(v => v !== '' && v != null)).length;
    if (samples.length < 3) {
      samples.push({
        row: i + 3,
        dateRaw: String(row[0]),
        dateType: Object.prototype.toString.call(row[0]),
        dateDisplay: displayed[i][0],
        jayHeight: row[2],
        jayWeight: row[3],
        ruiHeight: row[5],
        ruiWeight: row[6],
        yuiHeight: row[7],
        yuiWeight: row[8]
      });
    }
  });
  Logger.log(JSON.stringify({
    sheet: sh.getName(),
    lastRow: lastRow,
    rowsRead: values.length,
    validDates: validDates,
    rowsWithMeasurements: populatedMeasurements,
    expectedRecords: returnedRecords,
    samples: samples
  }, null, 2));
}
