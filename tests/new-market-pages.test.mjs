import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import vm from 'node:vm';
const root=new URL('../dist/',import.meta.url).pathname;

test('both new hubs have valid internal destinations, national contact links, matching FAQ schema, and no invented local offices',()=>{
  for(const [slug,city,state] of [['nashville-tn','Nashville','TN'],['denver-co','Denver','CO']]){
    const filename=path.join(root,slug,'index.html');
    const html=readFileSync(filename,'utf8');
    assert.match(html,new RegExp(`<h1>Attic Insulation &amp; Services in ${city}</h1>`));
    assert.ok(html.includes(`rel="canonical" href="https://goodattic.energy/${slug}/"`));
    const phones=[...html.matchAll(/href="((?:tel|sms):[^"]+)"/g)].map(m=>m[1]);
    assert.ok(phones.length>=4);
    assert.ok(phones.every(phone=>phone.endsWith('+18555128842')));
    assert.match(html,/data-lead-form/);
    for(const m of html.matchAll(/(?:href|src)="([^"]+)"/g)){
      if(/^(?:https?:|tel:|sms:|mailto:|#)/.test(m[1]))continue;
      const href=m[1].split(/[?#]/)[0];
      const target=href.startsWith("/")?path.resolve(root,"."+href):path.resolve(path.dirname(filename),href);
      assert.ok((target===path.resolve(root)||target.startsWith(root)),`out of tree: ${m[1]}`);
      assert.ok(existsSync(target)||existsSync(path.join(target,'index.html')),`broken ${slug} link: ${m[1]}`);
    }
    const schemas=[...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
    const service=schemas.find(s=>s['@type']==='Service');
    assert.equal(service.areaServed.name,`${city}, ${state}`);
    assert.equal(service.availableChannel.servicePhone.telephone,'+18555128842');
    assert.equal(schemas.some(s=>s['@type']==='HomeAndConstructionBusiness'),false);
    const faq=schemas.find(s=>s['@type']==='FAQPage');
    for(const question of faq.mainEntity){assert.ok(html.includes(question.name));assert.ok(html.includes(question.acceptedAnswer.text));}
  }
});

test('new market interaction rules identify exact paths and preserve existing regional contact numbers',()=>{
  const source=readFileSync(new URL('../src/site-interactions.js',import.meta.url),'utf8');
  const slice=source.slice(source.indexOf('const pageContextRules = ['),source.indexOf('const addressAutocompleteBiases ='));
  const rules=vm.runInNewContext(slice+';({pageContextRules,marketContactNumbers})');
  for(const [slug,key] of [['nashville-tn','tn_nashville'],['denver-co','co_denver']]){
    assert.equal(rules.pageContextRules.find(r=>r.pattern.test('/'+slug+'/'))?.market,key);
    assert.equal(rules.pageContextRules.some(r=>r.pattern.test('/'+slug+'oops/')),false);
    assert.equal(rules.marketContactNumbers[key].smsHref,'sms:+18555128842');
  }
  assert.equal(rules.marketContactNumbers.ut.phoneDisplay,'385-336-4442');
  assert.equal(rules.marketContactNumbers.mo_stl.phoneDisplay,'314-931-2620');
  assert.equal(rules.marketContactNumbers.mo_kc.phoneDisplay,'816-434-0308');
});
