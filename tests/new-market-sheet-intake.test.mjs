import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { onRequestPost, _private as leads } from '../functions/api/leads.js';
import { newSheetMarket, sheetLeadRecord, submitNewMarketSheetLead } from '../server/new-market-sheet-intake.js';

const id = '604eb2c7-8c17-4196-a67a-6197dd56f8e2';
const payload = { first_name:'Fixture', last_name:'Homeowner', phone:'6155550100', email:'fixture@example.invalid', street_address:'1 Fixture St', city:'Nashville', state:'TN', zip:'37201', page_path:'/nashville-tn/', page_market:'tn_nashville', submission_id:id, preferred_day:'2027-01-05', preferred_time:'Morning' };
const request = body => new Request('https://goodattic.energy/api/leads',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
const config = {NEW_MARKET_SHEETS_WEBHOOK_URL:'https://script.google.com/macros/s/fixture/exec',NEW_MARKET_SHEETS_WEBHOOK_SECRET:'fixture-secret'};

test('new market pages and general forms route to Sheets while established market routing is retained', () => {
  for (const [path, market] of [['/nashville-tn/','tn_nashville'],['/denver-co/','co_denver'],['/salt-lake-city-ut/','ut'],['/st-louis-mo/','mo_stl'],['/kansas-city-mo/','mo_kc']]) {
    assert.equal(leads.inferMarket({page_path:path}),market);
  }
  assert.equal(leads.inferMarket({state:'CO'}),'co_denver');
  assert.equal(leads.inferMarket({state:'TN'}),'tn_nashville');
  assert.equal(leads.inferMarket({page_path:'/st-louis-mo/',state:'TN'}),'mo_stl');
  assert.equal(newSheetMarket({page_path:'/denver-coincident/'}),'');
  assert.equal(newSheetMarket({page_path:'/resources/hot-upstairs-rooms-nashville-tn/'}),'tn_nashville');
  assert.equal(newSheetMarket({page_market:'__proto__'}),'');
  const suburbs=JSON.parse(readFileSync(new URL('../content/new-markets/suburbs.json',import.meta.url),'utf8'));
  for(const suburb of suburbs){
    const page_path=`/${suburb.market}/service-areas/${suburb.slug}/`;
    const expected=suburb.market==='nashville-tn'?'tn_nashville':'co_denver';
    assert.equal(newSheetMarket({page_path}),expected);
    assert.equal(leads.inferMarket({page_path}),expected);
  }
  const lead=leads.buildLead(payload,id);
  assert.equal(lead.market_label,'Nashville');
  assert.equal(sheetLeadRecord(lead,payload).preferred_day,'2027-01-05');
});

test('missing Sheet config cannot create a Jobber Request or falsely accept an inquiry',async () => {
  const response=await onRequestPost({request:request(payload),env:{}});
  assert.equal(response.status,503);
  assert.equal((await response.json()).ok,false);
  const invalid=await onRequestPost({request:request({...payload,email:''}),env:{}});
  assert.equal(invalid.status,400);
});

test('Sheet delivery requires a matching durable receipt and keeps the secret server-side',async () => {
  const lead=leads.buildLead(payload,id);
  const sent=[];
  const fetcher=async (url,options)=>{
    sent.push([url,JSON.parse(options.body)]);
    return Response.json({ok:true,submission_id:id,market_key:'tn_nashville',duplicate:true});
  };
  assert.deepEqual(await submitNewMarketSheetLead(config,lead,payload,{fetcher}),{duplicate:true});
  assert.equal(sent[0][1].secret,'fixture-secret');
  for(const receipt of [{ok:false},{ok:true,submission_id:'wrong',market_key:'tn_nashville'},{ok:true,submission_id:id,market_key:'co_denver'}]) {
    await assert.rejects(submitNewMarketSheetLead(config,lead,payload,{fetcher:async()=>Response.json(receipt)}));
  }
  await assert.rejects(submitNewMarketSheetLead({...config,NEW_MARKET_SHEETS_WEBHOOK_URL:'https://example.invalid/exec'},lead,payload,{fetcher}),/not_configured/);
});

test('new markets are accepted only after the Sheet confirms storage and never reach Jobber',async () => {
  const original=globalThis.fetch;
  const calls=[];
  globalThis.fetch=async (url,options)=>{
    calls.push(String(url));
    const body=JSON.parse(options.body);
    return Response.json({ok:true,submission_id:body.lead.submission_id,market_key:body.lead.market_key});
  };
  try {
    const response=await onRequestPost({request:request(payload),env:config});
    assert.equal(response.status,200);
    const body=await response.json();
    assert.equal(body.delivery_destination,'google_sheets');
    assert.equal(body.transaction_id,id);
    assert.equal(body.transaction_confirmed,true);
    assert.equal(calls.length,1);
    assert.match(calls[0],/^https:\/\/script.google.com\//);
    assert.equal(JSON.stringify(body).includes('fixture-secret'),false);
  } finally {globalThis.fetch=original;}
});

test('Apps Script receiver authenticates, prevents formula injection, and deduplicates retries under a lock',()=>{
  const code=readFileSync(new URL('../scripts/new-market-sheets-receiver.gs',import.meta.url),'utf8');
  const headers=['Received (UTC)', 'Market', 'First name', 'Last name', 'Phone', 'Email', 'Street address', 'City', 'State', 'ZIP', 'Project types', 'Preferred day', 'Preferred time', 'Notes', 'Source page', 'How heard', 'UTM source', 'UTM medium', 'UTM campaign', 'Click ID', 'Submission ID'];
  const rows=[headers];let locked=false,flushes=0;
  const sheet={getLastRow:()=>rows.length,getMaxRows:()=>1000,getRange:(r,c,n=1,w=1)=>({
    getValues:()=>rows.slice(r-1,r-1+n).map(row=>row.slice(c-1,c-1+w)),
    setValues(values){assert.equal(locked,true);values.forEach((row,i)=>{rows[r-1+i]=row;});},setNumberFormat(){},setValue(value){rows[r-1] ||= [];rows[r-1][c-1]=value;},
  })};
  const runtime=vm.runInNewContext(code+';({doPost,safeSheetText})',{
    PropertiesService:{getScriptProperties:()=>({getProperty:()=> 'fixture-secret'})},
    LockService:{getScriptLock:()=>({waitLock(){locked=true;},hasLock:()=>locked,releaseLock(){locked=false;}})},
    SpreadsheetApp:{openById:()=>({getSheetByName:()=>sheet}),flush(){flushes++;}},
    ContentService:{createTextOutput:value=>({setMimeType:()=>JSON.parse(value)}),MimeType:{JSON:'application/json'}},
  });
  const record=sheetLeadRecord(leads.buildLead({...payload,additional_notes:'=IMPORTXML("bad")'},id),payload);
  const event=secret=>({postData:{contents:JSON.stringify({secret,lead:record})}});
  assert.equal(runtime.doPost(event('wrong')).ok,false);
  assert.equal(rows.length,1);
  assert.equal(runtime.doPost(event('fixture-secret')).ok,true);
  assert.equal(rows.length,2);
  assert.equal(rows[1][13],"'=IMPORTXML(\"bad\")");
  assert.equal(runtime.doPost(event('fixture-secret')).duplicate,true);
  assert.equal(rows.length,2);
  assert.equal(flushes,1);
  assert.equal(locked,false);
});
