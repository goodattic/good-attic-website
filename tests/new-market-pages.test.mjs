import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import vm from 'node:vm';
const root=new URL('../dist/',import.meta.url).pathname;
const suburbs=JSON.parse(readFileSync(new URL('../content/new-markets/suburbs.json',import.meta.url),'utf8'));

test('eleven priority suburb pages are discoverable and retain the correct market, quote destination, metadata, and complete internal links',()=>{
  assert.equal(suburbs.length,11);
  const sitemap=readFileSync(path.join(root,'sitemap.xml'),'utf8');
  const interactions=readFileSync(new URL('../src/site-interactions.js',import.meta.url),'utf8');
  const rules=vm.runInNewContext(interactions.slice(interactions.indexOf('const pageContextRules = ['),interactions.indexOf('const addressAutocompleteBiases ='))+';pageContextRules');
  for(const suburb of suburbs){
    const route=`/${suburb.market}/service-areas/${suburb.slug}/`;
    const file=path.join(root,route.slice(1),'index.html');
    const html=readFileSync(file,'utf8');
    const url='https://goodattic.energy'+route;
    const hub=readFileSync(path.join(root,suburb.market,'index.html'),'utf8');
    assert.ok(hub.includes(`href="${route}"`),route+': missing hub link');
    assert.equal(sitemap.split(`<loc>${url}</loc>`).length,2,route+': sitemap entry');
    assert.equal(rules.find(r=>r.pattern.test(route))?.market,suburb.market==='nashville-tn'?'tn_nashville':'co_denver');
    assert.equal((html.match(/<h1(?:\s|>)/g)||[]).length,1);
    assert.ok(html.includes(suburb.focusTitle));
    assert.ok(html.includes(suburb.focus));
    assert.ok(html.includes(`rel="canonical" href="${url}"`));
    assert.match(html,/data-lead-endpoint="\/api\/leads"/);
    assert.doesNotMatch(html,/Leawood|leawood-ks|same.day appointment|lifetime warranty|#local-business|\$\d/);
    const phones=[...html.matchAll(/href="((?:tel|sms):[^"]+)"/g)].map(m=>m[1]);
    assert.ok(phones.length>=4&&phones.every(p=>p.endsWith(suburb.market==='nashville-tn'?'+16292607369':'+17196273417')));
    for(const m of html.matchAll(/(?:href|src)="([^"]+)"/g)){
      if(/^(?:https?:|tel:|sms:|mailto:|#)/.test(m[1]))continue;
      const href=m[1].split(/[?#]/)[0];
      const target=href.startsWith('/')?path.resolve(root,'.'+href):path.resolve(path.dirname(file),href);
      assert.ok(target===path.resolve(root)||target.startsWith(root),route+': escaping link '+href);
      assert.ok(existsSync(target),route+': broken '+href);
    }
    const schemas=[...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
    const service=schemas.find(s=>s['@type']==='Service');
    assert.equal(service.url,url);
    assert.equal(service.areaServed.name,suburb.city+(suburb.market==='nashville-tn'?', TN':', CO'));
    assert.equal(service.availableChannel.servicePhone.telephone,suburb.market==='nashville-tn'?'629-260-7369':'719-627-3417');
    assert.equal(schemas.find(s=>s['@type']==='BreadcrumbList').itemListElement.at(-1).item,url);
    assert.equal(schemas.some(s=>s['@type']==='LocalBusiness'||s['@type']==='HomeAndConstructionBusiness'),false);
    for(const q of schemas.find(s=>s['@type']==='FAQPage').mainEntity){assert.ok(html.includes(q.name));assert.ok(html.includes(q.acceptedAnswer.text));}
  }
});

test('both new hubs have valid internal destinations, national contact links, matching FAQ schema, and no invented local offices',()=>{
  for(const [slug,city,state] of [['nashville-tn','Nashville','TN'],['denver-co','Denver','CO']]){
    const filename=path.join(root,slug,'index.html');
    const html=readFileSync(filename,'utf8');
    assert.match(html,new RegExp(`<h1[^>]*>Attic Services in ${city}</h1>`));
    assert.match(html,/data-service-carousel/);
    assert.match(html,/data-hotspot/);
    assert.match(html,/id="process"/);
    assert.match(html,/roughly a one-hour drive of the city center/);
    assert.ok(html.includes(slug==='nashville-tn'?'Brentwood':'Highlands Ranch'));
    assert.ok(html.includes(`rel="canonical" href="https://goodattic.energy/${slug}/"`));
    const phones=[...html.matchAll(/href="((?:tel|sms):[^"]+)"/g)].map(m=>m[1]);
    assert.ok(phones.length>=4);
    assert.ok(phones.every(phone=>phone.endsWith(slug==='nashville-tn'?'+16292607369':'+17196273417')));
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
    assert.equal(service.availableChannel.servicePhone.telephone.replace(/\D/g,''),slug==='nashville-tn'?'6292607369':'7196273417');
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
    assert.equal(rules.marketContactNumbers[key].smsHref,slug==='nashville-tn'?'sms:+16292607369':'sms:+17196273417');
    assert.equal(rules.pageContextRules.find(r=>r.pattern.test('/resources/hot-upstairs-rooms-'+slug+'/'))?.market,key);
  }
  assert.equal(rules.marketContactNumbers.ut.phoneDisplay,'385-336-4442');
  assert.equal(rules.marketContactNumbers.mo_stl.phoneDisplay,'314-931-2620');
  assert.equal(rules.marketContactNumbers.mo_kc.phoneDisplay,'816-434-0308');
});

test('twenty local service and guide pages have complete local links, matching metadata and FAQs, and no unconfirmed promises',()=>{
  let count=0;
  for(const slug of ['nashville-tn','denver-co']){
    const files=readdirSync(path.join(root,slug),{withFileTypes:true}).filter(f=>f.isDirectory()&&!['service-areas','lp'].includes(f.name)).map(f=>`${slug}/${f.name}/index.html`);
    files.push(...readdirSync(path.join(root,'resources')).filter(name=>name.endsWith('-'+slug)).map(name=>`resources/${name}/index.html`));
    assert.equal(files.length,10);
    for(const file of files){
      count++;
      const html=readFileSync(path.join(root,file),'utf8');
      assert.equal((html.match(/<h1(?:\s|>)/g)||[]).length,1,file);
      assert.ok(html.includes(`rel="canonical" href="https://goodattic.energy/${file.replace(/index\.html$/,'')}"`),file);
      assert.doesNotMatch(html,/<h[1-3][^>]*>[^<]*(?:Search intent|City page strategy|high-performing search|keyword data)/i,file);
      assert.doesNotMatch(html,/(?:\$[0-9]|lifetime warranty|same.day appointment|#local-business)/i,file);
      for(const m of html.matchAll(/(?:href|src)="([^"]+)"/g)){
        if(/^(?:https?:|tel:|sms:|mailto:|#)/.test(m[1]))continue;
        const href=m[1].split(/[?#]/)[0];
        const target=href.startsWith('/')?path.resolve(root,'.'+href):path.resolve(path.dirname(path.join(root,file)),href);
        assert.ok(target===path.resolve(root)||target.startsWith(root),file+': '+href);
        assert.ok(existsSync(target),file+': broken '+href);
      }
      const faq=[...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map(m=>JSON.parse(m[1])).find(s=>s['@type']==='FAQPage');
      assert.ok(faq?.mainEntity.length>=2,file);
      for(const q of faq.mainEntity){assert.ok(html.includes(q.name),file);assert.ok(html.includes(q.acceptedAnswer.text),file);}
    }
  }
  assert.equal(count,20);
});
