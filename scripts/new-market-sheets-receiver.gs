// Deploy as a Web app, executing as the owner. The endpoint accepts writes
// only with the server-side shared secret; it never returns spreadsheet data.
const LEAD_SHEET_ID = '1OYkOkR6CJtMdV2bSpXCAEAjEoxxJ_5Q4vDs6LCB49NE';
const LEAD_HEADERS = ['Received (UTC)', 'Market', 'First name', 'Last name', 'Phone', 'Email', 'Street address', 'City', 'State', 'ZIP', 'Project types', 'Preferred day', 'Preferred time', 'Notes', 'Source page', 'How heard', 'UTM source', 'UTM medium', 'UTM campaign', 'Click ID', 'Submission ID'];

function setupIntake() {
  const properties = PropertiesService.getScriptProperties();
  if (!properties.getProperty('INTAKE_SECRET')) {
    properties.setProperty('INTAKE_SECRET', Utilities.getUuid() + Utilities.getUuid());
  }
  // Verify access before the operator configures Cloudflare. Never run this
  // function from an HTTP request or expose its result from the web app.
  const sheet = SpreadsheetApp.openById(LEAD_SHEET_ID).getSheetByName('Leads');
  if (!sheet) throw new Error('lead_sheet_missing');
  Logger.log('Cloudflare NEW_MARKET_SHEETS_WEBHOOK_SECRET: ' + properties.getProperty('INTAKE_SECRET'));
}

function intakeJson(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}

function safeSheetText(value, maximum) {
  const text = typeof value === 'string' ? value.slice(0, maximum || 500) : '';
  return /^[=+\-@\t\r\n]/.test(text) ? "'" + text : text;
}

function doPost(event) {
  let lock;
  try {
    if (!event || !event.postData || event.postData.contents.length > 30000) return intakeJson({ok:false});
    const body = JSON.parse(event.postData.contents);
    const expected = PropertiesService.getScriptProperties().getProperty('INTAKE_SECRET');
    if (!expected || body.secret !== expected) return intakeJson({ok:false});
    const lead = body.lead || {};
    const labels = {tn_nashville:'Nashville', co_denver:'Denver'};
    if (!labels[lead.market_key] || lead.market !== labels[lead.market_key]
        || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(lead.submission_id || '')
        || !lead.first_name || !lead.phone || !lead.email || !lead.address || !lead.city || !lead.state || !lead.zip) {
      return intakeJson({ok:false});
    }
    const received = new Date(lead.received_at);
    if (!Number.isFinite(received.getTime())) return intakeJson({ok:false});
    lock = LockService.getScriptLock();
    lock.waitLock(10000);
    const sheet = SpreadsheetApp.openById(LEAD_SHEET_ID).getSheetByName('Leads');
    if (!sheet || JSON.stringify(sheet.getRange(1,1,1,21).getValues()[0]) !== JSON.stringify(LEAD_HEADERS)) {
      throw new Error('sheet_headers_changed');
    }
    const last = sheet.getLastRow();
    if (last > 1) {
      const ids = sheet.getRange(2,21,last-1,1).getValues();
      const index = ids.findIndex(row => row[0] === lead.submission_id);
      if (index >= 0) {
        if (sheet.getRange(index+2,2,1,1).getValues()[0][0] !== labels[lead.market_key]) return intakeJson({ok:false});
        return intakeJson({ok:true,duplicate:true,submission_id:lead.submission_id,market_key:lead.market_key});
      }
    }
    const keys = ['market','first_name','last_name','phone','email','address','city','state','zip','project_types','preferred_day','preferred_time','notes','source_page','how_heard','utm_source','utm_medium','utm_campaign','click_id','submission_id'];
    const values = [received].concat(keys.map(key => safeSheetText(lead[key], key === 'notes' ? 2000 : 500)));
    const next = last + 1;
    if (next > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 100);
    sheet.getRange(next,2,1,20).setNumberFormat('@');
    sheet.getRange(next,1,1,21).setValues([values]);
    sheet.getRange(next,1,1,1).setNumberFormat('yyyy-mm-dd hh:mm:ss');
    SpreadsheetApp.flush();
    return intakeJson({ok:true,duplicate:false,submission_id:lead.submission_id,market_key:lead.market_key});
  } catch (error) {
    // Do not return or log names, addresses, payloads, tokens, or sheet content.
    return intakeJson({ok:false});
  } finally {
    if (lock && lock.hasLock()) lock.releaseLock();
  }
}
