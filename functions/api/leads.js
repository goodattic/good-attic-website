import { getJobberOAuthRoute } from "./jobber/oauth/config.js";
import { NEW_SHEET_MARKETS, newSheetMarket, submitNewMarketSheetLead } from "../../server/new-market-sheet-intake.js";
import {
  completeFormTransaction,
  flagFormTransactionForReconciliation,
  markFormDeliveryUncertain,
  recordFormReconciliationAttempt,
  releaseUnstartedFormTransaction,
  reserveFormTransaction,
  validSubmissionId,
} from "../../server/website-form-transactions.js";
import {
  beginGoogleSourceWrite,
  completeGoogleSourceProof,
  googleSourceEvidence,
  prepareGoogleSourceProof,
  readGoogleSourceProof,
} from "../../server/website-google-source-proofs.js";
import {
  completeKcNonpaidSource,
  prepareKcNonpaidSource,
  readKcNonpaidSource,
} from "../../server/kc-website-nonpaid-source.js";

const JOBBER_API_URL = "https://api.getjobber.com/api/graphql";
const JOBBER_TOKEN_URL = "https://api.getjobber.com/api/oauth/token";
const DEFAULT_JOBBER_GRAPHQL_VERSION = "2025-04-16";
const JOBBER_REFRESH_LEASE_MS = 2 * 60 * 1000;
const JOBBER_TOKEN_REQUEST_TIMEOUT_MS = 45 * 1000;
const JOBBER_401_RECOVERY_WAIT_MS = 5000;
const JOBBER_401_RECOVERY_POLL_MS = 100;
const GHL_MAX_ATTEMPTS = 3;
const ATTRIBUTION_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;
const ATTRIBUTION_FUTURE_SKEW_MS = 5 * 60 * 1000;
const FORM_TRACKING_TIMEOUT_MS = 2000;
const GOOGLE_PAID_MEDIA = new Set(["cpc", "ppc", "paidsearch", "paid-search", "sem"]);
const SHORT_AD_FORM_MARKER = "short_ad_landing";
const SHORT_AD_REQUEST_NOTE = "SHORT AD FORM - get address on the call";
const SHORT_AD_PATH_MARKETS = new Map([
  ["/nashville-tn/lp/attic-insulation/", "tn_nashville"],
  ["/nashville-tn/lp/insulation-removal/", "tn_nashville"],
  ["/denver-co/lp/attic-insulation/", "co_denver"],
  ["/denver-co/lp/insulation-removal/", "co_denver"],
  ["/salt-lake-city-ut/lp/attic-insulation/", "ut"],
  ["/salt-lake-city-ut/lp/insulation-removal/", "ut"],
  ["/st-louis-mo/lp/attic-insulation/", "mo_stl"],
  ["/st-louis-mo/lp/insulation-removal/", "mo_stl"],
  ["/kansas-city-mo/lp/attic-insulation/", "mo_kc"],
  ["/kansas-city-mo/lp/insulation-removal/", "mo_kc"],
]);
const SHORT_AD_NEEDS = new Set([
  "Attic Insulation",
  "Insulation Removal",
  "Attic Pest Issues",
  "Attic Air Sealing",
  "Attic Fans",
  "Other",
  "Insulation removal & replacement",
  "New or added attic insulation",
  "Rodent or pest damage cleanup",
  "Not sure, I'd like an inspection",
]);
const SELF_REPORTED_SOURCES = new Set([
  "google_search_maps",
  "google_ads",
  "ai_search",
  "referral",
  "social_media",
  "returning_customer",
  "other",
]);
const SELF_REPORTED_AI_DETAILS = new Set([
  "google_ai",
  "chatgpt",
  "perplexity",
  "gemini",
  "copilot",
  "claude",
  "other_ai",
]);
const AI_REFERRER_HOSTS = new Map([
  ["chatgpt.com", "chatgpt"],
  ["chat.openai.com", "chatgpt"],
  ["perplexity.ai", "perplexity"],
  ["gemini.google.com", "gemini"],
  ["copilot.microsoft.com", "copilot"],
  ["claude.ai", "claude"],
  ["poe.com", "poe"],
  ["you.com", "you"],
]);

const ATTRIBUTION_PARAM_FIELDS = [
  "gclid",
  "gbraid",
  "wbraid",
  "gad_source",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_id",
  "utm_term",
  "utm_content",
];

const ATTRIBUTION_FIELDS = [
  ...ATTRIBUTION_PARAM_FIELDS,
  "ad_landing_page",
  "ad_landing_page_path",
  "ad_referrer",
  "attribution_captured_at",
  "page_path",
  "page_market",
  "page_market_label",
  "page_service_context",
  "page_url",
  ...["first_touch", "paid_touch"].flatMap((prefix) => [
    ...ATTRIBUTION_PARAM_FIELDS.map((field) => `${prefix}_${field}`),
    `${prefix}_landing_page`,
    `${prefix}_landing_page_path`,
    `${prefix}_referrer`,
    `${prefix}_captured_at`,
  ]),
];

const MARKET_ROUTES = {
  ut: {
    accountLabel: "Salt Lake City",
    expectedAccountId: "Z2lkOi8vSm9iYmVyL0FjY291bnQvMjQ5ODQzMg==",
    authAccountKey: "utah",
    processLockName: "utah_jobber_process",
    refreshTokenEnvKey: "JOBBER_REFRESH_TOKEN_SLC",
    clientIdEnvKey: "JOBBER_CLIENT_ID_SLC",
    clientSecretEnvKey: "JOBBER_CLIENT_SECRET_SLC",
    fallbackClientIdEnvKey: "JOBBER_CLIENT_ID",
    fallbackClientSecretEnvKey: "JOBBER_CLIENT_SECRET",
    sourceKey: "website",
  },
  mo_stl: {
    accountLabel: "St. Louis",
    expectedAccountId: "Z2lkOi8vSm9iYmVyL0FjY291bnQvMjQ5ODQ1Mw==",
    authAccountKey: "stl",
    processLockName: "stl_jobber_process",
    refreshTokenEnvKey: "JOBBER_REFRESH_TOKEN_STL",
    clientIdEnvKey: "JOBBER_CLIENT_ID_STL",
    clientSecretEnvKey: "JOBBER_CLIENT_SECRET_STL",
    fallbackClientIdEnvKey: "JOBBER_CLIENT_ID",
    fallbackClientSecretEnvKey: "JOBBER_CLIENT_SECRET",
    sourceKey: "website",
  },
  mo_kc: {
    accountLabel: "Kansas City",
    expectedAccountId: "Z2lkOi8vSm9iYmVyL0FjY291bnQvMTkxOTgyNA==",
    authAccountKey: "kc",
    processLockName: "kc_jobber_process",
    refreshTokenEnvKey: "JOBBER_REFRESH_TOKEN_KC",
    clientIdEnvKey: "JOBBER_CLIENT_ID_KC",
    clientSecretEnvKey: "JOBBER_CLIENT_SECRET_KC",
    fallbackClientIdEnvKey: "JOBBER_CLIENT_ID",
    fallbackClientSecretEnvKey: "JOBBER_CLIENT_SECRET",
    sourceKey: "website",
  },
  general: {
    accountLabel: "General",
    authAccountKey: "general",
    processLockName: "general_jobber_process",
    refreshTokenEnvKey: "JOBBER_REFRESH_TOKEN_GENERAL",
    clientIdEnvKey: "JOBBER_CLIENT_ID_GENERAL",
    clientSecretEnvKey: "JOBBER_CLIENT_SECRET_GENERAL",
    fallbackClientIdEnvKey: "JOBBER_CLIENT_ID",
    fallbackClientSecretEnvKey: "JOBBER_CLIENT_SECRET",
    sourceKey: "website",
  },
};

const JOBBER_CLIENT_CREATE_MUTATION = `
  mutation GoodAtticClientCreate($input: ClientCreateInput!) {
    clientCreate(input: $input) {
      client {
        id
        firstName
        lastName
        jobberWebUri
        clientProperties {
          nodes {
            id
            jobberWebUri
          }
        }
      }
      userErrors {
        message
        path
      }
    }
  }
`;

const JOBBER_REQUEST_CREATE_MUTATION = `
  mutation GoodAtticRequestCreate($input: RequestCreateInput!) {
    requestCreate(input: $input) {
      request {
        id
        title
        requestStatus
        jobberWebUri
        property {
          id
          jobberWebUri
        }
      }
      userErrors {
        message
        path
      }
    }
  }
`;

class LeadSubmissionError extends Error {
  constructor(message, status = 502, details = {}) {
    super(message);
    this.name = "LeadSubmissionError";
    this.status = status;
    this.details = details;
  }
}

function clean(value, max = 500) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

function cleanInline(value, max = 500) {
  return clean(value, max).replace(/\s+/g, " ");
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
    },
  });
}

function splitName(fullName) {
  const parts = clean(fullName, 160).split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return {
    firstName: parts.slice(0, -1).join(" "),
    lastName: parts.at(-1),
  };
}

function cleanList(value, max = 500) {
  if (Array.isArray(value)) {
    return value.map((item) => clean(item, max)).filter(Boolean).join(", ").slice(0, max);
  }
  return clean(value, max);
}

function normalizeZip(zip) {
  return clean(zip, 16).replace(/[^\d]/g, "").slice(0, 5);
}

function normalizePhone(phone) {
  const digits = clean(phone, 32).replace(/[^\d+]/g, "");
  return digits || clean(phone, 32);
}

function shortAdMarketFor(payload) {
  if (payload?.form_variant !== SHORT_AD_FORM_MARKER) return "";
  return SHORT_AD_PATH_MARKETS.get(payload?.page_path) || "";
}

function shortAdNeedFor(payload) {
  const values = Array.isArray(payload?.project_type) ? payload.project_type : [payload?.project_type];
  return values.length > 0 && values.every((value) => SHORT_AD_NEEDS.has(value))
    ? [...new Set(values)].join(", ") : "";
}

function extractPathname(url) {
  try {
    return new URL(url).pathname;
  } catch {
    return "";
  }
}

function normalizeAttributionValue(value, max = 500) {
  return cleanInline(value, max).toLowerCase();
}

function normalizeAttributionMedium(value) {
  return normalizeAttributionValue(value, 80).replace(/[\s_]+/g, "-");
}

function parseAttributionUrl(value) {
  try {
    return new URL(clean(value, 5000));
  } catch {
    return null;
  }
}

