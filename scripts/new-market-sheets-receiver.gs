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
  Logger.log('Lead intake access verified.');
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
    const short = lead.form_variant === 'short_ad_landing' && new RegExp('/' + (lead.market_key === 'tn_nashville' ? 'nashville-tn' : 'denver-co') + '/lp/(attic-insulation|insulation-removal)/?(?:[?#].*)?$').test(lead.source_page || '');
    const labels = {tn_nashville:'Nashville', co_denver:'Denver'};
    if (!labels[lead.market_key] || lead.market !== labels[lead.market_key]
        || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(lead.submission_id || '')
        || !lead.first_name || !lead.phone || !/^\d{5}$/.test(lead.zip || '')
        || (!short && (!lead.email || !lead.address || !lead.city || !lead.state))) {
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
        tryAlertRow(sheet, index + 2);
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
    sheet.getRange(next,22).setValue('pending');
    SpreadsheetApp.flush();
    tryAlertRow(sheet, next);
    return intakeJson({ok:true,duplicate:false,submission_id:lead.submission_id,market_key:lead.market_key});
  } catch (error) {
    // Do not return or log names, addresses, payloads, tokens, or sheet content.
    return intakeJson({ok:false});
  } finally {
    if (lock && lock.hasLock()) lock.releaseLock();
  }
}

// Email only the owner approved by the user. No recipient comes from a lead.
const LEAD_ALERT_TO = 'patrick@goodattic.energy';

function setupAlerts() {
  const sheet = SpreadsheetApp.openById(LEAD_SHEET_ID).getSheetByName('Leads');
  if (!sheet) throw new Error('lead_sheet_missing');
  MailApp.getRemainingDailyQuota();
  sheet.getRange(1,22).setValue('Alert status');
  PropertiesService.getScriptProperties().setProperty('ALERTS_ENABLED', 'true');
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'retryLeadAlerts')) {
    ScriptApp.newTrigger('retryLeadAlerts').timeBased().everyMinutes(5).create();
  }
  Logger.log('Lead alerts enabled for Patrick only.');
}

function tryAlertRow(sheet, row) {
  if (PropertiesService.getScriptProperties().getProperty('ALERTS_ENABLED') !== 'true') return;
  const values = sheet.getRange(row,1,1,22).getValues()[0];
  if (String(values[21] || '').startsWith('sent ')) return;
  if (!['Nashville','Denver'].includes(values[1]) || !/^[0-9a-f-]{36}$/i.test(values[20] || '')) return;
  try {
    if (MailApp.getRemainingDailyQuota() < 1) return;
    const lines = ['New Good Attic website inquiry', 'Market: ' + values[1]];
    LEAD_HEADERS.slice(2).forEach((label,i) => lines.push(label + ': ' + String(values[i+2] || 'Not provided')));
    lines.push('', 'Leads sheet: https://docs.google.com/spreadsheets/d/' + LEAD_SHEET_ID + '/edit');
    MailApp.sendEmail({to:LEAD_ALERT_TO,subject:'Good Attic - New ' + values[1] + ' website lead',body:lines.join('\n'),name:'Good Attic Lead Alerts'});
    sheet.getRange(row,22).setValue('sent ' + new Date().toISOString());
    SpreadsheetApp.flush();
  } catch (error) {
    sheet.getRange(row,22).setValue('pending');
  }
}

function retryLeadAlerts() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const sheet = SpreadsheetApp.openById(LEAD_SHEET_ID).getSheetByName('Leads');
    if (!sheet || sheet.getLastRow() < 2) return;
    const statuses = sheet.getRange(2,22,sheet.getLastRow()-1,1).getValues();
    let attempts = 0;
    for (let i=0; i<statuses.length && attempts<25; i++) {
      if (statuses[i][0] === 'pending') { tryAlertRow(sheet,i+2); attempts++; }
    }
  } finally { lock.releaseLock(); }
}

function sendAlertTest() {
  MailApp.sendEmail({to:LEAD_ALERT_TO,subject:'Good Attic - Lead alert setup test',body:'Nashville and Denver website lead alerts are configured for Patrick only. This is a setup test, not a customer inquiry.',name:'Good Attic Lead Alerts'});
  Logger.log('Setup test sent to Patrick.');
}
