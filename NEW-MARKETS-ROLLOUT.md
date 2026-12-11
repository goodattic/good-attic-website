# Nashville and Denver draft

The draft starts at canonical branch commit `4369e66c275c1378364c820b8ae105a1036ac455`.
On December 11, 2026, the read-only Cloudflare API identified serving production
deployment `902804b6-ebd5-48e5-9d6c-a518ddd060e7`, uploaded from clean commit
`fdceda88355138829de9fd7d11bcc941299ba47d` on October 19. The newer record
`165fbc96-9261-4a1c-93f4-e54d413769d6` was never started and was not serving.
The original build passed its frozen baseline guard (330 build files and
104 runtime files). All 328 public files matched SHA-256 after removing only
Cloudflare's injected analytics script from HTML responses. The frozen
production baseline remains unchanged.

## Draft contents

- `/nashville-tn/` and `/denver-co/` use the existing design, quote form,
  Nashville number `629-260-7369` (`+16292607369`), and Denver
  number `719-627-3417` (`+17196273417`).
- Navigation, the locations directory, organization coverage metadata,
  sitemap, and `llms.txt` include both markets.
- Existing market phone numbers, reviews, service copy, and Jobber routing
  remain intact. Historical copy tests reverse only the exact new discovery
  additions before checking their original protected bytes.
- The normal build runs `scripts/generate-new-market-pages.mjs` from
  `content/new-markets/markets.json` and `suburbs.json`: two full hubs, ten local
  service pages, ten supporting guides, and eleven priority suburb pages. It preserves shared live components and adds
  contextual market/service links on existing discovery pages.
- Coverage follows the user-approved approximate one-hour driving boundary,
  with ten Nashville and twelve Denver communities listed. The sourced
  analysis and limits are in `docs/new-market-service-area-research.md`.
  Suburb pages cover Brentwood, Franklin, Nolensville, Belle Meade, Forest
  Hills, Oak Hill, Centennial, Highlands Ranch, Greenwood Village, Castle
  Pines, and Cherry Hills Village. They are linked from hubs, service pages,
  one another, and the sitemap. Lead-alert recipient is Patrick only (`patrick@goodattic.energy`). No local prices, guarantees, or offices are invented.
- New-market forms, including general forms with a TN or CO property state,
  use the Google Sheet destination. Established market page context retains
  precedence over a property state, matching existing routing behavior.
- A Sheet receipt is required before form success. The receiver checks a
  server-side shared secret, serializes writes, and deduplicates submission
  UUIDs. Missing or failed Sheet configuration returns an error and cannot
  fall through to Jobber. Existing Jobber transaction signals are skipped
  for accepted Sheet leads.

## Google destination

Sheet: https://docs.google.com/spreadsheets/d/1OYkOkR6CJtMdV2bSpXCAEAjEoxxJ_5Q4vDs6LCB49NE/edit

Tab: `Leads`. Columns A:U capture timestamp, market, contact information,
property, services, scheduling preferences, notes, source/UTM information,
click identifier, and submission UUID. Phone and ZIP are stored as text.
Inbound formula-like text is escaped.

Receiver project: https://script.google.com/home/projects/1GVQ0gbej3zNcDf0ebW6MJftgO3L_ZR0izARY16eU1lFGEo2Z7dzQqZve/edit

Reviewed receiver source: `scripts/new-market-sheets-receiver.gs`.
The user authorized Google access on December 11, 2026. Receiver version 1
is deployed at:
https://script.google.com/macros/s/AKfycbwe13OwzUD2BBTMitQlZMBNX1SNMN4pG4Dq50JAcNnrgWFIBPhkpi5gK5NoBMTKqlna/exec

The receiver runs as the owner and accepts writes only with the shared secret.
Both connection values are stored as production Cloudflare secrets. All prior
production variables and the full preview configuration were verified unchanged.
The serving production deployment remains `902804b6`. No website was redeployed.

The actual website handler, executed locally against the deployed Google
receiver, successfully delivered one synthetic inquiry per new market.
Same-UUID retries returned duplicate receipts and created no additional rows.
Invalid-secret requests were rejected. Sheet readback confirmed phone/ZIP text
types and formula-like notes stored as literal text. The two test entries were
then cleared and the empty sheet verified through the connector and browser.
Cloudflare-hosted form delivery still awaits the production website release;
preview form writes remain disabled.

## Before production launch

1. Both new numbers are confirmed: Nashville `629-260-7369`, Denver `719-627-3417`. Coverage was specified as roughly
   one hour driving from each city center; confirm edge addresses at booking. Update their HTML, structured metadata, and
   `src/site-interactions.js` contact map.
2. Google authorization, receiver deployment, and production connection
   secrets are already configured and verified. Keep the shared secret in
   Script Properties and Cloudflare secrets, never browser source or Git.