function readAttributionSignal(payload, field, prefix = "") {
  const fieldName = prefix ? `${prefix}_${field}` : field;
  const landingField = prefix ? `${prefix}_landing_page` : "ad_landing_page";
  const direct = cleanInline(payload[fieldName], 500);
  const landing = parseAttributionUrl(payload[landingField] || (!prefix ? payload.source_url || payload.page_url : ""));
  const fromLanding = landing ? cleanInline(landing.searchParams.get(field), 500) : "";
  return fromLanding || direct;
}

function isPlausibleGoogleClickId(value) {
  return /^[A-Za-z0-9._~-]{6,300}$/.test(cleanInline(value, 300));
}

function isGoogleSearchHost(hostname) {
  const host = clean(hostname, 300).toLowerCase().replace(/\.$/, "");
  return /^(?:www\.)?google\.(?:com|[a-z]{2,3}|com\.[a-z]{2}|co\.[a-z]{2})$/.test(host);
}

function aiReferrerEngine(hostname) {
  const host = clean(hostname, 300).toLowerCase().replace(/\.$/, "");
  for (const [domain, engine] of AI_REFERRER_HOSTS) {
    if (host === domain || host.endsWith(`.${domain}`)) return engine;
  }
  return "";
}

function normalizeSelfReportedSource(value) {
  const normalized = normalizeAttributionValue(value, 80).replace(/[\s-]+/g, "_");
  return SELF_REPORTED_SOURCES.has(normalized) ? normalized : "";
}

function normalizeSelfReportedSourceDetail(value) {
  const normalized = normalizeAttributionValue(value, 80).replace(/[\s-]+/g, "_");
  return SELF_REPORTED_AI_DETAILS.has(normalized) ? normalized : "";
}

function hasFreshAttribution(payload, now = Date.now(), prefix = "") {
  const capturedAtField = prefix ? `${prefix}_captured_at` : "attribution_captured_at";
  const capturedAt = Date.parse(clean(payload[capturedAtField], 80));
  if (!Number.isFinite(capturedAt)) return false;
  const age = now - capturedAt;
  return age >= -ATTRIBUTION_FUTURE_SKEW_MS && age <= ATTRIBUTION_MAX_AGE_MS;
}

function organicOnlineSource(reason, detail = "organic_online") {
  return {
    key: "website",
    detail,
    label: "Organic Online",
    reason,
  };
}

function classifyWebsiteLeadSource(payload, now = Date.now()) {
  // Only fresh, validated Google paid evidence can enter the paid pipeline.
  // Every other Good Attic website form is canonical Organic Online traffic.
  const attributionTouches = ["", "paid_touch", "first_touch"];
  for (const prefix of attributionTouches) {
    if (!hasFreshAttribution(payload, now, prefix)) continue;

    for (const field of ["gclid", "gbraid", "wbraid"]) {
      if (isPlausibleGoogleClickId(readAttributionSignal(payload, field, prefix))) {
        return {
          key: "google",
          detail: "google_ads",
          label: "Google Ads",
          reason: prefix ? `${prefix}_${field}` : field,
        };
      }
    }

    const gadSource = readAttributionSignal(payload, "gad_source", prefix);
    if (/^\d{1,12}$/.test(gadSource)) {
      return {
        key: "google",
        detail: "google_ads",
        label: "Google Ads",
        reason: prefix ? `${prefix}_gad_source` : "gad_source",
      };
    }

    const utmSource = normalizeAttributionValue(readAttributionSignal(payload, "utm_source", prefix), 80);
    const utmMedium = normalizeAttributionMedium(readAttributionSignal(payload, "utm_medium", prefix));
    if (utmSource === "google" && GOOGLE_PAID_MEDIA.has(utmMedium)) {
      return {
        key: "google",
        detail: "google_ads",
        label: "Google Ads",
        reason: prefix ? `${prefix}_google_paid_utm` : "google_paid_utm",
      };
    }
  }

  const latestIsFresh = hasFreshAttribution(payload, now);
  const referrer = latestIsFresh ? parseAttributionUrl(payload.ad_referrer) : null;
  const aiEngine = referrer ? aiReferrerEngine(referrer.hostname) : "";
  if (aiEngine) {
    return organicOnlineSource(`ai_referrer_${aiEngine}`, "ai_referral");
  }

  const utmSource = latestIsFresh
    ? normalizeAttributionValue(readAttributionSignal(payload, "utm_source"), 80)
    : "";
  const utmMedium = latestIsFresh
    ? normalizeAttributionMedium(readAttributionSignal(payload, "utm_medium"))
    : "";
  const selfReportedSource = normalizeSelfReportedSource(payload.self_reported_source);
  const selfReportedDetail = normalizeSelfReportedSourceDetail(payload.self_reported_source_detail);
  if (selfReportedSource === "ai_search") {
    return organicOnlineSource(
      selfReportedDetail ? `self_reported_ai_${selfReportedDetail}` : "self_reported_ai",
      "ai_referral",
    );
  }

  const googleReferrer = Boolean(referrer && isGoogleSearchHost(referrer.hostname));
  if ((utmSource === "google" && utmMedium === "organic") || googleReferrer) {
    return organicOnlineSource(
      googleReferrer ? "google_referrer" : "google_organic_utm",
    );
  }

  if (selfReportedSource === "google_ads") {
    return organicOnlineSource("self_reported_google_ads_unverified");
  }

  if (!latestIsFresh) {
    return organicOnlineSource("missing_or_stale_attribution");
  }

  return organicOnlineSource("non_google_attribution");
}

function inferMarket(payload) {
  const sheetMarket = newSheetMarket(payload, { includeState: false });
  if (sheetMarket) return sheetMarket;
  const explicitMarket = clean(payload.page_market, 80).toLowerCase();
  if (explicitMarket && explicitMarket !== "general") {
    if (explicitMarket.includes("salt") || explicitMarket.includes("slc") || explicitMarket === "ut") {
      return "ut";
    }
    if (explicitMarket.includes("st. louis") || explicitMarket.includes("st louis") || explicitMarket.includes("stl")) {
      return "mo_stl";
    }
    if (explicitMarket.includes("kansas city") || explicitMarket.includes("kc")) {
      return "mo_kc";
    }
  }

  const sourcePath = [
    clean(payload.page_path, 500),
    extractPathname(clean(payload.source_url, 500)),
  ]
    .join(" ")
    .toLowerCase();

  if (sourcePath.includes("salt-lake-city-ut") || sourcePath.includes("-salt-lake-city")) {
    return "ut";
  }
  if (sourcePath.includes("st-louis-mo") || sourcePath.includes("-st-louis")) {
    return "mo_stl";
  }
  if (sourcePath.includes("kansas-city-mo") || sourcePath.includes("-kansas-city")) {
    return "mo_kc";
  }

  const state = clean(payload.state, 10).toUpperCase();
  if (state === "UT") return "ut";
  if (state === "KS") return "mo_kc";
  if (state === "TN" || state === "CO") return newSheetMarket(payload);

  const zip = normalizeZip(payload.zip);
  if (/^(630|631|633)/.test(zip)) return "mo_stl";
  if (/^(640|641|644|645|646|647)/.test(zip)) return "mo_kc";

  return "general";
}

function buildLead(payload, submissionId = crypto.randomUUID(), source = null, shortAdMarket = "") {
  const suppliedFirstName = clean(payload.first_name, 80);
  const suppliedLastName = clean(payload.last_name, 80);
  const suppliedFullName = clean(payload.name, 160);
  const derivedFullName = [suppliedFirstName, suppliedLastName].filter(Boolean).join(" ");
  const { firstName, lastName } = splitName(suppliedFullName || derivedFullName);
  const marketKey = shortAdMarket || inferMarket(payload);
  const route = MARKET_ROUTES[marketKey] || MARKET_ROUTES.general;
  const leadSource = source || {
    key: "website",
    detail: "website_other",
    label: "Good Attic Website",
    reason: "explicit_non_website_flow",
  };

  return {
    first_name: suppliedFirstName || firstName,
    last_name: suppliedLastName || lastName,
    full_name: suppliedFullName || derivedFullName,
    phone: normalizePhone(payload.phone),
    email: clean(payload.email, 160),
    address: shortAdMarket ? "" : clean(payload.street_address || payload.address || payload.full_address, 240),
    city: shortAdMarket ? "" : clean(payload.city, 120),
    state: shortAdMarket ? "" : clean(payload.state, 10).toUpperCase(),
    zip: normalizeZip(payload.zip),
    service: shortAdMarket
      ? shortAdNeedFor(payload)
      : cleanList(payload.project_type_label || payload.project_type || payload.service || "Attic insulation assessment", 160),
    message: clean(payload.additional_notes || payload.message || payload.notes, 2000),
    source_url: clean(payload.source_url || payload.page_url || payload.ad_landing_page, 500),
    page_path: clean(payload.page_path, 500),
    page_market: clean(payload.page_market, 120),
    consent: clean(payload.consent || payload.sms_consent, 500),
    submitted_at: new Date().toISOString(),
    submission_id: submissionId,
    market_key: marketKey,
    ...(shortAdMarket ? { short_ad_form: true } : {}),
    market_label: NEW_SHEET_MARKETS[marketKey]?.label || route.accountLabel,
    source_key: leadSource.key,
    source_detail: leadSource.detail,
    source_label: leadSource.label,
    source_reason: leadSource.reason,
    self_reported_source: normalizeSelfReportedSource(payload.self_reported_source),
    self_reported_source_detail: normalizeSelfReportedSourceDetail(payload.self_reported_source_detail),
  };
}

function buildAttribution(payload) {
  return ATTRIBUTION_FIELDS.reduce((attribution, field) => {
    attribution[field] = cleanInline(payload[field], 500);
    return attribution;
  }, {});
}

function verifiedGoogleSignals(payload, lead) {
  const prefix = lead.source_reason.startsWith('paid_touch_') ? 'paid_touch'
    : lead.source_reason.startsWith('first_touch_') ? 'first_touch' : '';
  const reason = prefix ? lead.source_reason.slice(prefix.length + 1) : lead.source_reason;
  if (reason === 'google_paid_utm') return {
    utm_source: readAttributionSignal(payload, 'utm_source', prefix),
    utm_medium: readAttributionSignal(payload, 'utm_medium', prefix),
  };
  return { [reason]: readAttributionSignal(payload, reason, prefix) };
}

function promoteCanonicalPaidTouch(attribution, lead) {
  if (lead.source_key !== "google") return attribution;

  const prefix = lead.source_reason.startsWith("paid_touch_")
    ? "paid_touch"
    : lead.source_reason.startsWith("first_touch_")
      ? "first_touch"
      : "";
  if (!prefix) return attribution;

  const promoted = { ...attribution };
  for (const field of ATTRIBUTION_PARAM_FIELDS) {
    promoted[field] = readAttributionSignal(attribution, field, prefix);
  }

  for (const [touchField, canonicalField] of [
    ["landing_page", "ad_landing_page"],
    ["landing_page_path", "ad_landing_page_path"],
    ["referrer", "ad_referrer"],
    ["captured_at", "attribution_captured_at"],
  ]) {
    promoted[canonicalField] = attribution[`${prefix}_${touchField}`] || "";
  }

  return promoted;
}

