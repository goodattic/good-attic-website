import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {onRequestPost,_private as leads} from '../functions/api/leads.js';
const root=new URL('../dist/',import.meta.url).pathname;
const cases=['nashville-tn','denver-co'].flatMap(market=>['attic-insulation','insulation-removal'].map(service=>({market,service,route:`/${market}/lp/${service}/`,key:market==='nashville-tn'?'tn_nashville':'co_denver'})));
const payload=c=>({form_variant:'short_ad_landing',page_path:c.route,page_market:c.key,page_url:'https://goodattic.energy'+c.route,name:'Preview Test',phone:'6155550100',zip:c.market==='nashville-tn'?'37027':'80121',project_type:[c.service==='attic-insulation'?'Attic Insulation':'Insulation Removal'],additional_notes:'Synthetic short-form test',utm_source:'google',utm_medium:'cpc',utm_campaign:'new-market-test',gclid:'test-click',submission_id:'604eb2c7-8c17-4196-a67a-6197dd56f8e2'});
const request=p=>new Request('https://goodattic.energy/api/leads',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(p)});

test('four new ad pages retain the shipped layout and use accurate national contacts without old-market proof, promises or geo mappings',()=>{
  const sitemap=readFileSync(path.join(root,'sitemap.xml'),'utf8');
  for(const c of cases){
    const file=path.join(root,c.route.slice(1),'index.html');const html=readFileSync(file,'utf8');
    assert.match(html,new RegExp(`data-lp-market="${c.key}"`));
    assert.match(html,/<meta name="robots" content="noindex,nofollow">/);
    assert.match(html,/class="lp-hero/);assert.match(html,/class="lp-collage/);
    assert.match(html,/name="form_variant" value="short_ad_landing"/);
    assert.match(html,/name="form_name" value="(?:Nashville|Denver)/);
    assert.match(html,/name="name"[^>]*required/);assert.match(html,/name="phone"[^>]*required/);assert.match(html,/name="zip"[^>]*required/);
    assert.match(html,/name="project_type"/);assert.match(html,/name="additional_notes"/);
    assert.match(html,/photos from our established markets/);
    assert.doesNotMatch(html,/Kansas City|kansas-city-mo|816-434|same.day quote|five.star reviews|★★★★★|phone_conversion_callback|phone_conversion_number|city: \{/i);
    assert.ok(!sitemap.includes('https://goodattic.energy'+c.route));
    assert.ok([...html.matchAll(/href="((?:tel|sms):[^"]+)"/g)].every(m=>m[1].endsWith(c.market==='nashville-tn'?'+16292607369':'+18555128842')));
    for(const m of html.matchAll(/(?:href|src)="([^"]+)"/g)){
      if(/^(?:https?:|tel:|sms:|mailto:|#)/.test(m[1]))continue;
      const href=m[1].split(/[?#]/)[0];const target=href.startsWith('/')?path.resolve(root,'.'+href):path.resolve(path.dirname(file),href);
      assert.ok(target.startsWith(root)&&existsSync(target),c.route+': broken '+href);
    }
  }
});

test('short ad submissions on all four exact new URLs require a confirmed Sheet receipt and never call Jobber',async()=>{
  const original=globalThis.fetch;const calls=[];
  globalThis.fetch=async(url,options)=>{const body=JSON.parse(options.body);calls.push({url:String(url),body});return Response.json({ok:true,submission_id:body.lead.submission_id,market_key:body.lead.market_key});};
  try{
    for(const c of cases){
      calls.length=0;const p=payload(c);
      assert.equal(leads.shortAdMarketFor(p),c.key);
      const response=await onRequestPost({request:request(p),env:{NEW_MARKET_SHEETS_WEBHOOK_URL:'https://script.google.com/macros/s/fixture/exec',NEW_MARKET_SHEETS_WEBHOOK_SECRET:'fixture-secret'}});
      assert.equal(response.status,200);const result=await response.json();
      assert.equal(result.delivery_destination,'google_sheets');assert.equal(result.transaction_confirmed,true);
      assert.equal(calls.length,1);assert.match(calls[0].url,/^https:\/\/script.google.com\//);
      const record=calls[0].body.lead;
      assert.equal(record.market_key,c.key);assert.equal(record.first_name,'Preview');assert.equal(record.last_name,'Test');
      assert.equal(record.zip,p.zip);assert.equal(record.project_types,p.project_type[0]);assert.equal(record.notes,p.additional_notes);
      assert.ok(record.source_page.includes(c.route));assert.equal(record.utm_campaign,p.utm_campaign);assert.equal(record.click_id,p.gclid);
      for(const invalid of [{...p,form_variant:''},{...p,page_path:c.route+'extra/'},{...p,project_type:[]},{...p,phone:''},{...p,zip:'bad'}]){
        calls.length=0;const res=await onRequestPost({request:request(invalid),env:{}});assert.equal(res.status,400);assert.equal(calls.length,0);
      }
      const missing=await onRequestPost({request:request(p),env:{}});assert.equal(missing.status,503);assert.equal((await missing.json()).ok,false);
    }
  }finally{globalThis.fetch=original;}
});

test('six browser flows use this exact built ad candidate and keep Sheet conversion signals separate from Jobber',async()=>{
  const {createHash}=await import('node:crypto');
  const evidence=JSON.parse(readFileSync(new URL('../release-evidence/new-market-lp-browser-results.json',import.meta.url),'utf8'));
  assert.equal(evidence.results.length,6);
  for(const [file,hash] of Object.entries(evidence.fingerprint))assert.equal(createHash('sha256').update(readFileSync(new URL('../'+file,import.meta.url))).digest('hex'),hash,'Stale browser evidence: '+file);
  for(const result of evidence.results){
    assert.equal(result.pass,true,result.failure);assert.deepEqual(result.errors,[]);
    assert.equal(result.requests.length,1);assert.equal(result.signals.length,0);
    assert.equal(result.requests[0].form_variant,'short_ad_landing');
  }
});