3. After the approved website release, repeat one synthetic submission per
   market through the deployed website and a same-UUID retry. Verify one row
   per ID and no Jobber writes, then clear only those test entries.
4. Rebuild, update exact candidate hashes in the reviewed-change manifest,
   run the full suite and real-browser harness, and rerun the online
   production deployment-ID guard. Rebaseline if production has changed.
5. Obtain final launch approval and deploy from the canonical branch.
   Rebaseline the canonical branch to the new serving deployment as
   required by `LIVE-SITE-BASELINE.md`.

The draft is not approved for production. Preview environments retain
`EXTERNAL_API_WRITES_ENABLED=false` and have no production database bindings.

## New market ad landing pages

Four ad-only pages are generated by `scripts/generate-new-market-ad-pages.mjs`
on the normal build: `/nashville-tn/lp/attic-insulation/`,
`/nashville-tn/lp/insulation-removal/`, `/denver-co/lp/attic-insulation/`,
and `/denver-co/lp/insulation-removal/`. The generator reuses the shipped
Kansas City ad layouts and assets without regenerating the six existing ad
pages. Nashville displays `629-260-7369`; Denver displays `719-627-3417`.

The short form collects name, phone, ZIP, selected services, and optional notes.
Only the four exact new ad paths plus the explicit `short_ad_landing` marker
join the existing six-path validation allowlist. Normal page forms retain
their full field requirements. New ad leads use the authenticated Google Sheet
receiver before any Jobber or old-market attribution writes. A confirmed
Sheet receipt is required before success. Address and email are not invented
for the shorter form; the team collects missing property details on follow-up.

Unknown or old-market `utm_location` values retain the correct new city in the
headline; no unreviewed city/ZIP targeting IDs are guessed. Google Ads local
call-conversion configuration awaits reviewed conversion destinations.
The usual confirmed website-form event is retained, and Sheet submissions
skip the Jobber ledger signal. Project photos are identified as examples from
established markets. No new local review count or same-day quote is claimed.

The ad pages have `noindex,nofollow` and are excluded from the sitemap and
organic navigation. No ad campaigns, budgets, or final URLs were activated.
Preview intake writes remain disabled. Browser evidence for all four pages,
plus old/unknown geo-ID fallbacks, is in
`release-evidence/new-market-lp-browser-results.json`; all requests in that
browser harness use local mock responses, not Google or Jobber writes.

## Patrick-only lead alerts and Nashville phone update

The user supplied Nashville number `629-260-7369` on December 11 and selected
Patrick as the sole recipient of new-market alerts. The verified account is
`patrick@goodattic.energy`. The preview updates Nashville call/text links,
structured contact metadata, discovery cards, ad pages, and browser context.
Denver and all three established market numbers retain their prior values.

The revised receiver adds `Alert status` in column V, accepts the four exact
short ad paths only with the explicit short-form marker, and keeps the full
address/email requirement for standard forms. Missing short-form details are
stored blank. It emails Patrick only after storing the lead, records sent
status, and retries pending alerts every five minutes (at most 25 attempts
per run). A duplicate submission does not create another row or resend an
already-marked sent alert. Email send and status persistence cannot be an
atomic transaction, so rare ambiguous email failures may produce a repeat
notification. Storage acknowledgement does not depend on email availability.

Google requests additional permission to send email and run unattended. The
updated code is prepared; authorization and receiver deployment status are
recorded separately in release evidence once completed. Preview form writes
remain disabled and production website release remains unapproved.

## Approved activation and Denver phone update

On December 11 the user explicitly approved Google's additional email and
unattended-execution permissions, activation of Patrick-only alerts, and a
test email. `setupAlerts` completed successfully, the time-based
`retryLeadAlerts` trigger is installed, and receiver version 2 was deployed
under the existing authenticated endpoint. Recipient, execution identity,
sharing setting, and shared secret were not expanded to any other recipient.
The editor source hash matches the reviewed receiver source exactly:
`f0b897aed24c982db541502e91e763fc82db082cf453ed36bb1d35c06ab8dcd2`.

The test email, “Good Attic - Lead alert setup test,” was delivered to
`patrick@goodattic.energy` with no CC/BCC recipients and was verified in the
connected inbox. Column V is `Alert status`; the original A:U headers are
unchanged. No synthetic lead rows were left in the sheet.

The user also supplied Denver number `719-627-3417`. Its preview call/text
links, contact metadata, discovery cards, ad pages, and browser context use
that number. Nashville retains `629-260-7369`, and all three established
market numbers remain intact. The website remains preview-only with
external form writes disabled; no production website or ad campaigns were
released. The alert receiver is ready for the eventual approved launch.