function normalizeProjectTypes(payload, lead) {
  const values = Array.isArray(payload.project_type)
    ? payload.project_type
    : payload.project_type
      ? [payload.project_type]
      : [lead.service];
  return values.map((value) => cleanInline(value, 80)).filter(Boolean);
}

function buildGhlLead(payload, lead, jobber) {
  const projectTypes = normalizeProjectTypes(payload, lead);
  const attribution = promoteCanonicalPaidTouch(buildAttribution(payload), lead);
  const fullAddress = [lead.address, lead.city, lead.state, lead.zip].filter(Boolean).join(", ");

  return {
    first_name: lead.first_name,
    last_name: lead.last_name,
    name: lead.full_name,
    phone: lead.phone,
    email: lead.email,
    street_address: lead.address,
    city: lead.city,
    state: lead.state,
    zip: lead.zip,
    postal_code: lead.zip,
    full_address: fullAddress,
    address: {
      street: lead.address,
      city: lead.city,
      state: lead.state,
      postal_code: lead.zip,
    },
    project_type: projectTypes,
    project_type_label: projectTypes.join(", ") || lead.service,
    services_requested: projectTypes.join(", ") || lead.service,
    preferred_day: cleanInline(payload.preferred_day, 60),
    preferred_date: cleanInline(payload.preferred_day, 60),
    preferred_time: cleanInline(payload.preferred_time, 80),
    additional_notes: lead.message,
    notes: lead.message,
    consent: lead.consent,
    lead_source: lead.source_label,
    source_key: lead.source_key,
    source_detail: lead.source_detail,
    source_reason: lead.source_reason,
    self_reported_source: lead.self_reported_source,
    self_reported_source_detail: lead.self_reported_source_detail,
    form_name: cleanInline(payload.form_name, 120),
    source_page: cleanInline(payload.source_page, 500) || lead.source_url,
    source_url: lead.source_url,
    market_key: lead.market_key,
    market_label: lead.market_label,
    submission_id: lead.submission_id,
    submitted_at: lead.submitted_at,
    jobber_account: jobber.account,
    jobber_client_id: jobber.client_id,
    jobber_client_url: jobber.client_url,
    jobber_property_id: jobber.property_id,
    jobber_property_url: jobber.property_url,
    jobber_request_id: jobber.request_id,
    jobber_request_url: jobber.request_url,
    ...attribution,
    attribution: {
      ...attribution,
      self_reported_source: lead.self_reported_source,
      self_reported_source_detail: lead.self_reported_source_detail,
    },
  };
}

function validateLead(lead, payload = {}) {
  const missing = [];
  if (lead.short_ad_form) {
    if (!clean(payload.name, 160)) missing.push("name");
    if (!clean(payload.phone, 32)) missing.push("phone");
    if (!/^\d{5}$/.test(clean(payload.zip, 16))) missing.push("zip");
    if (!shortAdNeedFor(payload)) missing.push("project_type");
    return missing;
  }
  if (!lead.full_name) missing.push("name");
  if (!lead.phone) missing.push("phone");
  if (!lead.email) missing.push("email");
  if (!lead.address) missing.push("address");
  if (!lead.city) missing.push("city");
  if (!lead.state) missing.push("state");
  if (!lead.zip) missing.push("zip");
  return missing;
}

function getJobberBrokerAccountKey(route) {
  if (route.authAccountKey) return route.authAccountKey;
  if (route.refreshTokenEnvKey === "JOBBER_REFRESH_TOKEN_SLC") return "utah";
  if (route.refreshTokenEnvKey === "JOBBER_REFRESH_TOKEN_STL") return "stl";
  if (route.refreshTokenEnvKey === "JOBBER_REFRESH_TOKEN_KC") return "kc";
  return "general";
}

function d1Changes(result) {
  return Number(result?.meta?.changes ?? result?.changes ?? 0);
}

async function refreshJobberAccessTokenViaD1(env, route) {
  const database = env.ANGI_ROUTER_DB;
  const accountKey = getJobberBrokerAccountKey(route);
  const lockName = route.processLockName || `${accountKey}_jobber_process`;
  const cached = await database
    .prepare(`
      /* jobber_token_authority:select_auth */
      SELECT
        access_token,
        access_expires_at,
        refresh_token,
        COALESCE(refresh_revision, 0) AS refresh_revision,
        COALESCE(refresh_status, 'ready') AS refresh_status,
        refresh_lease_token,
        refresh_lease_expires_at,
        last_error_code
      FROM angi_router_jobber_auth
      WHERE account_key = ?
    `)
    .bind(accountKey)
    .first();
  if (
    (cached?.refresh_status || "ready") === "ready"
    && cached?.access_token
    && Number(cached.access_expires_at || 0) > Date.now() + 60_000
  ) {
    return {
      accessToken: clean(cached.access_token, 4000),
      refreshRevision: Number(cached.refresh_revision || 0),
      tokenRotated: false,
      tokenPersisted: true,
    };
  }

  if (cached?.refresh_status === "refresh_outcome_unknown") {
    throw new LeadSubmissionError(
      "Jobber authorization needs to be reconnected before routing can continue.",
      503,
      {
        account: route.accountLabel,
        code: "jobber_refresh_outcome_unknown",
      },
    );
  }

  const leaseToken = crypto.randomUUID();
  const now = Date.now();
  const nowIso = new Date(now).toISOString();

  await database
    .prepare(`
      /* jobber_token_authority:ensure_process_lock */
      INSERT OR IGNORE INTO angi_router_locks (
        lock_name, lease_token, lease_expires_at, updated_at
      ) VALUES (?, NULL, NULL, ?)
    `)
    .bind(lockName, nowIso)
    .run();
  const lock = await database
    .prepare(`
      /* jobber_token_authority:acquire_process_lock */
      UPDATE angi_router_locks
      SET lease_token = ?, lease_expires_at = ?, updated_at = ?
      WHERE lock_name = ?
        AND (lease_token IS NULL OR lease_expires_at IS NULL OR lease_expires_at <= ?)
    `)
    .bind(leaseToken, now + (4 * 60 * 1000), nowIso, lockName, now)
    .run();
  if (d1Changes(lock) !== 1) {
    throw new LeadSubmissionError("Jobber routing is temporarily busy.", 503, {
      account: route.accountLabel,
      code: "jobber_refresh_process_busy",
    });
  }

  try {
    const stored = await database
      .prepare(`
        /* jobber_token_authority:select_auth */
        SELECT
          access_token,
          access_expires_at,
          refresh_token,
          COALESCE(refresh_revision, 0) AS refresh_revision,
          COALESCE(refresh_status, 'ready') AS refresh_status,
          refresh_lease_token,
          refresh_lease_expires_at,
          last_error_code
        FROM angi_router_jobber_auth
        WHERE account_key = ?
      `)
      .bind(accountKey)
      .first();
    if (
      (stored?.refresh_status || "ready") === "ready"
      && stored?.access_token
      && Number(stored.access_expires_at || 0) > Date.now() + 60_000
    ) {
      return {
        accessToken: clean(stored.access_token, 4000),
        refreshRevision: Number(stored.refresh_revision || 0),
        tokenRotated: false,
        tokenPersisted: true,
      };
    }

    if (stored?.refresh_status === "refresh_outcome_unknown") {
      throw new LeadSubmissionError(
        "Jobber authorization needs to be reconnected before routing can continue.",
        503,
        {
          account: route.accountLabel,
          code: "jobber_refresh_outcome_unknown",
        },
      );
    }

    if (stored?.refresh_status === "in_flight") {
      if (Number(stored.refresh_lease_expires_at || 0) > Date.now()) {
        throw new LeadSubmissionError("Jobber routing is temporarily busy.", 503, {
          account: route.accountLabel,
          code: "jobber_refresh_in_flight",
        });
      }

      try {
        await database
          .prepare(`
            /* jobber_token_authority:fence_expired_refresh */
            UPDATE angi_router_jobber_auth
            SET
              refresh_status = 'refresh_outcome_unknown',
              refresh_lease_token = NULL,
              refresh_lease_expires_at = NULL,
              last_error_code = 'refresh_lease_expired',
              updated_at = ?
            WHERE account_key = ?
              AND refresh_status = 'in_flight'
              AND refresh_revision = ?
              AND refresh_lease_token = ?
          `)
          .bind(
            new Date().toISOString(),
            accountKey,
            Number(stored.refresh_revision || 0),
            stored.refresh_lease_token,
          )
          .run();
      } catch {
        // An abandoned refresh is still fenced by its in-flight state.
      }
      throw new LeadSubmissionError(
        "Jobber authorization needs to be reconnected before routing can continue.",
        503,
        {
          account: route.accountLabel,
          code: "jobber_refresh_lease_expired",
        },
      );
    }

    const clientId = clean(env[route.clientIdEnvKey], 500)
      || clean(env[route.fallbackClientIdEnvKey], 500);
    const clientSecret = clean(env[route.clientSecretEnvKey], 1000)
      || clean(env[route.fallbackClientSecretEnvKey], 1000);
    // D1 is the sole production authority. Never replay a KV/env copy after a
    // rotating refresh token has been checkpointed (or may have been rotated).
    const refreshToken = clean(stored?.refresh_token, 4000);
    if (!clientId || !clientSecret || !refreshToken) {
      throw new LeadSubmissionError("Jobber lead routing is not configured yet.", 503, {
        account: route.accountLabel,
        code: "jobber_authoritative_token_missing",
      });
    }

    const refreshLeaseToken = crypto.randomUUID();
    const previousRevision = Number(stored.refresh_revision || 0);
    const refreshRevision = previousRevision + 1;
    const refreshStartedAt = Date.now();
    const claimed = await database
      .prepare(`
        /* jobber_token_authority:claim_refresh */
        UPDATE angi_router_jobber_auth
        SET
          refresh_revision = ?,
          refresh_status = 'in_flight',
          refresh_lease_token = ?,
          refresh_lease_expires_at = ?,
          last_error_code = NULL,
          updated_at = ?
        WHERE account_key = ?
          AND COALESCE(refresh_status, 'ready') = 'ready'
          AND COALESCE(refresh_revision, 0) = ?
          AND refresh_token = ?
      `)
      .bind(
        refreshRevision,
        refreshLeaseToken,
        refreshStartedAt + JOBBER_REFRESH_LEASE_MS,
        new Date(refreshStartedAt).toISOString(),
        accountKey,
        previousRevision,
        refreshToken,
      )
      .run();
    if (d1Changes(claimed) !== 1) {
      throw new LeadSubmissionError("Jobber routing is temporarily busy.", 503, {
        account: route.accountLabel,
        code: "jobber_refresh_claim_conflict",
      });
    }

    const markRefreshOutcomeUnknown = async (errorCode) => {
      try {
        await database
          .prepare(`
            /* jobber_token_authority:mark_refresh_unknown */
            UPDATE angi_router_jobber_auth
            SET
              refresh_status = 'refresh_outcome_unknown',
              refresh_lease_token = NULL,
              refresh_lease_expires_at = NULL,
              last_error_code = ?,
              updated_at = ?
            WHERE account_key = ?
              AND refresh_status = 'in_flight'
              AND refresh_revision = ?
              AND refresh_lease_token = ?
          `)
          .bind(
            clean(errorCode, 120),
            new Date().toISOString(),
            accountKey,
            refreshRevision,
            refreshLeaseToken,
          )
          .run();
      } catch {
        // Leaving the durable in-flight fence is safe. Once it expires, the
        // next caller promotes it to refresh_outcome_unknown instead of retrying.
      }
    };

    let response;
    try {
      response = await fetch(JOBBER_TOKEN_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          grant_type: "refresh_token",
          refresh_token: refreshToken,
        }).toString(),
        signal: AbortSignal.timeout(JOBBER_TOKEN_REQUEST_TIMEOUT_MS),
      });
    } catch {
      await markRefreshOutcomeUnknown("provider_transport_unknown");
      throw new LeadSubmissionError(
        "Jobber token refresh had an unknown outcome; reconnect before retrying.",
        503,
        {
          account: route.accountLabel,
          code: "jobber_refresh_transport_unknown",
        },
      );
    }
    const data = await safeJson(response);
    const nextAccessToken = clean(data?.access_token, 4000);
    const nextRefreshToken = clean(data?.refresh_token, 4000);
    if (!response.ok || !nextAccessToken || !nextRefreshToken) {
      await markRefreshOutcomeUnknown(`provider_response_${response.status || 0}_unknown`);
      throw new LeadSubmissionError(
        "Jobber token refresh did not return a safely checkpointable token pair; reconnect before retrying.",
        503,
        {
          account: route.accountLabel,
          status: response.status,
          code: "jobber_refresh_response_unknown",
          response: scrubJobberResponse(data),
        },
      );
    }

    const expiresInSeconds = Math.max(60, Math.min(7200, Number(data.expires_in) || 3600));
    const accessExpiresAt = Date.now() + (expiresInSeconds * 1000);
    let checkpointed = false;
    try {
      const persisted = await database
        .prepare(`
          /* jobber_token_authority:checkpoint_refresh */
          UPDATE angi_router_jobber_auth
          SET
            access_token = ?,
            access_expires_at = ?,
            refresh_token = ?,
            refresh_status = 'ready',
            refresh_lease_token = NULL,
            refresh_lease_expires_at = NULL,
            last_error_code = NULL,
            updated_at = ?
          WHERE account_key = ?
            AND refresh_status = 'in_flight'
            AND refresh_revision = ?
            AND refresh_lease_token = ?
        `)
        .bind(
          nextAccessToken,
          accessExpiresAt,
          nextRefreshToken,
          new Date().toISOString(),
          accountKey,
          refreshRevision,
          refreshLeaseToken,
        )
        .run();
      checkpointed = d1Changes(persisted) === 1;
    } catch {
      // A D1 response can be lost after the write commits. Verify below.
    }

    if (!checkpointed) {
      try {
        const verified = await database
          .prepare(`
            /* jobber_token_authority:verify_checkpoint */
            SELECT
              access_token,
              access_expires_at,
              refresh_token,
              COALESCE(refresh_revision, 0) AS refresh_revision,
              COALESCE(refresh_status, 'ready') AS refresh_status
            FROM angi_router_jobber_auth
            WHERE account_key = ?
          `)
          .bind(accountKey)
          .first();
        checkpointed = verified?.refresh_status === "ready"
          && Number(verified.refresh_revision || 0) === refreshRevision
          && clean(verified.access_token, 4000) === nextAccessToken
          && clean(verified.refresh_token, 4000) === nextRefreshToken
          && Number(verified.access_expires_at || 0) === accessExpiresAt;
      } catch {
        checkpointed = false;
      }
    }

    if (!checkpointed) {
      await markRefreshOutcomeUnknown("token_checkpoint_unknown");
      throw new LeadSubmissionError(
        "Jobber token refresh could not be verified; reconnect before retrying.",
        503,
        {
          account: route.accountLabel,
          code: "jobber_refresh_checkpoint_unknown",
        },
      );
    }
    return {
      accessToken: nextAccessToken,
      refreshRevision,
      tokenRotated: nextRefreshToken !== refreshToken,
      tokenPersisted: true,
    };
  } finally {
    try {
      await database
        .prepare(`
          /* jobber_token_authority:release_process_lock */
          UPDATE angi_router_locks
          SET lease_token = NULL, lease_expires_at = NULL, updated_at = ?
          WHERE lock_name = ? AND lease_token = ?
        `)
        .bind(new Date().toISOString(), lockName, leaseToken)
        .run();
    } catch {
      // The lease expires automatically.
    }
  }
}

