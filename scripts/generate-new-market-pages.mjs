import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'parse5';
import { adapter } from 'parse5-htmlparser2-tree-adapter';
import { selectAll } from 'css-select';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const newMarkets=JSON.parse(await fs.readFile(path.join(root,'content/new-markets/markets.json'),'utf8'));
export const newMarketSuburbs=JSON.parse(await fs.readFile(path.join(root,'content/new-markets/suburbs.json'),'utf8'));
export const newMarketServices=[
  {slug:'attic-insulation',name:'Attic Insulation',image:'attic-insulation',intro:'Build a more even insulation layer after checking the condition of the material already in place.',check:['Existing insulation depth and gaps','Air leakage beneath the insulation','Baffles, access, and installation readiness'],steps:[['Inspect what is there','Check insulation condition, coverage, access, and signs of damage before choosing a top-off or replacement.'],['Prepare the attic','Address the air leaks, cleanup, and ventilation details included in the agreed scope.'],['Install and document','Install the specified insulation and document coverage, preparation, and the finished work.']],faq:[['Can you add insulation over the existing material?','Sometimes. Clean, dry material may be suitable to keep. Damaged or contaminated insulation may need removal before new material is installed.'],['Does more insulation fix every uncomfortable room?','No. Ceiling air leaks, ventilation problems, and other parts of the home can also affect comfort. An assessment helps identify the work that fits.']]},
  {slug:'insulation-removal',name:'Insulation Removal',image:'attic-insulation-removal',intro:'Remove damaged or compromised attic insulation and prepare the space for cleanup, sealing, and replacement.',check:['Insulation condition and contamination','Access, containment, and collection needs','Work needed before replacement insulation'],steps:[['Assess the material','Review damaged, damp, or contaminated insulation and discuss why removal may be appropriate.'],['Plan controlled removal','Protect the home and plan containment and collection around the attic access and material.'],['Prepare for the next step','Review cleanup, air sealing, baffles, and new insulation as parts of one coordinated scope.']],faq:[['When is removal worth considering?','Removal may be appropriate when insulation is contaminated, damaged, damp, or unsuitable as a base for the next installation.'],['Can removal and new insulation be one project?','Yes. The quote can coordinate removal, preparation, and replacement so the sequence is clear before work begins.']]},
  {slug:'attic-air-sealing',name:'Attic Air Sealing',image:'attic-air-sealing',intro:'Identify and address openings between the living space and attic before relying on insulation alone.',check:['Accessible ceiling-plane penetrations','Attic access and visible bypasses','Insulation and ventilation details around the work'],steps:[['Find the leakage paths','Review visible gaps around accessible penetrations and the attic boundary.'],['Plan the sealing work','Select appropriate methods for the locations included in the scope while respecting fixture and equipment clearances.'],['Coordinate with insulation','Complete preparation in the right order and document the work before the attic is finished.']],faq:[['Does air sealing matter if insulation is already present?','Yes. Insulation slows heat transfer, while air sealing addresses leakage through openings. An attic may need attention to both.'],['What openings do you check?','Typical assessment targets include accessible wiring and plumbing penetrations, top-plate gaps, attic access, and other visible bypasses.']]},
  {slug:'attic-pest-remediation',name:'Attic Pest Remediation',image:'animals-in-the-attic',intro:'Assess pest-damaged insulation, nesting debris, and cleanup needs as part of an attic restoration plan.',check:['Visible damage and contaminated material','Entry-point and pest-control coordination','Cleanup and replacement insulation needs'],steps:[['Assess the affected attic','Review visible damage and discuss the condition of insulation and the work needed.'],['Coordinate the sequence','Discuss pest-control or exclusion needs before planning the restoration work.'],['Restore the attic','Complete the removal, cleanup, preparation, and new insulation included in the written scope.']],faq:[['Does pest control replace attic cleanup?','Pest control and attic restoration address different parts of the problem. An assessment helps determine what insulation and cleanup work may remain.'],['Is every pest issue a full insulation replacement?','The recommendation depends on the extent and condition of the affected material. The inspection should establish a clear scope rather than assume the same solution for every attic.']]},
  {slug:'attic-fans',name:'Attic Fans',image:'attic-fans',intro:'Review attic heat and ventilation as part of the whole attic system before choosing a fan.',check:['Existing intake and exhaust paths','Attic air leakage and insulation condition','Whether a fan fits the overall ventilation plan'],steps:[['Understand the heat problem','Check the attic conditions and discuss the rooms or times of day that feel uncomfortable.'],['Review the whole system','Consider existing ventilation, insulation, and air sealing before choosing equipment.'],['Agree on the right scope','Discuss whether fan support or other attic improvements better fit the findings.']],faq:[['Is an attic fan right for every home?','No. A fan should be considered alongside the existing ventilation and attic boundary. Insulation or air sealing may be the more useful first step.'],['Can a fan replace insulation?','No. Ventilation, insulation, and air sealing do different jobs. The recommendation should explain how the proposed work fits the attic as a whole.']]},
];
const guides=[
  {slug:'attic-insulation-cost',title:'Attic Insulation Cost',intro:'Understand what changes an attic quote before comparing prices.',points:[['Attic size and access','The area to be treated, access opening, working space, and existing conditions affect the work required.'],['Preparation and removal','A top-off and a project involving removal, cleanup, air sealing, and replacement are different scopes.'],['Materials and finish','Compare the specified insulation, preparation, documentation, and written terms alongside the total.']],faq:[['Can I get an exact price from square footage alone?','Square footage is a starting point. Existing material, access, preparation, and the agreed installation scope also affect the quote.'],['What should I compare between quotes?','Compare what is included: removal if needed, cleanup, air sealing, ventilation details, material specifications, and written project terms.']]},
  {slug:'hot-upstairs-rooms',title:'Hot Upstairs Rooms',intro:'Look beyond the thermostat when upstairs rooms feel different from the rest of the house.',points:[['Insulation coverage','Thin or uneven insulation can leave parts of the ceiling boundary less protected.'],['Ceiling air leakage','Openings between the living space and attic can undermine an insulation-only approach.'],['Ventilation and other causes','The attic assessment should consider ventilation and recognize when the problem also involves other home systems.']],faq:[['Will adding insulation always solve a hot upstairs?','No. Insulation is one possible part of the solution. Air leaks, ventilation, and other home systems can also affect room comfort.'],['What should I tell the team?','Describe the rooms affected, when the problem happens, and any attic work, leaks, or pest issues you know about.']]},
  {slug:'attic-cleanup-restoration',title:'Attic Cleanup and Restoration',intro:'See how removal, cleanup, preparation, and new insulation can fit into one plan.',points:[['Understand the existing condition','Identify damaged material, visible contamination, moisture concerns, and access needs.'],['Plan the sequence','Discuss the source of the problem before covering affected areas with new material.'],['Document the scope','A clear quote should explain what will be removed, prepared, sealed, and installed.']],faq:[['How is restoration different from adding insulation?','Restoration can involve removing affected material and preparing the attic before installing new insulation. A top-off adds material to an existing layer that is suitable to keep.'],['Can I review the attic findings without going into the attic?','Ask for photos and an explanation of the findings so you can understand the recommended work.']]},
  {slug:'attic-pest-contamination',title:'Pest-Damaged Attic Insulation',intro:'Separate the pest problem from the attic repair and cleanup work that may follow.',points:[['Document the affected areas','Discuss visible damage, nesting debris, and the condition of insulation.'],['Address the source','Coordinate pest-control or exclusion needs before the restoration sequence is finalized.'],['Choose the restoration scope','Determine the removal, cleanup, preparation, and replacement work based on the inspection.']],faq:[['Is removing the animals the last step?','There may still be damaged insulation or debris to address. An attic assessment helps determine the remaining restoration work.'],['How do I start?','Share what you have noticed and ask for an assessment. Avoid disturbing unfamiliar attic debris while waiting for professional guidance.']]},
  {slug:'attic-air-sealing',title:'Attic Air Sealing',intro:'Understand why the openings below the insulation deserve attention.',points:[['Locate accessible bypasses','Review visible gaps around the attic boundary, access opening, and accessible penetrations.'],['Respect the attic system','Sealing details should account for fixtures, equipment clearances, and the ventilation paths that need to remain open.'],['Work in the right order','Coordinate air sealing and preparation with removal or new insulation where appropriate.']],faq:[['Is air sealing the same as insulation?','No. They address different parts of the attic boundary and may be included in the same project.'],['Can the team decide whether my attic needs both?','An assessment can help identify whether sealing, insulation, or a broader scope fits the visible conditions and your concerns.']]},
];
const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const dom=html=>parse(html,{treeAdapter:adapter,sourceCodeLocationInfo:true});
const nodeText=node=>node.type==='text'?node.data:(node.children||[]).map(nodeText).join('');
function selectFragments(html,selector){return selectAll(selector,dom(html)).map(node=>({node,html:html.slice(node.sourceCodeLocation.startOffset,node.sourceCodeLocation.endOffset)}));}
function replaceElements(html,selector,render){const nodes=selectFragments(html,selector);for(const {node,html:fragment} of nodes.reverse()){const loc=node.sourceCodeLocation;html=html.slice(0,loc.startOffset)+render(fragment,node)+html.slice(loc.endOffset);}return html;}
function section(kicker,title,body){return `<section class="section"><div class="section-heading reveal"><p class="eyebrow">${esc(kicker)}</p><h2>${esc(title)}</h2></div>${body}</section>`;}
function panels(items){return `<div class="audience-panels">${items.map(([title,body])=>`<article class="audience-panel reveal"><h3>${esc(title)}</h3><p>${esc(body)}</p></article>`).join('')}</div>`;}
function faqBlock(faq){return `<div class="faq-list">${faq.map(([q,a])=>`<details class="faq-item reveal"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>`;}
function faqSchema(faq){return {'@context':'https://schema.org','@type':'FAQPage',mainEntity:faq.map(([q,a])=>({'@type':'Question',name:q,acceptedAnswer:{'@type':'Answer',text:a}}))};}
function setFaq(html,faq){return html.replace(/<script type="application\/ld\+json">(.*?)<\/script>/g,(block,json)=>JSON.parse(json)['@type']==='FAQPage'?`<script type="application/ld+json">${JSON.stringify(faqSchema(faq))}</script>`:block);}
function rebaseHeader(header,route){return header.replace(/href="([^"]+)"/g,(all,href)=>{if(/^(?:https?:|tel:|sms:|#)/.test(href))return all;const absolute=new URL(href,'https://goodattic.energy/kansas-city-mo/').pathname;const relative=path.posix.relative(path.posix.dirname(route+'index.html'),absolute)||'.';return `href="${relative}${absolute.endsWith('/')?'/':''}"`;});}
function localize(html,market,route,header){
  const saved=[];
  html=html.replace(/<header[\s\S]*?<\/header>|<script(?! type="application\/ld\+json")[\s\S]*?<\/script>|<script type="application\/ld\+json">[^<]*"@graph"[^<]*<\/script>/g,block=>{saved.push(block);return `<!--NEW_MARKET_SHARED_${saved.length-1}-->`;});
  html=html.replaceAll('Kansas City, MO',`${market.city}, ${market.state}`).replaceAll('Kansas City',market.city).replaceAll('kansas-city-mo',market.slug).replaceAll('+18164340308',market.phoneE164).replaceAll('816-434-0308',market.phoneSchema);
  html=html.replace(/<!--NEW_MARKET_SHARED_(\d+)-->/g,(_,i)=>saved[Number(i)].startsWith('<header')?rebaseHeader(header,route):saved[Number(i)]);
  html=replaceElements(html,'header',h=>h.replaceAll('+18164340308',market.phoneE164).replaceAll('816-434-0308',market.phoneDisplay));
  return html;
}
function hero(market,title,intro,kicker='Attic services',prefix='../'){
  return `<section class="section page-hero"><nav class="breadcrumbs reveal" style="color:var(--ink)" aria-label="Breadcrumbs"><a href="${prefix}">Home</a><span class="breadcrumbs__sep">/</span><a href="${prefix}${market.slug}/">${esc(market.city)}</a><span class="breadcrumbs__sep">/</span><span aria-current="page">${esc(kicker)}</span></nav><div class="page-hero__layout"><div class="page-hero__copy"><p class="eyebrow">${esc(market.city)}, ${market.state}</p><h1>${esc(title)}</h1><p class="page-intro">${esc(intro)}</p><div class="hero-actions"><button class="button primary" type="button" data-open-modal>Get a free attic quote</button><a class="button secondary" href="tel:${market.phoneE164}">Call ${market.phoneDisplay}</a></div></div><aside class="inspection-panel page-hero__card"><p class="panel-kicker">Start with an assessment</p><h2>A clear view of what your attic needs.</h2><img src="${prefix}assets/good-attic-insulation-sales-appointment.webp" alt="Good Attic project manager discussing an attic assessment with a homeowner" style="width:100%;border-radius:16px" decoding="async"><p>Understand the condition, discuss the options, and review the scope before work begins.</p></aside></div></section>`;
}
function contact(market){return `<section class="cta-strip reveal"><div><p class="eyebrow">Good Attic in ${esc(market.city)}</p><h2>Talk through the right next step for your attic.</h2><p class="section-subcopy section-subcopy--light">Share your property address and concerns so our team can discuss coverage and an assessment.</p></div><div class="cta-strip__actions"><button class="button primary" type="button" data-open-modal>Get a free quote</button><a class="button secondary" href="sms:${market.phoneE164}">Text our team</a></div></section>`;}
function serviceCards(market,prefix=''){return `<div class="feature-grid">${newMarketServices.map(s=>`<a class="feature-card page-card-link reveal" href="${prefix}${s.slug}/"><h3>${esc(s.name)}</h3><p>${esc(s.intro)}</p><span class="page-card-link__cta">Explore ${esc(s.name.toLowerCase())}</span></a>`).join('')}</div>`;}
function guideCards(market,prefix='../'){return `<div class="feature-grid">${guides.map(g=>`<a class="feature-card page-card-link reveal" href="${prefix}resources/${g.slug}-${market.slug}/"><h3>${esc(g.title)} in ${esc(market.city)}</h3><p>${esc(g.intro)}</p><span class="page-card-link__cta">Read the guide</span></a>`).join('')}</div>`;}
function coverage(market){return section('Service area',`Attic help in ${market.city} and nearby communities.`,`<p>${esc(market.coverageDescription)}</p><ul class="service-area-list">${market.serviceAreas.map(city=>{const suburb=newMarketSuburbs.find(s=>s.market===market.slug&&s.city===city);return `<li>${suburb?`<a href="/${market.slug}/service-areas/${suburb.slug}/">${esc(city)}</a>`:esc(city)}</li>`;}).join('')}</ul><p>Call or text <a href="tel:${market.phoneE164}">${market.phoneDisplay}</a> to discuss your property.</p>`);}

function suburbMetadata(html,market,suburb,url){
  const title=`Attic Insulation & Services in ${suburb.city}, ${market.state} | Good Attic`;
  html=html.replace(/<title>.*?<\/title>/,`<title>${esc(title)}</title>`)
    .replace(/(<link rel="canonical" href=")[^"]+/,`$1${url}`)
    .replace(/(<meta (?:property="og:title"|name="twitter:title") content=")[^"]+/g,`$1${esc(title)}`)
    .replace(/(<meta (?:name="description"|property="og:description"|name="twitter:description") content=")[^"]+/g,`$1${esc(suburb.intro)}`)
    .replace(/(<meta property="og:url" content=")[^"]+/,`$1${url}`)
    .replace(/(<meta property="og:image:alt" content=")[^"]+/,`$1Attic services in ${esc(suburb.city)}, ${market.state}`);
  return html.replace(/<script type="application\/ld\+json">(.*?)<\/script>/g,(block,json)=>{
    const schema=JSON.parse(json);
    if(schema['@type']==='Service')return `<script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@type':'Service','@id':url+'#service-area',name:`Attic Services in ${suburb.city}, ${market.state}`,serviceType:'Attic insulation and attic services',description:suburb.intro,provider:{'@id':'https://goodattic.energy/#organization'},areaServed:{'@type':'City',name:`${suburb.city}, ${market.state}`},availableChannel:{'@type':'ServiceChannel',servicePhone:{'@type':'ContactPoint',telephone:market.phoneSchema,contactType:'customer service',areaServed:`${suburb.city}, ${market.state}`}},url})}</script>`;
    if(schema['@type']==='BreadcrumbList')return `<script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:[['Home','https://goodattic.energy/'],['Locations','https://goodattic.energy/locations/'],[`${market.city}, ${market.state}`,`https://goodattic.energy/${market.slug}/`],[`${suburb.city}, ${market.state}`,url]].map(([name,item],i)=>({'@type':'ListItem',position:i+1,name,item}))})}</script>`;
    return block;
  });
}
const hubFaq=market=>[
  [`How do I get an attic quote in ${market.city}?`,`Use the quote form or call or text ${market.phoneDisplay}. Share your address and concerns so our team can discuss coverage and the next step.`],
  ['What affects the price of attic work?','Attic size, access, existing insulation, cleanup needs, and the agreed work all affect the quote. Ask for a written scope tailored to the home.'],
  ['Should I add insulation or remove the old material?','The condition of the existing material matters. Clean, dry insulation may be suitable to keep, while damaged or contaminated material may need removal.'],
  ['Do insulation and air sealing do the same job?','No. Insulation slows heat transfer, while air sealing addresses openings in the attic boundary. An assessment can help determine whether the home needs both.'],
  ['What should I share before an assessment?','Tell us which rooms feel uncomfortable, any known leaks or pest issues, and what attic work has been done before. Photos you already have can also help.'],
  [`Do you serve my address near ${market.city}?`,market.coverageDescription],
];
async function write(file,html){await fs.mkdir(path.dirname(path.join(root,file)),{recursive:true});await fs.writeFile(path.join(root,file),html.replace(/[ \t]+$/gm,''));}

