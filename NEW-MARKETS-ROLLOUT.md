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
  and national number `855-51-ATTIC` (`+18555128842`).
- Navigation, the locations directory, organization coverage metadata,
  sitemap, and `llms.txt` include both markets.
- Existing market phone numbers, reviews, service copy, and Jobber routing
  remain intact. Historical copy tests reverse only the exact new discovery
  additions before checking their original protected bytes.
- The SEO generator reapplies the discovery changes. The two new hubs are
  authored source HTML and are copied by the public build allowlist.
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
Google authorization and receiver deployment are pending. Google's consent
requests access to all Sheets; this code opens only the fixed lead sheet.
Do not authorize that new access without the user's confirmation.

## Before production launch

1. Receive the user's actual Nashville and Denver phone numbers and final
   service-area details. Update their HTML, structured metadata, and
   `src/site-interactions.js` contact map.
2. With confirmed Google authorization, run `setupIntake`, deploy the Apps
   Script receiver as the owner, and configure its authenticated endpoint.
   The shared secret stays in Script Properties and Cloudflare secrets,
   never in browser source or Git.
3. Set production `NEW_MARKET_SHEETS_WEBHOOK_URL` and
   `NEW_MARKET_SHEETS_WEBHOOK_SECRET`. Test one clearly labeled synthetic
   submission per market and a same-UUID retry. Verify one row per ID and
   no Jobber writes. Delete only those test rows after verification.
4. Rebuild, update exact candidate hashes in the reviewed-change manifest,
   run the full suite and real-browser harness, and rerun the online
   production deployment-ID guard. Rebaseline if production has changed.
5. Obtain final launch approval and deploy from the canonical branch.
   Rebaseline the canonical branch to the new serving deployment as
   required by `LIVE-SITE-BASELINE.md`.

The draft is not approved for production. Preview environments retain
`EXTERNAL_API_WRITES_ENABLED=false` and have no production database bindings.