async function refreshJobberAccessToken(env, route) {
  if (env.ANGI_ROUTER_DB && typeof env.ANGI_ROUTER_DB.prepare === "function") {
    return refreshJobberAccessTokenViaD1(env, route);
  }
  throw new LeadSubmissionError(
    "The authoritative Jobber token database is unavailable.",
    503,
    {
      account: route.accountLabel,
      code: "jobber_authoritative_database_unavailable",
    },
  );
}

function rejectedJobberTokenSnapshot(token) {
  const accessToken = clean(token?.accessToken, 4000);
  const revision = Number(token?.refreshRevision);
  if (!accessToken || !Number.isSafeInteger(revision) || revision < 0) return null;
  return { accessToken, revision };
}

async function fenceJobberAccessToken(env, route, code = "jobber_http_401", rejectedToken) {
  const database = env.ANGI_ROUTER_DB;
  const accountKey = getJobberBrokerAccountKey(route);
  const rejected = rejectedJobberTokenSnapshot(rejectedToken);
  if (!database?.prepare || !accountKey || !rejected) return false;
  const result = await database.prepare(`
    /* jobber_token_authority:fence_unauthorized_access */
    UPDATE angi_router_jobber_auth
    SET access_expires_at = 0,
        last_error_code = ?,
        updated_at = ?
    WHERE account_key = ?
      AND access_token = ?
      AND COALESCE(refresh_revision, 0) = ?
      AND COALESCE(refresh_status, 'ready') = 'ready'
  `).bind(clean(code, 120), new Date().toISOString(), accountKey, rejected.accessToken, rejected.revision).run();
  return d1Changes(result) === 1;
}

async function markJobberAuthorizationBroken(env, route, code = "jobber_http_401", rejectedToken) {
  const database = env.ANGI_ROUTER_DB;
  const accountKey = getJobberBrokerAccountKey(route);
  const rejected = rejectedJobberTokenSnapshot(rejectedToken);
  if (!database?.prepare || !accountKey || !rejected) return false;
  const result = await database.prepare(`
    /* jobber_token_authority:mark_unauthorized_broken */
    UPDATE angi_router_jobber_auth
    SET access_expires_at = 0,
        refresh_status = 'refresh_outcome_unknown',
        refresh_lease_token = NULL,
        refresh_lease_expires_at = NULL,
        last_error_code = ?,
        updated_at = ?
    WHERE account_key = ?
      AND access_token = ?
      AND COALESCE(refresh_revision, 0) = ?
      AND COALESCE(refresh_status, 'ready') = 'ready'
  `).bind(clean(code, 120), new Date().toISOString(), accountKey, rejected.accessToken, rejected.revision).run();
  return d1Changes(result) === 1;
}

async function recoverJobberTokenAfter401(env, route, rejectedToken) {
  // Only the request whose exact token/revision is still authoritative may
  // invalidate it. Others wait for the winner's refresh or reuse its result.
  await fenceJobberAccessToken(env, route, "jobber_http_401", rejectedToken);
  const deadline = Date.now() + JOBBER_401_RECOVERY_WAIT_MS;
  while (true) {
    try {
      const current = await refreshJobberAccessToken(env, route);
      if (
        current.accessToken !== rejectedToken.accessToken
        || current.refreshRevision !== rejectedToken.refreshRevision
      ) return current;
      throw new LeadSubmissionError("The rejected Jobber token is still authoritative.", 503, {
        account: route.accountLabel,
        code: "jobber_rejected_token_unchanged",
      });
    } catch (error) {
      const busy = error instanceof LeadSubmissionError && [
        "jobber_refresh_process_busy", "jobber_refresh_in_flight", "jobber_refresh_claim_conflict",
      ].includes(error.details?.code);
      if (!busy) throw error;
      if (Date.now() >= deadline) {
        throw new LeadSubmissionError("Jobber authorization refresh is still in progress.", 503, {
          account: route.accountLabel,
          code: "jobber_refresh_in_flight",
        });
      }
      await new Promise(resolve => setTimeout(resolve, JOBBER_401_RECOVERY_POLL_MS));
    }
  }
}

async function failedJobberAuthorizationAfterRetry(env, route, rejectedToken, error) {
  const broken = await markJobberAuthorizationBroken(env, route, "jobber_http_401_after_refresh", rejectedToken);
  if (!broken) {
    return new LeadSubmissionError("Jobber authorization changed during the retry.", 503, {
      account: route.accountLabel,
      code: "jobber_authorization_changed_during_retry",
    });
  }
  error.details = { ...error.details, code: "jobber_http_401_after_refresh" };
  return error;
}

async function jobberGraphqlWithAuthorizationRecovery(env, route, query, variables = {}) {
  let token = await refreshJobberAccessToken(env, route);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await jobberGraphql(env, token.accessToken, query, variables);
    } catch (error) {
      const unauthorized = error instanceof LeadSubmissionError && Number(error.status) === 401;
      if (!unauthorized || attempt === 1) {
        if (unauthorized) throw await failedJobberAuthorizationAfterRetry(env, route, token, error);
        throw error;
      }
      token = await recoverJobberTokenAfter401(env, route, token);
    }
  }
  throw new LeadSubmissionError("Jobber read failed after authorization recovery.", 503, {
    code: "jobber_authorization_recovery_failed",
  });
}

