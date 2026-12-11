import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import {sheetLeadRecord} from '../server/new-market-sheet-intake.js';
import {_private as leads} from '../functions/api/leads.js';
const source=readFileSync(new URL('../scripts/new-market-sheets-receiver.gs',import.meta.url),'utf8');
const headers=['Received (UTC)', 'Market', 'First name', 'Last name', 'Phone', 'Email', 'Street address', 'City', 'State', 'ZIP', 'Project types', 'Preferred day', 'Preferred time', 'Notes', 'Source page', 'How heard', 'UTM source', 'UTM medium', 'UTM campaign', 'Click ID', 'Submission ID'];
function fixture(){
  const rows=[[...headers,'Alert status']],messages=[],triggers=[];
  const properties=new Map([['INTAKE_SECRET','fixture-secret'],['ALERTS_ENABLED','true']]);
  let locked=false,mailFailure=false;
  const sheet={getLastRow:()=>rows.length,getMaxRows:()=>1000,getRange:(r,c,n=1,w=1)=>({
    getValues:()=>Array.from({length:n},(_,i)=>Array.from({length:w},(_,j)=>rows[r-1+i]?.[c-1+j]??'')),
    setValues(values){values.forEach((row,i)=>{rows[r-1+i] ||= [];row.forEach((v,j)=>{rows[r-1+i][c-1+j]=v;});});},
    setValue(value){rows[r-1] ||= [];rows[r-1][c-1]=value;},setNumberFormat(){},
  })};
  const runtime=vm.runInNewContext(source+';({doPost,setupAlerts,retryLeadAlerts})',{
    PropertiesService:{getScriptProperties:()=>({getProperty:k=>properties.get(k),setProperty:(k,v)=>properties.set(k,v)})},
    SpreadsheetApp:{openById:()=>({getSheetByName:()=>sheet}),flush(){}},
    LockService:{getScriptLock:()=>({waitLock(){locked=true;},tryLock(){locked=true;return true;},hasLock:()=>locked,releaseLock(){locked=false;}})},
    MailApp:{getRemainingDailyQuota:()=>100,sendEmail(message){if(mailFailure)throw Error('temporary_email_failure');messages.push(message);}},
    ScriptApp:{getProjectTriggers:()=>triggers,newTrigger:name=>({timeBased:()=>({everyMinutes:minutes=>({create(){triggers.push({getHandlerFunction:()=>name,minutes});}})})})},
    Logger:{log(){}},ContentService:{MimeType:{JSON:'json'},createTextOutput:value=>({setMimeType:()=>JSON.parse(value)})},
  });
  return {runtime,rows,messages,triggers,setMailFailure:v=>{mailFailure=v;},post:lead=>runtime.doPost({postData:{contents:JSON.stringify({secret:'fixture-secret',lead})}})};
}
function record(slug='nashville-tn',id='604eb2c7-8c17-4196-a67a-6197dd56f8e2'){
  const page_path=`/${slug}/lp/attic-insulation/`;
  const p={form_variant:'short_ad_landing',page_path,page_url:'https://goodattic.energy'+page_path,name:'Synthetic Alert',phone:'6295550100',zip:slug==='nashville-tn'?'37027':'80121',project_type:['Attic Insulation'],additional_notes:'Fixture only'};
  return sheetLeadRecord(leads.buildLead(p,id,null,leads.shortAdMarketFor(p)),p);
}
test('real receiver accepts both short ad contracts, stores incomplete contact details honestly, and emails only Patrick',()=>{
  const f=fixture();
  for(const [slug,id] of [['nashville-tn','604eb2c7-8c17-4196-a67a-6197dd56f8e2'],['denver-co','704eb2c7-8c17-4196-a67a-6197dd56f8e2']]){
    const lead=record(slug,id);assert.equal(lead.form_variant,'short_ad_landing');assert.equal(f.post(lead).ok,true);
    assert.equal(f.post(lead).duplicate,true);
  }
  assert.equal(f.rows.length,3);assert.equal(f.messages.length,2);
  for(const message of f.messages){assert.equal(message.to,'patrick@goodattic.energy');assert.equal(message.cc,undefined);assert.equal(message.bcc,undefined);assert.match(message.body,/Email: Not provided/);}
  assert.match(f.messages[0].subject,/Nashville/);assert.match(f.messages[1].subject,/Denver/);
  assert.equal(f.rows[1][5],'');assert.match(f.rows[1][21],/^sent /);
  for(const bad of [{...record(),form_variant:'standard'},{...record(),source_page:'https://goodattic.energy/nashville-tn/'},{...record(),zip:''}])assert.equal(f.post(bad).ok,false);
});
test('email failures preserve confirmed lead storage and retry the pending alert without another lead row',()=>{
  const f=fixture();f.setMailFailure(true);
  assert.equal(f.post(record()).ok,true);assert.equal(f.rows[1][21],'pending');assert.equal(f.messages.length,0);
  f.setMailFailure(false);f.runtime.retryLeadAlerts();assert.equal(f.messages.length,1);assert.match(f.rows[1][21],/^sent /);
  f.runtime.retryLeadAlerts();assert.equal(f.messages.length,1);assert.equal(f.rows.length,2);
});
test('alert setup adds a single retry trigger and preserves the existing lead columns',()=>{
  const f=fixture();f.runtime.setupAlerts();f.runtime.setupAlerts();assert.equal(f.triggers.length,1);assert.equal(f.triggers[0].minutes,5);assert.deepEqual(f.rows[0].slice(0,21),headers);
});
