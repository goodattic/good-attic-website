import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {parse} from 'parse5';
import {adapter} from 'parse5-htmlparser2-tree-adapter';
import {selectAll} from 'css-select';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function replace(html,selector,render){
  const nodes=selectAll(selector,parse(html,{treeAdapter:adapter,sourceCodeLocationInfo:true}));
  for(const node of nodes.reverse()){
    const loc=node.sourceCodeLocation;
    html=html.slice(0,loc.startOffset)+render(html.slice(loc.startOffset,loc.endOffset),node)+html.slice(loc.endOffset);
  }
  return html;
}

// Reuse the shipped KC ad layouts and assets without regenerating any live page.
export async function generateNewMarketAdPages(){
  const markets=JSON.parse(await fs.readFile(path.join(root,'content/new-markets/markets.json'),'utf8'));
  const files=[];
  for(const market of markets)for(const service of ['attic-insulation','insulation-removal']){
    const removal=service==='insulation-removal';
    const title=`${removal?'Insulation Removal & Replacement':'Attic Insulation'} in ${market.city} | Good Attic`;
    const description=`Request a free attic inspection in ${market.city}. Discuss ${removal?'old insulation, cleanup, and replacement':'insulation coverage and air sealing'} with Good Attic.`;
    let html=await fs.readFile(path.join(root,`kansas-city-mo/lp/${service}/index.html`),'utf8');
    html=html.replace('data-lp-market="mo_kc"',`data-lp-market="${market.key}"`).replace('data-lp-phone="816-434-0308"',`data-lp-phone="${market.phoneSchema}"`);
    html=replace(html,'title',()=>`<title>${esc(title)}</title>`);
    html=replace(html,'meta[name="description"]',()=>`<meta name="description" content="${esc(description)}">`);
    html=replace(html,'script:not([src])',(block)=>{
      if(block.includes('window.goodAtticLpTownResolution'))return `<script>window.goodAtticLpTownResolution = {id:new URLSearchParams(location.search).get('utm_location') || '',type:'fallback',town:${JSON.stringify(market.city)}};</script>`;
      if(block.includes("gtag('js'"))return `<script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', 'AW-10789892066');
    gtag('config', 'G-P7T219JFV6');
    // Local call-conversion destinations await reviewed Google Ads configuration.
    window.goodAtticPhoneConversionNumbersConfigured = true;
    window.goodAtticGoogleTagConfigured = true;
    window.goodAtticGa4Configured = true;
  </script>`;
      return block;
    });
    html=replace(html,'h1',()=>`<h1 data-lp-fit-headline>${removal?`Old insulation in <span data-lp-town>${esc(market.city)}</span>? Get a clear removal plan.`:`Attic insulation for a more comfortable <span data-lp-town>${esc(market.city)}</span> home`}</h1>`);
    html=replace(html,'.lp-first-proof',()=>'<p class="lp-first-proof"><span>Free photo-documented attic inspection</span></p>');
    html=replace(html,'.lp-hero-support',()=>`<p class="lp-hero-support">${removal?'Review the condition. Plan the preparation. Compare the scope.':'Understand the insulation and air leaks above your ceiling.'}</p>`);
    html=replace(html,'.lp-hero-subhead',()=>`<p class="lp-hero-subhead">${removal?'Discuss removal, cleanup, air sealing, and replacement based on what the inspection finds.':'A free attic inspection, clear findings, and a written quote for the work your home needs.'}</p>`);
    html=replace(html,'form',(block)=>block.replaceAll('Kansas City',market.city));
    html=replace(html,'.lp-form-reassurance',()=>'<p class="lp-form-reassurance">Free · No obligation · Appointment availability confirmed by our team. <a href="/privacy-policy/">Privacy Policy</a></p><p class="lp-form-reassurance">By submitting, you agree that Good Attic may call or text you about your request, including by automated technology. Consent is not a condition of purchase. Message and data rates may apply. Reply STOP to opt out or HELP for help. <a href="/terms-of-service/" style="display:inline">Terms of Service</a>.</p>');
    html=replace(html,'.lp-collage figcaption',()=>'<figcaption>Good Attic project photos from our established markets</figcaption>');
    html=html.replaceAll('+18164340308',market.phoneE164).replaceAll('816-434-0308',market.phoneDisplay);
    if(removal)html=html.replace('<h3>Seal pest entry points</h3><p>Find and close the openings pests use to reach the attic.</p>','<h3>Plan pest-related work</h3><p>Coordinate entry-point or specialist work when the inspection identifies a need.</p>');
    const file=`${market.slug}/lp/${service}/index.html`;
    await fs.mkdir(path.dirname(path.join(root,file)),{recursive:true});
    await fs.writeFile(path.join(root,file),html.replace(/[ \t]+$/gm,''));files.push(file);
  }
  return files;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(`Generated ${(await generateNewMarketAdPages()).length} new-market ad landing pages.`);