async function jobberMutationWithAuthorizationRecovery(env, route, query, variables = {}) {
  return jobberGraphqlWithAuthorizationRecovery(env, route, query, variables);
}

async function recordWebsiteLeadIntakeFailure(env, lead, error) {
  const database = env.ANGI_ROUTER_DB;
  if (!database?.prepare) return false;
  const now = new Date();
  const createdAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString();
  const code = clean(error?.details?.code, 120) || "jobber_lead_intake_failed";
  const payload = {
    first_name: lead.first_name,
    last_name: lead.last_name,
    full_name: lead.full_name,
    phone: lead.phone,
    email: lead.email,
    address: lead.address,
    city: lead.city,
    state: lead.state,
    zip: lead.zip,
    message: lead.message,
    submission_id: lead.submission_id,
  };
  const result = await database.prepare(`
    /* website_lead_intake_failures:record */
    INSERT INTO website_lead_intake_failures (
      submission_id, market_key, source_key, payload_json, error_code,
      error_status, attempt_count, state, next_retry_at, expires_at,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 1, 'pending', ?, ?, ?, ?)
    ON CONFLICT (submission_id) DO UPDATE SET
      payload_json = excluded.payload_json,
      error_code = excluded.error_code,
      error_status = excluded.error_status,
      attempt_count = website_lead_intake_failures.attempt_count + 1,
      state = 'pending',
      next_retry_at = excluded.next_retry_at,
      expires_at = excluded.expires_at,
      updated_at = excluded.updated_at
  `).bind(
    lead.submission_id,
    lead.market_key,
    lead.source_key,
    JSON.stringify(payload),
    code,
    Number.isFinite(Number(error?.status)) ? Number(error.status) : null,
    createdAt,
    expiresAt,
    createdAt,
    createdAt,
  ).run();
  return d1Changes(result) === 1;
}

function buildWebsiteLeadIntakeFailureAlert(lead, error, occurredAt = new Date()) {
  return {
    id: lead.submission_id,
    market: lead.market_key,
    occurred_at: occurredAt.toISOString(),
    reason: error?.details?.code || "intake_failed",
    contact_name: lead.full_name,
    phone: lead.phone,
    email: lead.email,
    message: lead.message,
  };
}

