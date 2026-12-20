const SPREADSHEET_ID = '1tyCSDZwu77pMg9d6KpdptAbfmLo3iYmx6ZSQtQbFNg4';
const SHEET_NAME = 'Sheet1';

// Deploy as a web app that executes as the spreadsheet owner.
// Keep SYNC_TOKEN in Script Properties; never put it in this source file.
function doGet(e) {
  const p = e.parameter || {};
  const callback = String(p.callback || '');
  const token = PropertiesService.getScriptProperties().getProperty('SYNC_TOKEN');
  if (!token || p.token !== token) return output_({ ok:false, error:'unauthorized' }, callback);
  try {
    if (p.action === 'list') return output_({ ok:true, records: readRecords_() }, callback);
    if (p.action === 'upsert') {
      const r = JSON.parse(p.record || '{}');
      upsertRecord_(r);
      return output_({ ok:true }, callback);
    }
    return output_({ ok:false, error:'unknown_action' }, callback);
  } catch (err) {
    return output_({ ok:false, error:String(err) }, callback);
  }
}

function readRecords_() {
  const sh = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(SHEET_NAME);
  if (!sh) throw new Error('Sheet not found: ' + SHEET_NAME);
  const values = sh.getRange(3, 1, Math.max(sh.getLastRow()-2, 0), 9).getValues();
  const out = [];
  values.forEach(row => {
    const d = row[0];
    if (!(d instanceof Date)) return;
    const date = Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
    [
      { child:'JAY', age:row[1], height:row[2], weight:row[3] },
      { child:'RUI', age:row[4], height:row[5], weight:row[6] },
      { child:'YUI', age:row[4], height:row[7], weight:row[8] }
    ].forEach(x => {
      if (x.height === '' && x.weight === '' && x.height == null && x.weight == null) return;
      if ((x.height === '' || x.height == null) && (x.weight === '' || x.weight == null)) return;
      out.push({ child:x.child, date, ageMonths:x.age === '' || x.age == null ? null : Math.round(Number(x.age)*120)/10,
        height:x.height === '' || x.height == null ? null : Number(x.height),
        weight:x.weight === '' || x.weight == null ? null : Number(x.weight) });
    });
  });
  return out;
}

function upsertRecord_(r) {
  if (!['JAY','RUI','YUI'].includes(r.child) || !/^\\d{4}-\\d{2}-\\d{2}$/.test(r.date || '')) throw new Error('Invalid record');
  const sh = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(SHEET_NAME);
  if (!sh) throw new Error('Sheet not found: ' + SHEET_NAME);
  const date = new Date(r.date + 'T12:00:00');
  const last = sh.getLastRow();
  let rowNum = 0;
  if (last >= 3) {
    const dates = sh.getRange(3,1,last-2,1).getValues();
    for (let i=0;i<dates.length;i++) {
      if (dates[i][0] instanceof Date && Utilities.formatDate(dates[i][0], Session.getScriptTimeZone(), 'yyyy-MM-dd') === r.date) { rowNum=i+3; break; }
    }
  }
  if (!rowNum) { rowNum = Math.max(last+1,3); sh.getRange(rowNum,1).setValue(date); }
  const map = r.child === 'JAY' ? {age:2,height:3,weight:4} : r.child === 'RUI' ? {age:5,height:6,weight:7} : {age:5,height:8,weight:9};
  if (r.ageMonths != null && r.ageMonths !== '') sh.getRange(rowNum,map.age).setValue(Number(r.ageMonths)/12);
  sh.getRange(rowNum,map.height).setValue(r.height == null ? '' : Number(r.height));
  sh.getRange(rowNum,map.weight).setValue(r.weight == null ? '' : Number(r.weight));
}

function output_(obj, callback) {
  const json = JSON.stringify(obj);
  if (callback && /^[A-Za-z_$][\\w$]*$/.test(callback)) return ContentService.createTextOutput(callback + '(' + json + ');').setMimeType(ContentService.MimeType.JAVASCRIPT);
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}