export async function generateNewMarketPages(){
  const baseHub=await fs.readFile(path.join(root,'kansas-city-mo/index.html'),'utf8');
  const header=selectFragments(baseHub,'header')[0].html;
  const files=[];
  for(const market of newMarkets){
    let hub=localize(baseHub,market,`/${market.slug}/`,header);
    hub=replaceElements(hub,'.hero-text',()=>`<p class="hero-text">${esc(market.intro)}</p>`);
    hub=replaceElements(hub,'.hero-device .inspection-panel',()=>`<div class="inspection-panel"><p class="panel-kicker">${esc(market.city)} attic assessment</p><h2>Understand your attic before choosing the work.</h2><div class="inspection-list"><p><span></span> Insulation condition and coverage</p><p><span></span> Visible air leaks and bypasses</p><p><span></span> Ventilation and preparation needs</p><p><span></span> Cleanup and restoration options</p></div><button class="button primary" type="button" data-open-modal>Request an assessment</button></div>`);
    hub=replaceElements(hub,'main > section',(fragment,node)=>{
      const text=nodeText(node);
      if(selectAll('a[href*="service-areas/"]',node).length)return coverage(market);
      if(text.includes('Understand the Problem Before Choosing the Work'))return section('Helpful attic guides','Understand the problem before choosing the work.',guideCards(market));
      if(node.attribs.id==='faq')return `<section id="faq" class="section"><div class="section-heading reveal"><p class="eyebrow">FAQ</p><h2>Questions about attic work in ${esc(market.city)}.</h2></div>${faqBlock(hubFaq(market))}</section>`;
      if((node.attribs.class||'').includes('quote-section'))return section('Our approach','Know what is included before work begins.',panels([['A clear scope','Review the proposed preparation, materials, and installation work in writing.'],['Documented findings','Ask for photos and a clear explanation of the conditions behind the recommendation.'],['Useful next steps','Discuss the work that fits the attic rather than choosing a package from guesswork.']]));
      return fragment;
    });
    hub=hub.replaceAll(`Homeowners in ${market.city} call us when the attic starts affecting everyday life.`,`Signs your attic in ${market.city} may need attention.`)
      .replaceAll(`In ${market.city}, Good Attic documents when the existing insulation is dusty, uneven, contaminated, or simply no longer a strong base for the next step.`,`An assessment checks whether existing insulation is dusty, uneven, damaged, or suitable as a base for the next step.`)
      .replaceAll(`commonly documented in ${market.city}, ${market.state}`,'to review during an attic assessment').replaceAll(`documented in ${market.city}, ${market.state}`,'to review during an attic assessment');
    hub=hub.replace('<div class="proof-number">&lt;5min</div>','<div class="proof-number">01</div>').replace('<div class="proof-number">100%</div>','<div class="proof-number">02</div>').replace('<h3>Done Right Guarantee</h3>','<h3>Final review and follow-up</h3>');
    hub=setFaq(hub,hubFaq(market));
    const companyReviews=section('Good Attic customer experiences','Hear from homeowners in our established markets.',panels([['Katie Morris — Utah customer','“From start to finish they are awesome! They are professional and take such great care of their customers. So happy we went with them for our insulation project!!”'],['Bruce Petersen — St. Louis customer','“Easy to work with. Very knowledgeable.”']])+`<p><a href="../reviews/">Read more Good Attic reviews</a></p>`);
    hub=hub.replace('<section id="trust"',companyReviews+'\n<section id="trust"');
    await write(`${market.slug}/index.html`,hub);files.push(`${market.slug}/index.html`);
    for(const suburb of newMarketSuburbs.filter(s=>s.market===market.slug)){
      const route=`/${market.slug}/service-areas/${suburb.slug}/`;
      const url='https://goodattic.energy'+route;
      let html=localize(await fs.readFile(path.join(root,'kansas-city-mo/service-areas/leawood-ks/index.html'),'utf8'),market,route,header);
      html=suburbMetadata(html,market,suburb,url);
      const faq=[...suburb.faq,[`How do I request an attic quote in ${suburb.city}?`,`Use the quote form or call or text ${market.phoneDisplay}. Share your property address and attic concerns so the team can confirm coverage and appointment availability.`]];
      let intro=hero(market,`Attic Insulation & Services in ${suburb.city}`,suburb.intro,suburb.city,'../../../');
      intro=replaceElements(intro,'.breadcrumbs',()=>`<nav class="breadcrumbs reveal" style="color:var(--ink)" aria-label="Breadcrumbs"><a href="../../../">Home</a><span class="breadcrumbs__sep">/</span><a href="../../../locations/">Locations</a><span class="breadcrumbs__sep">/</span><a href="../../">${esc(market.city)}</a><span class="breadcrumbs__sep">/</span><span aria-current="page">${esc(suburb.city)}</span></nav>`);
      const main=intro+
        section('Your attic project',suburb.focusTitle,`<p>${esc(suburb.focus)}</p>`)+
        section('What to discuss',`An assessment shaped around your ${suburb.city} home.`,panels(suburb.checks))+
        section('Before the visit','Bring the details that make the assessment useful.',`<ul>${suburb.prepare.map(item=>`<li>${esc(item)}</li>`).join('')}</ul>${suburb.localResource?`<p>For proposed exterior changes, review <a href="${esc(suburb.localResource.url)}">${esc(suburb.localResource.label)}</a> and confirm the requirements that apply to your property.</p>`:''}`)+
        section('Attic services',`Explore the work that fits your findings.`,serviceCards(market,'../../'))+
        section('A clear process','Understand the findings before approving the work.',panels([['Inspect and document','Share the comfort concerns, review accessible attic conditions, and ask for photos of the findings.'],['Agree on the scope','Discuss preparation, materials, access limits, and the proposed sequence in a written quote.'],['Review the completed work','Use completion photos and a final review to understand the work included in your project.']]))+
        section('Planning resources',`Attic guides for ${market.city}-area homeowners.`,guideCards(market,'../../../'))+
        section('FAQ',`Questions about attic work in ${suburb.city}.`,faqBlock(faq))+coverage(market)+contact(market);
      html=html.replace(/<main class="page-main">[\s\S]*?<\/main>/,()=>`<main class="page-main">${main}</main>`);
      html=setFaq(html,faq);
      const file=route.slice(1)+'index.html';await write(file,html);files.push(file);
    }
    for(const service of newMarketServices){
      let html=localize(await fs.readFile(path.join(root,`kansas-city-mo/${service.slug}/index.html`),'utf8'),market,`/${market.slug}/${service.slug}/`,header);
      const faq=[...service.faq,[`How do I start a ${service.name.toLowerCase()} project in ${market.city}?`,`Share your property address and attic concerns using the quote form, or call or text ${market.phoneDisplay} to discuss the next step.`]];
      const main=hero(market,`${service.name} in ${market.city}`,service.intro,service.name,'../../')+
        section('What we check',`Start with the attic you have.`,panels(service.check.map((c,i)=>[c,service.steps[i][1]])))+
        section('A coordinated plan',`How ${service.name.toLowerCase()} fits into the project.`,panels(service.steps))+
        section('Your home',`Talk through the comfort concerns in your ${market.city} home.`,`<p>${esc(market.comfort)}</p><p>The recommendation should follow the condition of the attic, the work needed to prepare it, and the scope you agree to.</p>`)+
        section('Related attic services','Keep the whole attic in view.',serviceCards(market,'../'))+
        section('Planning your project','Helpful attic guides for your next decision.',guideCards(market,'../../'))+
        section('FAQ',`Questions about ${service.name.toLowerCase()}.`,faqBlock(faq))+coverage(market)+contact(market);
      html=html.replace(/<main class="page-main">[\s\S]*?<\/main>/,()=>`<main class="page-main">${main}</main>`);
      html=setFaq(html,faq);
      await write(`${market.slug}/${service.slug}/index.html`,html);files.push(`${market.slug}/${service.slug}/index.html`);
    }
    for(const guide of guides){
      let html=localize(await fs.readFile(path.join(root,'kansas-city-mo/attic-insulation/index.html'),'utf8'),market,`/resources/${guide.slug}-${market.slug}/`,header);
      const url=`https://goodattic.energy/resources/${guide.slug}-${market.slug}/`;
      html=html.replace(/<title>.*?<\/title>/,`<title>${esc(guide.title)} in ${esc(market.city)} | Good Attic</title>`)
        .replace(/(<link rel="canonical" href=")[^"]+/,`$1${url}`)
        .replace(/(<meta (?:property="og:title"|name="twitter:title") content=")[^"]+/g,`$1${esc(guide.title)} in ${esc(market.city)} | Good Attic`)
        .replace(/(<meta (?:name="description"|property="og:description"|name="twitter:description") content=")[^"]+/g,`$1${esc(guide.intro)}`)
        .replace(/(<meta property="og:url" content=")[^"]+/,`$1${url}`);
      html=html.replace(/<script type="application\/ld\+json">(.*?)<\/script>/g,(block,json)=>{
        const schema=JSON.parse(json);
        if(schema['@type']==='Service')return `<script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@type':'Article',headline:`${guide.title} in ${market.city}`,description:guide.intro,url,mainEntityOfPage:url,publisher:{'@id':'https://goodattic.energy/#organization'}})}</script>`;
        if(schema['@type']==='BreadcrumbList')return `<script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:'Home',item:'https://goodattic.energy/'},{'@type':'ListItem',position:2,name:'Resources',item:'https://goodattic.energy/resources/'},{'@type':'ListItem',position:3,name:`${guide.title} in ${market.city}`,item:url}]})}</script>`;
        return block;
      });
      const main=hero(market,`${guide.title} in ${market.city}`,guide.intro,'Attic guide','../../')+
        section('What to consider','Build the plan around the condition of the attic.',panels(guide.points))+
        section('Your home',`Start with the concern in your ${market.city} home.`,`<p>${esc(market.comfort)}</p><p>Share the symptoms and any known attic history with the team before choosing the work.</p>`)+
        section('Compare the scope','Questions to ask before approving attic work.',panels([['What did the inspection find?','Ask which conditions are visible and how they affect the proposed work.'],['What preparation is included?','Review removal, cleanup, sealing, ventilation details, and access needs where relevant.'],['What will the finished work include?','Confirm the installation specifications, documentation, price, and written project terms.']]))+
        section('Related services',`Explore attic services in ${market.city}.`,serviceCards(market,`../../${market.slug}/`))+
        section('FAQ','Questions homeowners ask.',faqBlock(guide.faq))+contact(market);
      html=html.replace(/<main class="page-main">[\s\S]*?<\/main>/,()=>`<main class="page-main">${main}</main>`);html=setFaq(html,guide.faq);
      const file=`resources/${guide.slug}-${market.slug}/index.html`;await write(file,html);files.push(file);
    }
  }
  let sitemap=await fs.readFile(path.join(root,'sitemap.xml'),'utf8');
  for(const file of files){const url='https://goodattic.energy/'+file.replace(/index\.html$/,'');if(!sitemap.includes(`<loc>${url}</loc>`))sitemap=sitemap.replace('</urlset>',`  <url>\n    <loc>${url}</loc>\n  </url>\n</urlset>`);}
  await fs.writeFile(path.join(root,'sitemap.xml'),sitemap);
  return files;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(`Generated ${(await generateNewMarketPages()).length} new-market pages.`);
