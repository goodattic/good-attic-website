// Reversible additions keep the historical editorial tests useful and ensure
// future SEO generations retain the new navigation and market directory.
const markets = [
  {slug:'nashville-tn',city:'Nashville',state:'TN',phoneDisplay:'629-260-7369',phoneSchema:'629-260-7369'},
  {slug:'denver-co',city:'Denver',state:'CO',phoneDisplay:'719-627-3417',phoneSchema:'719-627-3417'},
];
function directoryCards(prefix='../',service='',legacy=false) {
  return markets.map(({slug,city,phoneDisplay})=>`            <a class="feature-card page-card-link reveal" href="${prefix}${slug}/${service?service+'/':''}">

              <h3>${city}</h3>
              <p>Explore attic services in ${city} and contact Good Attic at ${legacy===true?'855-51-ATTIC':legacy==='nashville-only'&&slug==='denver-co'?'855-51-ATTIC':phoneDisplay} to discuss your home.</p>
              <span class="page-card-link__cta">Learn more</span>
            </a>`).join('\n')+'\n';
}
const directoryReplacements = [
  ['Salt Lake City, St. Louis &amp; Kansas City','Salt Lake City, St. Louis, Kansas City, Nashville &amp; Denver'],
  ['Salt Lake City, St. Louis, and Kansas City','Salt Lake City, St. Louis, Kansas City, Nashville, and Denver'],
  ['three primary markets','five primary markets'],
  ['Three real markets','Five markets'],
  ['Each market page leads to local service pages and nearby city pages built for that area.','Choose a market to explore attic services and find the right contact path for your home.'],
  ['Choose the market closest to the home to see the matching service pages and nearby city coverage.','Choose the market closest to your home to explore attic services and confirm coverage.'],
];

export function applyNewMarketDiscovery(html, file, {reverse=false}={}) {
  if (file === 'sitemap.xml') {
    if(reverse) return html.replace(/  <url>\n    <loc>https:\/\/goodattic\.energy\/(?:\/?(?:nashville-tn|denver-co)\/(?:attic-insulation\/|insulation-removal\/|attic-air-sealing\/|attic-pest-remediation\/|attic-fans\/|service-areas\/(?:brentwood-tn|franklin-tn|nolensville-tn|belle-meade-tn|forest-hills-tn|oak-hill-tn|centennial-co|highlands-ranch-co|greenwood-village-co|castle-pines-co|cherry-hills-village-co)\/)?|resources\/(?:attic-insulation-cost|hot-upstairs-rooms|attic-cleanup-restoration|attic-pest-contamination|attic-air-sealing)-(?:nashville-tn|denver-co)\/)\s*<\/loc>\n  <\/url>\n/g,'');
    for (const {slug} of markets) {
      const block=`  <url>\n    <loc>https://goodattic.energy/${slug}/</loc>\n  </url>\n`;
      html=reverse?html.replace(block,''):html.includes(`https://goodattic.energy/${slug}/`)?html:html.replace('</urlset>',block+'</urlset>');
    }
    return html;
  }
  if (!file.endsWith('.html')) return html;
  const contextualFiles=new Set(['about/index.html','contact/index.html','services/index.html',...['attic-insulation','insulation-removal','attic-air-sealing','attic-pest-remediation','attic-fans'].map(slug=>`services/${slug}/index.html`)]);
  if(contextualFiles.has(file)){
    const prefix='../'.repeat(file.split('/').length-1);
    const service=file.startsWith('services/')&&file!=='services/index.html'?file.split('/')[1]:'';
    const additions=directoryCards(prefix,service);
    if(reverse)html=html.split(additions).join('').split(directoryCards(prefix,service,true)).join('').split(directoryCards(prefix,service,'nashville-only')).join('');
    else html=html.split(directoryCards(prefix,service,true)).join(additions).split(directoryCards(prefix,service,'nashville-only')).join(additions);
    if(!reverse)html=html.replace(/<div class="feature-grid">[\s\S]*?\n    <\/div>/g,grid=>{
      if(['salt-lake-city-ut/','st-louis-mo/','kansas-city-mo/'].every(slug=>grid.includes(slug))&&!grid.includes('nashville-tn/'))return grid.replace('    </div>',additions+'    </div>');
      return grid;
    });
  }
  if (reverse) {
    for(const {slug,city} of markets) {
      const escaped=slug.replaceAll('-','\\-');
      html=html.replace(new RegExp('\\n            <a href="(?:\\.\\./|/)*'+escaped+'/">'+city+'</a>','g'),'');
    }
  } else {
    const prefix=file==='404.html'?'/':'../'.repeat(file.split('/').length-1);
    html=html.replace(/<div class="nav-dropdown__menu">[\s\S]*?(?=\s*<\/div>)/g,menu=>{
      for(const {slug,city} of markets)if(!menu.includes(`>${city}</a>`))menu+=`\n            <a href="${prefix}${slug}/">${city}</a>`;
      return menu;
    });
  }
  html=html.replace(/<script type="application\/ld\+json">(.*?)<\/script>/g,(block,json)=>{
    const data=JSON.parse(json);let changed=false;
    for(const item of data['@graph']||[])if(item['@type']==='Organization')for(const {slug,city,state,phoneSchema} of markets){
      const label=`${city}, ${state}`;
      const area={'@type':'AdministrativeArea',name:label};
      const contact={'@type':'ContactPoint',contactType:'customer service',telephone:phoneSchema,areaServed:label,availableLanguage:'English',url:`https://goodattic.energy/${slug}/`};
      for(const [key,value,match] of [['areaServed',area,a=>a.name===label],['contactPoint',contact,a=>a.areaServed===label]]){
        const existing=(item[key]||[]).find(match);
        if(reverse&&existing){
          if(JSON.stringify(existing)!==JSON.stringify(value)&&!(key==='contactPoint'&&JSON.stringify(existing)===JSON.stringify({...value,telephone:'855-512-8842'})))throw new Error(`Conflicting new market ${key}: ${file}`);
          item[key]=item[key].filter(a=>!match(a));changed=true;
        }else if(!reverse&&existing&&key==='contactPoint'&&existing.telephone==='855-512-8842'&&phoneSchema!=='855-512-8842'){existing.telephone=phoneSchema;changed=true;}else if(!reverse&&!existing){item[key].push(value);changed=true;}
      }
    }
    return changed?'<script type="application/ld+json">'+JSON.stringify(data)+'</script>':block;
  });
  if(file==='locations/index.html'){
    for(const [before,after] of directoryReplacements)html=html.split(reverse?after:before).join(reverse?before:after);
    if(reverse)html=html.split(directoryCards()).join('').split(directoryCards('../','',true)).join('').split(directoryCards('../','','nashville-only')).join('');
    else html=html.split(directoryCards('../','',true)).join(directoryCards()).split(directoryCards('../','','nashville-only')).join(directoryCards());
    if(!reverse){
      const sections=html.split('<section class="section">');
      for(let i=0;i<sections.length;i++)if((sections[i].includes('Choose the market hub closest')||sections[i].includes('Local contact paths')||sections[i].includes('Best next pages'))&&!sections[i].includes('<h3>Nashville</h3>')){
        const pos=sections[i].indexOf('    </div>',sections[i].indexOf('<div class="feature-grid">'));
        if(pos>=0)sections[i]=sections[i].slice(0,pos)+directoryCards()+sections[i].slice(pos);
      }
      html=sections.join('<section class="section">');
    }
  }
  return html;
}