async function notifyWebsiteLeadIntakeFailure(env, lead, error) {
  const service = env.CONTACT_SYNC_SERVICE;
  const secret = clean(env.CONTACT_SYNC_BROKER_SECRET, 500);
  if (!service?.fetch || !secret) return false;
  const response = await service.fetch(new Request("https://contact-sync/internal/website-lead-failure", {
    method: "POST",
    headers: {
      authorization: `Bearer ${secret}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(buildWebsiteLeadIntakeFailureAlert(lead, error)),
  }));
  if (response.status !== 202) {
    console.error("Website lead failure alert was not accepted", {
      submissionId: lead.submission_id,
      market: lead.market_key,
      status: response.status,
      code: "lead_failure_alert_rejected",
    });
    return false;
  }
  return true;
}

async function withLeadRecoveryDeadline(env, operation) {
  const configured = Number(env?.LEAD_INTAKE_RECOVERY_TIMEOUT_MS);
  const timeoutMs = Number.isFinite(configured) && configured > 0
    ? Math.min(configured, 5000)
    : 2000;
  let timer;
  try {
    return await Promise.race([
      Promise.resolve().then(operation),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("lead_recovery_timeout")), timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function resolveWebsiteLeadIntakeFailure(env, submissionId) {
  const database = env.ANGI_ROUTER_DB;
  if (!database?.prepare) return false;
  const result = await database.prepare(`
    /* website_lead_intake_failures:resolve_after_jobber_request */
    DELETE FROM website_lead_intake_failures
    WHERE submission_id = ?
  `).bind(submissionId).run();
  return d1Changes(result) === 1;
}

async function clearWebsiteLeadFailureAfterSuccess(env, lead, jobber) {
  if (!jobber?.request_id) return;
  try {
    await withLeadRecoveryDeadline(env, () =>
      resolveWebsiteLeadIntakeFailure(env, lead.submission_id));
  } catch (error) {
    // A recovery-queue problem must never turn an accepted Jobber Request into
    // a failed form submission. The pending row remains visible for review.
    console.error("Website lead recovery queue could not clear a completed Request", {
      submissionId: lead.submission_id,
      market: lead.market_key,
      jobberRequestId: jobber.request_id,
      code: error?.message === "lead_recovery_timeout" ? "timeout" : "queue_unavailable",
    });
  }
}

async function safeJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function scrubJobberResponse(data) {
  if (!data || typeof data !== "object") return data;
  const clone = JSON.parse(JSON.stringify(data));
  for (const key of ["access_token", "refresh_token", "client_secret"]) {
    if (key in clone) clone[key] = "[redacted]";
  }
  return clone;
}

async function jobberGraphql(env, accessToken, query, variables) {
  const response = await fetch(JOBBER_API_URL, {
    method: "POST",
    headers: {
      Authorization: `bearer ${accessToken}`,
      "Content-Type": "application/json",
      "X-JOBBER-GRAPHQL-VERSION": clean(env.JOBBER_GRAPHQL_VERSION, 40) || DEFAULT_JOBBER_GRAPHQL_VERSION,
    },
    body: JSON.stringify({ query, variables }),
  });

  const data = await safeJson(response);
  if (!response.ok || data?.errors?.length) {
    throw new LeadSubmissionError("Jobber GraphQL request failed.", response.status || 502, {
      status: response.status,
      response: scrubJobberResponse(data),
    });
  }

  return data;
}

function buildClientInput(lead, { includePhone = true } = {}) {
  const input = {
    firstName: lead.first_name || lead.full_name,
    lastName: lead.last_name,
  };

  if (!lead.short_ad_form) {
    input.properties = [
      {
        name: "Service address",
        address: {
          street1: lead.address,
          city: lead.city,
          province: lead.state,
          postalCode: lead.zip,
          country: "United States",
        },
      },
    ];
  }

  if (lead.email) {
    input.emails = [
      {
        description: "MAIN",
        primary: true,
        address: lead.email,
      },
    ];
  }

  if (includePhone && lead.phone) {
    input.phones = [
      {
        description: "MAIN",
        primary: true,
        number: lead.phone,
      },
    ];
  }

  return input;
}

function getMutationUserErrors(result, mutationName) {
  return result?.data?.[mutationName]?.userErrors || [];
}

function buildRequestInstructions(lead) {
  const address = [lead.address, lead.city, lead.state, lead.zip].filter(Boolean).join(", ");
  const lines = [
    "Good Attic website form submission",
    `Lead source: ${lead.source_label}`,
    `Attribution reason: ${lead.source_reason}`,
    lead.self_reported_source ? `Customer-reported source: ${lead.self_reported_source}` : "",
    lead.self_reported_source_detail ? `Customer-reported source detail: ${lead.self_reported_source_detail}` : "",
    `Service requested: ${lead.service}`,
    `Service address: ${address}`,
    `Market route: ${lead.market_label}`,
    lead.message ? `Customer notes: ${lead.message}` : "Customer notes: None provided",
    lead.source_url ? `Source page: ${lead.source_url}` : "",
    lead.page_path ? `Page path: ${lead.page_path}` : "",
    lead.consent ? `Consent: ${lead.consent}` : "",
    `Submission ID: ${lead.submission_id}`,
    `Submitted: ${lead.submitted_at}`,
  ].filter(Boolean);

  return clean(lines.join("\n"), 4000);
}

function buildRequestInput(lead, clientId, propertyId) {
  const input = {
    clientId,
    title: lead.short_ad_form
      ? clean(`${SHORT_AD_REQUEST_NOTE} | ZIP ${lead.zip} | ${lead.service}`, 240)
      : clean(lead.service || "Website attic assessment", 240),
  };

  if (lead.short_ad_form) {
    input.requestDetails = { form: { sections: [{
      label: "Service Details",
      items: [{
        label: "Please provide as much information as you can",
        answerText: [
          lead.message,
          `Services: ${lead.service}`,
          `ZIP: ${lead.zip}`,
          "Short ad form: get the address on the call.",
        ].filter(Boolean).join("\n"),
      }],
    }] } };
  }

  if (propertyId && !lead.short_ad_form) input.propertyId = propertyId;
  return input;
}

function shouldRetryWithoutPhone(error) {
  const response = error?.details?.response;
  if (!response || response?.errors?.length) return false;
  const payload = response?.data?.clientCreate;
  if (!payload || payload?.client?.id) return false;
  const userErrors = Array.isArray(payload.userErrors) ? payload.userErrors : [];
  return userErrors.length > 0 && userErrors.some((userError) => (
    /phone|phones/i.test(JSON.stringify(userError))
  ));
}

async function createJobberClient(env, accessToken, lead) {
  try {
    const result = await jobberGraphql(env, accessToken, JOBBER_CLIENT_CREATE_MUTATION, {
      input: buildClientInput(lead, { includePhone: true }),
    });

    if (getMutationUserErrors(result, "clientCreate").length) {
      throw new LeadSubmissionError("Jobber did not accept the client lead.", 502, {
        response: scrubJobberResponse(result),
      });
    }

    return {
      result,
      phoneIncluded: true,
    };
  } catch (error) {
    if (lead.short_ad_form || !(error instanceof LeadSubmissionError) || !shouldRetryWithoutPhone(error)) {
      throw error;
    }

    const fallback = await jobberGraphql(env, accessToken, JOBBER_CLIENT_CREATE_MUTATION, {
      input: buildClientInput(lead, { includePhone: false }),
    });

    if (getMutationUserErrors(fallback, "clientCreate").length) {
      throw new LeadSubmissionError("Jobber did not accept the fallback client lead.", 502, {
        response: scrubJobberResponse(fallback),
      });
    }

    return {
      result: fallback,
      phoneIncluded: false,
    };
  }
}

async function createJobberRequest(env, accessToken, lead, clientId, propertyId) {
  const result = await jobberGraphql(env, accessToken, JOBBER_REQUEST_CREATE_MUTATION, {
    input: buildRequestInput(lead, clientId, propertyId),
  });

  if (getMutationUserErrors(result, "requestCreate").length) {
    throw new LeadSubmissionError("Jobber did not accept the work request.", 502, {
      response: scrubJobberResponse(result),
      clientId,
    });
  }

  const request = result?.data?.requestCreate?.request;
  if (!request?.id) {
    throw new LeadSubmissionError("Jobber did not return the created work request.", 502, {
      response: scrubJobberResponse(result),
      clientId,
    });
  }

  return request;
}

function enabledGoogleMarkets(env) {
  return new Set(
    clean(env.JOBBER_GOOGLE_ROUTING_MARKETS, 200)
      .toLowerCase()
      .split(/[\s,]+/)
      .map((value) => value.trim())
      .filter(Boolean),
  );
}

function resolveLeadJobberRoute(env, lead) {
  const websiteRoute = MARKET_ROUTES[lead.market_key];
  if (!websiteRoute) {
    throw new LeadSubmissionError(
      "No authoritative Jobber account is configured for this market.",
      422,
      {
        market: lead.market_key,
        code: "unsupported_jobber_market",
      },
    );
  }
  // The classifier reserves the Google key for verified PPC; all canonical
  // Organic Online submissions retain the website key and website app route.
  if (lead.source_key !== "google") {
    return { ...websiteRoute, attributionFallback: false };
  }

  const enabledMarkets = enabledGoogleMarkets(env);
  if (!enabledMarkets.has(lead.market_key)) {
    return { ...websiteRoute, attributionFallback: true };
  }

  const googleRoute = getJobberOAuthRoute(lead.market_key, "google");
  if (!googleRoute) {
    return { ...websiteRoute, attributionFallback: true };
  }

  return { ...googleRoute, attributionFallback: false };
}

const GOOGLE_FALLBACK_AUTH_CODES = new Set([
  'jobber_refresh_outcome_unknown',
  'jobber_refresh_lease_expired',
  'jobber_refresh_transport_unknown',
  'jobber_refresh_response_unknown',
  'jobber_refresh_checkpoint_unknown',
  'jobber_authoritative_token_missing',
]);

function guardedGoogleLead(lead) {
  return ['mo_kc', 'mo_stl'].includes(lead.market_key)
    && lead.source_key === 'google' && lead.source_detail === 'google_ads';
}

async function submitLeadToJobber(env, lead, {
  beforeWriteAttempt = async () => {}, onWriteAttempt = () => {}, onClientCreated = () => {},
} = {}) {
  let route = resolveLeadJobberRoute(env, lead);
  let fallbackReason = route.attributionFallback ? 'google_route_disabled' : null;
  let token;
  try { token = await refreshJobberAccessToken(env, route); }
  catch (error) {
    const code = error instanceof LeadSubmissionError ? error.details?.code : null;
    if (!guardedGoogleLead(lead) || route.sourceKey !== 'google'
      || !GOOGLE_FALLBACK_AUTH_CODES.has(code)) throw error;
    // Token acquisition occurs before any Jobber Client or Request mutation.
    // Never switch apps after onWriteAttempt has run, even on a 401.
    route = { ...MARKET_ROUTES[lead.market_key], attributionFallback: true };
    token = await refreshJobberAccessToken(env, route);
    fallbackReason = code;
  }
  await beforeWriteAttempt({ route, fallbackReason });
  onWriteAttempt();
  let created;
  let client;
  let property;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      created = await createJobberClient(env, token.accessToken, lead);
      client = created.result?.data?.clientCreate?.client || {};
      property = client.clientProperties?.nodes?.[0] || null;
      if (!client.id) {
        throw new LeadSubmissionError("Jobber did not return the created client.", 502, {
          account: route.accountLabel,
        });
      }
      break;
    } catch (error) {
      const unauthorized = error instanceof LeadSubmissionError && Number(error.status) === 401;
      if (!unauthorized || attempt === 1) {
        if (unauthorized) throw await failedJobberAuthorizationAfterRetry(env, route, token, error);
        throw error;
      }
      token = await recoverJobberTokenAfter401(env, route, token);
    }
  }
  onClientCreated({ client_id: client.id, account_id: route.expectedAccountId });

  let request;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      request = await createJobberRequest(env, token.accessToken, lead, client.id, property?.id || null);
      break;
    } catch (error) {
      const unauthorized = error instanceof LeadSubmissionError && Number(error.status) === 401;
      if (!unauthorized || attempt === 1) {
        if (unauthorized) throw await failedJobberAuthorizationAfterRetry(env, route, token, error);
        throw error;
      }
      token = await recoverJobberTokenAfter401(env, route, token);
    }
  }

  // Only short ad forms add a team-visible note. Record its outcome separately:
  // a note failure must never trigger another client/Request creation.
  let customerNote = null;
  if (lead.short_ad_form && lead.message) {
    try {
      await env.ANGI_ROUTER_DB.prepare(`INSERT INTO short_ad_request_notes
        (submission_id, request_id, message, status) VALUES (?, ?, ?, 'pending')
        ON CONFLICT(submission_id) DO NOTHING`)
        .bind(lead.submission_id, request.id, buildRequestInstructions(lead)).run();
      const result = await jobberGraphql(env, token.accessToken, `mutation GoodAtticShortAdNote($requestId: EncodedId!, $input: RequestCreateNoteInput!) {
        requestCreateNote(requestId: $requestId, input: $input) { requestNote { id } userErrors { message path } }
      }`, { requestId: request.id, input: { message: buildRequestInstructions(lead) } });
      const note = result?.data?.requestCreateNote;
      if (note?.userErrors?.length || !note?.requestNote?.id) throw new Error('short_ad_note_not_confirmed');
      customerNote = { status: 'completed', id: note.requestNote.id };
      await env.ANGI_ROUTER_DB.prepare(`UPDATE short_ad_request_notes SET status = 'completed', note_id = ? WHERE submission_id = ?`)
        .bind(note.requestNote.id, lead.submission_id).run();
    } catch {
      customerNote = { status: 'needs_reconciliation' };
      console.error('Short ad customer note needs reconciliation', {
        submissionId: lead.submission_id, requestId: request.id,
      });
    }
  }

  return {
    ...(customerNote ? { customer_note: customerNote } : {}),
    account: route.accountLabel,
    account_id: route.expectedAccountId,
    market_key: lead.market_key,
    client_id: client.id || null,
    client_url: client.jobberWebUri || null,
    property_id: request.property?.id || property?.id || null,
    property_url: request.property?.jobberWebUri || property?.jobberWebUri || null,
    request_id: request.id,
    request_url: request.jobberWebUri || null,
    attributed_source: lead.source_label,
    jobber_source_app: route.sourceKey || "website",
    source_app_fallback: route.attributionFallback,
    ...(fallbackReason ? { source_app_fallback_reason: fallbackReason } : {}),
    phone_included: created.phoneIncluded,
    refresh_token_rotated: token.tokenRotated,
    refresh_token_persisted: token.tokenPersisted,
    custom_fields: { ok: false, skipped: true, reason: "wait_for_first_quote" },
  };
}

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function submitLeadToGhl(env, ghlLead) {
  const webhookUrl = clean(env.GHL_WEBHOOK_URL, 2000);
  if (!webhookUrl) {
    return {
      ok: false,
      attempts: 0,
      status: 0,
      reason: "missing_configuration",
    };
  }

  let lastStatus = 0;
  let lastReason = "request_failed";

  for (let attempt = 1; attempt <= GHL_MAX_ATTEMPTS; attempt += 1) {
    try {
      const response = await fetch(webhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(ghlLead),
      });

      lastStatus = response.status;
      if (response.ok) {
        return {
          ok: true,
          attempts: attempt,
          status: response.status,
        };
      }

      lastReason = "webhook_rejected";
      const retryable = response.status === 429 || response.status >= 500;
      if (!retryable || attempt === GHL_MAX_ATTEMPTS) break;
    } catch {
      lastReason = "network_error";
      if (attempt === GHL_MAX_ATTEMPTS) break;
    }

    await wait(250 * attempt);
  }

  return {
    ok: false,
    attempts: GHL_MAX_ATTEMPTS,
    status: lastStatus,
    reason: lastReason,
  };
}

// Transaction tracking adds identity to successful leads but is never an
// availability dependency of the existing Jobber intake path.
async function optionalFormTracking(env, lead, step, operation, { failOpen = true } = {}) {
  const configured = Number(env?.FORM_TRANSACTION_TIMEOUT_MS);
  const timeoutMs = Number.isFinite(configured) && configured > 0
    ? Math.min(configured, FORM_TRACKING_TIMEOUT_MS)
    : FORM_TRACKING_TIMEOUT_MS;
  let timer;
  try {
    const value = await Promise.race([
      Promise.resolve().then(operation),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("form_tracking_timeout")), timeoutMs);
      }),
    ]);
    return { ok: true, value };
  } catch (error) {
    const timedOut = error?.message === "form_tracking_timeout";
    console.error(failOpen ? "Website form tracking failed open" : "Website form tracking blocked paid intake", {
      submissionId: lead.submission_id,
      market: lead.market_key,
      step,
      code: timedOut ? "timeout" : "tracking_unavailable",
    });
    return { ok: false, timedOut };
  } finally {
    clearTimeout(timer);
  }
}

// A D1 reservation can commit after its fail-open deadline. Keep that
// unfinished operation alive long enough to link (or release) the late row;
// never make the Jobber result wait for it.
function repairLateFormReservation(context, env, lead, reservationPromise, outcome) {
  const repair = reservationPromise.then(async (reservation) => {
    if (reservation?.claimed && reservation.state === "processing") {
      if (!outcome.jobber) {
        await optionalFormTracking(env, lead, "late_recover_failed_jobber_intake", () =>
          outcome.jobberWriteAttempted
            ? markFormDeliveryUncertain(env.ANGI_ROUTER_DB, lead.submission_id, outcome.partialJobber)
            : releaseUnstartedFormTransaction(env.ANGI_ROUTER_DB, lead.submission_id));
        return;
      }
      const completed = await optionalFormTracking(env, lead, "late_complete", () =>
        completeFormTransaction(env.ANGI_ROUTER_DB, lead.submission_id, outcome.jobber));
      if (!completed.ok) {
        await optionalFormTracking(env, lead, "late_mark_delivery_uncertain", () =>
          markFormDeliveryUncertain(env.ANGI_ROUTER_DB, lead.submission_id, outcome.jobber));
      }
      return;
    }
    if (reservation && outcome.jobber) {
      const reason = `${reservation.state || "unknown"}_late_retry`;
      const attemptId = crypto.randomUUID();
      await optionalFormTracking(env, lead, "late_flag_reconciliation", () =>
        flagFormTransactionForReconciliation(env.ANGI_ROUTER_DB, lead.submission_id, reason));
      await optionalFormTracking(env, lead, "late_record_reconciliation_attempt", () =>
        recordFormReconciliationAttempt(env.ANGI_ROUTER_DB, {
          attemptId, submissionId: lead.submission_id, marketKey: lead.market_key,
          reason, jobber: outcome.jobber,
        }));
    }
  }).catch(() => {
    console.error("Late website form reservation needs reconciliation", {
      submissionId: lead.submission_id,
      market: lead.market_key,
      jobberRequestId: outcome.jobber?.request_id || null,
      code: "late_reservation_failed",
    });
  });
  try {
    context.waitUntil?.(repair);
  } catch {
    console.error("Late website form reservation could not be registered for repair", {
      submissionId: lead.submission_id,
      market: lead.market_key,
      code: "late_reservation_wait_until_unavailable",
    });
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;
  let payload;

  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ ok: false, message: "Invalid JSON payload." }, 400);
  }

  const suppliedSubmissionId = payload?.submission_id;
  if (suppliedSubmissionId != null && !validSubmissionId(suppliedSubmissionId)) {
    console.error("Website form supplied an invalid tracking ID; Jobber intake continues.", {
      code: "invalid_submission_id_replaced",
    });
  }
  const submissionId = validSubmissionId(suppliedSubmissionId) ? suppliedSubmissionId : crypto.randomUUID();
  const source = classifyWebsiteLeadSource(payload || {});
  const shortAdMarket = shortAdMarketFor(payload || {});
  const lead = buildLead(payload || {}, submissionId, source, shortAdMarket);
  const missing = validateLead(lead, payload || {});
  if (missing.length) {
    return jsonResponse({
      ok: false,
      message: "Please complete the required fields.",
      missing,
    }, 400);
  }
  if (NEW_SHEET_MARKETS[lead.market_key]) {
    try {
      const receipt = await submitNewMarketSheetLead(env, lead, payload || {});
      return jsonResponse({ ok: true, duplicate: receipt.duplicate,
        transaction_id: submissionId, transaction_confirmed: true,
        delivery_destination: "google_sheets", conversion_state: "not_confirmed",
        message: "Your quote request has been received." });
    } catch (error) {
      // A missing or failed Sheet destination must never fall through to Jobber
      // or show a success message for a lead that has not been stored.
      console.error("New market Sheet intake failed.", { code: error?.message, market: lead.market_key, submissionId });
      return jsonResponse({ ok: false, message: `Please try again or call or text ${lead.market_key === "tn_nashville" ? "629-260-7369" : "855-51-ATTIC"}.` }, 503);
    }
  }
  const guardedGoogle = guardedGoogleLead(lead);
  const kcNonpaidWebsite = lead.market_key === "mo_kc" && lead.source_key === "website";

  const reservationPromise = Promise.resolve().then(() =>
    reserveFormTransaction(env.ANGI_ROUTER_DB, submissionId, lead.market_key));
  const reserved = await optionalFormTracking(env, lead, "reserve", () => reservationPromise,
    { failOpen: !guardedGoogle });
  const reservation = reserved.ok ? reserved.value : null;
  if (reservation?.state === "completed" && reservation.jobber_request_id) {
    let nonpaidSourceConfirmed = false;
    if (!guardedGoogle && ['mo_kc', 'mo_stl'].includes(lead.market_key)) {
      try {
        if (await readGoogleSourceProof(env.ANGI_ROUTER_DB, submissionId, lead.market_key)) {
          throw new Error('google_source_chain_unconfirmed');
        }
      } catch {
        return jsonResponse({ ok: false,
          message: 'This form submission needs review before retrying.',
          details: { code: 'google_source_chain_unconfirmed' } }, 503);
      }
    }
    if (guardedGoogle) {
      try {
        const evidence = googleSourceEvidence(lead, buildAttribution(payload || {}),
          verifiedGoogleSignals(payload || {}, lead));
        const proof = await readGoogleSourceProof(env.ANGI_ROUTER_DB, submissionId, lead.market_key);
        const { readWebsiteAcknowledgementSource } = await import('../../server/acknowledgement-source.js');
        const receipt = await readWebsiteAcknowledgementSource(env,
          reservation.jobber_account_id, reservation.jobber_request_id);
        if (proof?.state !== 'completed'
          || proof.account_id !== reservation.jobber_account_id
          || proof.evidence_json !== evidence
          || proof.jobber_request_id !== reservation.jobber_request_id
          || proof.jobber_client_id !== reservation.jobber_client_id
          || receipt?.account_id !== proof.account_id
          || receipt?.market_key !== lead.market_key
          || receipt?.source_lead_id !== `website:${submissionId.toLowerCase()}`
          || receipt.client_id !== reservation.jobber_client_id) throw new Error('google_source_chain_unconfirmed');
      } catch {
        return jsonResponse({ ok: false,
          message: 'This form submission needs review before retrying.',
          details: { code: 'google_source_chain_unconfirmed' } }, 503);
      }
    } else if (kcNonpaidWebsite) {
      // A duplicate may complete a prior pre-write attestation, but must not
      // create one after the Request already exists.
      try {
        if (await readGoogleSourceProof(env.ANGI_ROUTER_DB, submissionId)) {
          throw new Error("kc_source_conflict");
        }
        const stored = await readKcNonpaidSource(env.ANGI_ROUTER_DB, submissionId);
        if (!stored || stored.source_key !== "website" || stored.source_label !== "Organic Online"
          || stored.source_detail !== lead.source_detail
          || stored.source_reason !== lead.source_reason
          || stored.account_id !== reservation.jobber_account_id) {
          throw new Error("kc_nonpaid_source_conflict");
        }
        lead.submitted_at = stored.source_created_at;
        const linkedJobber = { account_id: reservation.jobber_account_id,
          market_key: "mo_kc", request_id: reservation.jobber_request_id,
          client_id: reservation.jobber_client_id };
        const attestation = stored.state === "prepared" && env.ACKNOWLEDGEMENT_SOURCE_ENABLED === "true"
          ? await completeKcNonpaidSource(env.ANGI_ROUTER_DB, lead, linkedJobber) : stored;
        const receipt = env.ACKNOWLEDGEMENT_SOURCE_ENABLED === "true"
          ? await (await import('../../server/acknowledgement-source.js'))
            .readWebsiteAcknowledgementSource(env, reservation.jobber_account_id, reservation.jobber_request_id)
          : null;
        nonpaidSourceConfirmed = attestation.state === "completed"
          && attestation.jobber_request_id === reservation.jobber_request_id
          && attestation.jobber_client_id === reservation.jobber_client_id
          && receipt?.account_id === reservation.jobber_account_id
          && receipt?.request_id === reservation.jobber_request_id
          && receipt?.market_key === "mo_kc"
          && receipt?.client_id === reservation.jobber_client_id
          && receipt?.source_kind === "website"
          && receipt?.source_lead_id === `website:${submissionId.toLowerCase()}`
          && receipt?.source_created_at === attestation.source_created_at;
        if (!nonpaidSourceConfirmed && env.ACKNOWLEDGEMENT_SOURCE_ENABLED === "true") {
          throw new Error("kc_nonpaid_source_chain_unconfirmed");
        }
      } catch {
        console.error("KC non-paid duplicate source chain needs reconciliation", {
          submissionId, jobberRequestId: reservation.jobber_request_id,
        });
        return jsonResponse({ ok: false,
          message: "This form submission needs review before retrying.",
          details: { code: "kc_nonpaid_source_chain_unconfirmed" } }, 503);
      }
    }
    await clearWebsiteLeadFailureAfterSuccess(env, lead, {
      request_id: reservation.jobber_request_id,
    });
    return jsonResponse({
      ok: true,
      duplicate: true,
      transaction_id: reservation.transaction_id,
      transaction_confirmed: true,
      ...(guardedGoogle ? { source_proof_confirmed: true } : {}),
      ...(kcNonpaidWebsite ? { nonpaid_source_confirmed: nonpaidSourceConfirmed } : {}),
      conversion_state: reservation.conversion_state,
      jobber: {
        request_id: reservation.jobber_request_id,
        client_id: reservation.jobber_client_id,
        account_id: reservation.jobber_account_id,
        market_key: reservation.market_key,
      },
    });
  }
  // If a previous delivery is uncertain, create the Request on retry and
  // retain both attempts for reconciliation; never reject a real lead.
  const reconciliationReason = !guardedGoogle && reservation && (!reservation.claimed || reservation.state !== "processing")
    ? `${reservation.state || "unknown"}_retry`
    : null;
  const retryAttemptId = reconciliationReason ? crypto.randomUUID() : null;
  if (reconciliationReason) {
    await optionalFormTracking(env, lead, "flag_reconciliation", () =>
      flagFormTransactionForReconciliation(env.ANGI_ROUTER_DB, submissionId, reconciliationReason));
  }

  let jobberWriteAttempted = false;
  let partialJobber = null;
  let jobber;
  let nonpaidPreparationPromise = null;
  let nonpaidPreparation = null;
  try {
    if (guardedGoogle) {
      // A paid KC or STL form requires one claimed UUID and an immutable copy of the
      // server-validated click/touch evidence before either Jobber app can write.
      if (!reservation?.claimed || reservation.state !== 'processing') {
        throw new LeadSubmissionError('This form submission needs review before retrying.', 503,
          { code: 'google_form_transaction_unavailable' });
      }
      if (env.ACKNOWLEDGEMENT_SOURCE_ENABLED !== 'true') {
        throw new LeadSubmissionError('Website source confirmation is unavailable.', 503,
          { code: 'google_form_receipt_disabled' });
      }
      const evidence = googleSourceEvidence(lead, buildAttribution(payload || {}),
        verifiedGoogleSignals(payload || {}, lead));
      await prepareGoogleSourceProof(env.ANGI_ROUTER_DB, lead, evidence);
    } else if (kcNonpaidWebsite) {
      // Persist the server's non-paid decision before creating a Request.
      // Absence of a Google proof alone never establishes an organic source.
      nonpaidPreparationPromise = Promise.resolve().then(() =>
        prepareKcNonpaidSource(env.ANGI_ROUTER_DB, lead));
      nonpaidPreparation = await optionalFormTracking(env, lead, "prepare_kc_nonpaid_source",
        () => nonpaidPreparationPromise, { failOpen: false });
      if (!nonpaidPreparation.ok) {
        throw new LeadSubmissionError("This form submission needs review before retrying.", 503,
          { code: "kc_nonpaid_source_unavailable" });
      }
      lead.submitted_at = nonpaidPreparation.value.source_created_at;
    }
    jobber = await submitLeadToJobber(env, lead, {
      beforeWriteAttempt: async ({ route, fallbackReason }) => {
        if (guardedGoogle) await beginGoogleSourceWrite(env.ANGI_ROUTER_DB,
          submissionId, route.sourceKey, fallbackReason, lead.market_key);
        if (!guardedGoogle && lead.market_key === 'mo_stl') {
          // A prior paid attempt can leave its proof prepared after the form
          // reservation is released. Check every nonpaid STL write, including
          // a fresh reservation for the same UUID, and fail closed on D1 errors.
          let paidProof;
          try {
            paidProof = await readGoogleSourceProof(env.ANGI_ROUTER_DB, submissionId, lead.market_key);
          } catch {
            throw new LeadSubmissionError('This form submission needs review before retrying.', 503,
              { code: 'google_source_proof_unavailable' });
          }
          if (paidProof) {
            throw new LeadSubmissionError('This form submission needs review before retrying.', 503,
              { code: 'google_source_chain_unconfirmed' });
          }
          // A concurrent paid attempt may not have prepared its proof yet.
          // A known in-flight or uncertain UUID must never start a second STL
          // write. Preserve legacy fail-open only when reservation D1 failed;
          // that outage path cannot prove a complete UUID fence.
          if (reserved.ok && (!reservation?.claimed || reservation.state !== 'processing')) {
            throw new LeadSubmissionError('This form submission needs review before retrying.', 503,
              { code: 'stl_form_transaction_unavailable' });
          }
        }
      },
      onWriteAttempt: () => { jobberWriteAttempted = true; },
      onClientCreated: client => { partialJobber = client; },
    });
  } catch (error) {
    if (reservation?.claimed && reservation.state === "processing") {
      await optionalFormTracking(env, lead, "recover_failed_jobber_intake", () =>
        jobberWriteAttempted
          ? markFormDeliveryUncertain(env.ANGI_ROUTER_DB, submissionId, partialJobber)
          : releaseUnstartedFormTransaction(env.ANGI_ROUTER_DB, submissionId));
    } else if (reserved.timedOut) {
      repairLateFormReservation(context, env, lead, reservationPromise, {
        jobberWriteAttempted, partialJobber,
      });
    }
    await Promise.allSettled([
      (async () => {
        try {
          const queued = await withLeadRecoveryDeadline(env, () =>
            recordWebsiteLeadIntakeFailure(env, lead, error));
          if (!queued) console.error("Website lead recovery queue did not accept the failed intake", {
            submissionId: lead.submission_id, market: lead.market_key, code: "lead_recovery_queue_unavailable",
          });
        } catch (queueError) {
          console.error("Website lead recovery queue write failed", {
            submissionId: lead.submission_id,
            market: lead.market_key,
            code: queueError?.message === "lead_recovery_timeout" ? "timeout" : "lead_recovery_queue_failed",
          });
        }
      })(),
      (async () => {
        try {
          const alerted = await withLeadRecoveryDeadline(env, () =>
            notifyWebsiteLeadIntakeFailure(env, lead, error));
          if (!alerted) console.error("Website lead failure alert was unavailable", {
            submissionId: lead.submission_id, market: lead.market_key, code: "lead_failure_alert_unavailable",
          });
        } catch (alertError) {
          console.error("Website lead failure alert delivery failed", {
            submissionId: lead.submission_id,
            market: lead.market_key,
            code: alertError?.message === "lead_recovery_timeout" ? "timeout" : "lead_failure_alert_failed",
          });
        }
      })(),
    ]);
    console.error("Jobber lead intake failed", {
      submissionId: lead.submission_id,
      market: lead.market_key,
      status: Number.isFinite(Number(error?.status)) ? Number(error.status) : 500,
      code: error?.details?.code || error?.code || "jobber_lead_intake_failed",
    });
    if (error?.message === "kc_source_conflict") {
      return jsonResponse({ ok: false,
        message: "This form submission needs review before retrying.",
        details: { code: "kc_source_conflict" } }, 503);
    }
    if (error instanceof LeadSubmissionError) {
      return jsonResponse({
        ok: false,
        message: error.message,
        details: error.details,
      }, error.status);
    }

    return jsonResponse({
      ok: false,
      message: "Unexpected lead routing error.",
    }, 500);
  }

  let transactionConfirmed = false;
  let sourceProofConfirmed = !guardedGoogle;
  let receiptConfirmed = false;
  if (guardedGoogle) {
    try {
      await completeGoogleSourceProof(env.ANGI_ROUTER_DB, lead, jobber);
      sourceProofConfirmed = true;
    } catch {
      console.error('Google website source proof needs reconciliation after Jobber succeeded', {
        submissionId, jobberRequestId: jobber.request_id, code: 'google_source_link_unconfirmed',
      });
    }
  } else if (kcNonpaidWebsite && nonpaidPreparation?.ok) {
    const completed = await optionalFormTracking(env, lead, "complete_kc_nonpaid_source", () =>
      completeKcNonpaidSource(env.ANGI_ROUTER_DB, lead, jobber));
    if (!completed.ok) {
      console.error("KC non-paid source attestation needs reconciliation", {
        submissionId, jobberRequestId: jobber.request_id,
      });
    }
  }
  if (env.ACKNOWLEDGEMENT_SOURCE_ENABLED === 'true') {
    // The normal form path remains bounded and fail-open after a Request.
    // Paid KC and STL forms confirm the exact Request/client receipt before declaring
    // their source chain complete; a failure cannot trigger a second write.
    try {
      const proof = await import('../../server/acknowledgement-source.js');
      if (guardedGoogle) {
        await proof.recordWebsiteAcknowledgementSource(env, lead, jobber);
        receiptConfirmed = true;
      } else await proof.recordWebsiteAcknowledgementSourceSafely(
        env, lead, jobber, console, context.waitUntil?.bind(context));
    } catch {
      console.error('Website acknowledgement proof hook unavailable after Jobber succeeded.', {
        submissionId, jobberRequestId: jobber.request_id,
      });
    }
  }

  if (reservation?.claimed && reservation.state === "processing") {
    const completed = await optionalFormTracking(env, lead, "complete", () =>
      completeFormTransaction(env.ANGI_ROUTER_DB, submissionId, jobber));
    transactionConfirmed = completed.ok
      && completed.value?.state === "completed"
      && completed.value?.transaction_id === submissionId
      && completed.value?.jobber_request_id === jobber.request_id;
    if (!transactionConfirmed) {
      await optionalFormTracking(env, lead, "mark_delivery_uncertain", () =>
        markFormDeliveryUncertain(env.ANGI_ROUTER_DB, submissionId, jobber));
    }
  } else if (reconciliationReason) {
    await optionalFormTracking(env, lead, "record_reconciliation_attempt", () =>
      recordFormReconciliationAttempt(env.ANGI_ROUTER_DB, {
        attemptId: retryAttemptId, submissionId, marketKey: lead.market_key,
        reason: reconciliationReason, jobber,
      }));
  } else {
    console.error("Website form Request needs transaction-ledger recovery", {
      submissionId, market: lead.market_key, jobberRequestId: jobber.request_id,
      code: "reservation_unavailable_jobber_succeeded",
    });
    if (kcNonpaidWebsite) {
      await optionalFormTracking(env, lead, "record_kc_nonpaid_reservation_gap", () =>
        recordFormReconciliationAttempt(env.ANGI_ROUTER_DB, {
          attemptId: crypto.randomUUID(), submissionId, marketKey: lead.market_key,
          reason: "kc_nonpaid_reservation_unavailable", jobber,
        }));
    }
    if (reserved.timedOut) {
      repairLateFormReservation(context, env, lead, reservationPromise, { jobber });
    }
  }

  const paidSourceChainConfirmed = sourceProofConfirmed && receiptConfirmed && transactionConfirmed;
  if (!guardedGoogle || paidSourceChainConfirmed) {
    await clearWebsiteLeadFailureAfterSuccess(env, lead, jobber);
  } else {
    console.error('Paid form Request exists but source chain needs reconciliation', {
      submissionId, jobberRequestId: jobber.request_id,
      sourceProofConfirmed, receiptConfirmed,
    });
  }
  // Optional downstream attribution must not turn a created Jobber Request
  // into a customer-facing failure or cause the browser to retry intake.
  const [ghlResult, fieldflowResult] = await Promise.allSettled([
    Promise.resolve().then(() => submitLeadToGhl(env, buildGhlLead(payload, lead, jobber))),
    guardedGoogle && !paidSourceChainConfirmed
      ? Promise.resolve({ ok: false, reason: 'google_source_chain_unconfirmed' })
      : import("../../server/fieldflow-attribution.js").then(({
        buildWebsiteAttribution, submitFieldflowAttribution,
      }) => submitFieldflowAttribution(
        env, lead.market_key, buildWebsiteAttribution(payload, lead, jobber),
      )),
  ]);
  const ghl = ghlResult.status === "fulfilled" ? ghlResult.value : { ok: false, reason: "delivery_exception" };
  const fieldflow = fieldflowResult.status === "fulfilled" ? fieldflowResult.value : { ok: false, reason: "delivery_exception" };
  if (!ghl?.ok) {
    console.error("HighLevel lead delivery failed after Jobber succeeded.", {
      submissionId, market: lead.market_key, attempts: ghl?.attempts,
      status: ghl?.status, reason: ghl?.reason,
    });
  }
  if (!fieldflow?.ok) {
    console.error("Fieldflow attribution delivery failed after Jobber succeeded.", {
      submissionId, market: lead.market_key, attempts: fieldflow?.attempts,
      status: fieldflow?.status, reason: fieldflow?.reason,
    });
  }

  return jsonResponse({
    ok: true,
    transaction_id: submissionId,
    transaction_confirmed: transactionConfirmed,
    ...(guardedGoogle ? { source_proof_confirmed: paidSourceChainConfirmed } : {}),
    conversion_state: "not_confirmed",
    message: ghl?.ok ? "Lead sent to Jobber and HighLevel." : "Lead sent to Jobber.",
    jobber,
    ghl,
    fieldflow,
  });
}

export const _private = {
  LeadSubmissionError,
  MARKET_ROUTES,
  buildLead,
  shortAdMarketFor,
  shortAdNeedFor,
  classifyWebsiteLeadSource,
  hasFreshAttribution,
  isGoogleSearchHost,
  aiReferrerEngine,
  normalizeSelfReportedSource,
  normalizeSelfReportedSourceDetail,
  inferMarket,
  validateLead,
  buildClientInput,
  buildRequestInput,
  buildRequestInstructions,
  buildGhlLead,
  refreshJobberAccessToken,
  fenceJobberAccessToken,
  markJobberAuthorizationBroken,
  jobberGraphqlWithAuthorizationRecovery,
  jobberMutationWithAuthorizationRecovery,
  recordWebsiteLeadIntakeFailure,
  buildWebsiteLeadIntakeFailureAlert,
  notifyWebsiteLeadIntakeFailure,
  jobberGraphql,
  createJobberClient,
  createJobberRequest,
  resolveLeadJobberRoute,
  submitLeadToJobber,
  submitLeadToGhl,
};
