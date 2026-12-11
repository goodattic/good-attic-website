// Only the two new markets use Sheets. Existing Jobber delivery stays separate.
export const NEW_SHEET_MARKETS = Object.freeze({
  tn_nashville: { label: 'Nashville', slug: 'nashville-tn', state: 'TN' },
  co_denver: { label: 'Denver', slug: 'denver-co', state: 'CO' },
});

export function newSheetMarket(payload = {}, { includeState = true } = {}) {
  const explicit = String(payload.page_market || '').toLowerCase();
  if (Object.hasOwn(NEW_SHEET_MARKETS, explicit)) return explicit;
  for (const value of [payload.page_path, payload.source_url, payload.page_url]) {
    try {
      const pathname = new URL(String(value || ''), 'https://goodattic.energy').pathname;
      for (const [key, market] of Object.entries(NEW_SHEET_MARKETS)) {
        if (pathname === `/${market.slug}` || pathname.startsWith(`/${market.slug}/`)
            || new RegExp(`^/resources/[^/]+-${market.slug}/?$`).test(pathname)) return key;
      }
    } catch { /* An invalid source URL is not routing evidence. */ }
  }
  if (includeState) {
    const state = String(payload.state || '').trim().toUpperCase();
    return Object.keys(NEW_SHEET_MARKETS).find(key => NEW_SHEET_MARKETS[key].state === state) || '';
  }
  return '';
}

const text = (value, max = 500) => typeof value === 'string' ? value.trim().slice(0, max) : '';

export function sheetLeadRecord(lead, payload) {
  const fields = {
    form_variant: lead.short_ad_form ? 'short_ad_landing' : 'standard',
    received_at: lead.submitted_at, market: NEW_SHEET_MARKETS[lead.market_key]?.label,
    market_key: lead.market_key, first_name: lead.first_name, last_name: lead.last_name,
    phone: lead.phone, email: lead.email, address: lead.address, city: lead.city,
    state: lead.state, zip: lead.zip, project_types: lead.service,
    preferred_day: text(payload.preferred_day, 30), preferred_time: text(payload.preferred_time, 80),
    notes: lead.message, source_page: lead.source_url || lead.page_path,
    how_heard: lead.self_reported_source, utm_source: text(payload.utm_source),
    utm_medium: text(payload.utm_medium), utm_campaign: text(payload.utm_campaign),
    click_id: text(payload.gclid || payload.gbraid || payload.wbraid), submission_id: lead.submission_id,
  };
  return fields;
}

export async function submitNewMarketSheetLead(env, lead, payload, { fetcher = fetch } = {}) {
  if (!NEW_SHEET_MARKETS[lead.market_key]) throw new Error('unsupported_sheet_market');
  let endpoint;
  try { endpoint = new URL(env.NEW_MARKET_SHEETS_WEBHOOK_URL); } catch { /* checked below */ }
  if (endpoint?.protocol !== 'https:' || endpoint.hostname !== 'script.google.com'
      || !/^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(endpoint.pathname)
      || endpoint.search || endpoint.hash || !env.NEW_MARKET_SHEETS_WEBHOOK_SECRET) {
    throw new Error('sheet_intake_not_configured');
  }
  const response = await fetcher(endpoint.href, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ secret: env.NEW_MARKET_SHEETS_WEBHOOK_SECRET, lead: sheetLeadRecord(lead, payload) }),
    signal: AbortSignal.timeout(15_000),
    redirect: 'follow',
  });
  if (!response.ok) throw new Error('sheet_intake_unavailable');
  let receipt;
  try { receipt = await response.json(); } catch { throw new Error('sheet_intake_invalid_receipt'); }
  if (receipt?.ok !== true || receipt?.submission_id !== lead.submission_id
      || receipt?.market_key !== lead.market_key) throw new Error('sheet_intake_unconfirmed');
  return { duplicate: receipt.duplicate === true };
}
