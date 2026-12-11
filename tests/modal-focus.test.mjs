import { preNewMarketHtml } from './asset-delivery-helpers.mjs';
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { assetDelivery } from "../scripts/asset-delivery.mjs";
import { synchronizationFiles } from "./live-backend-parity.mjs";
import { preGoogleReviewFactsHtml, preLocalBusinessFactsHtml, preMarketFaqHtml, preTownFaqHtml } from "./asset-delivery-helpers.mjs";
import { beforeHomepageCleanup } from "./homepage-cleanup-helpers.mjs";

const root = new URL("../", import.meta.url);
const parent = "6295efbc4fdc09a7770fdfdbb793e569757a02ab";
const git = (...args) => execFileSync("git", args, { cwd: root, maxBuffer: 64 * 1024 * 1024 });
const read = file => { const bytes=readFileSync(new URL(file, root)); return file.endsWith(".html") || file === "sitemap.xml" ? Buffer.from(preNewMarketHtml(bytes.toString(), file)) : bytes; };
const before = file => git("show", `${parent}:${file}`);
const modalRelease = "0ebc4ec";
const released = file => git("show", `${modalRelease}:${file}`);
const old = JSON.parse(before("scripts/asset-delivery-manifest.json"));
const releasedManifest = JSON.parse(released("scripts/asset-delivery-manifest.json"));
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const support = ["_headers", "scripts/asset-delivery-manifest.json", "scripts/build-pages-output.mjs", "tests/asset-delivery.test.mjs", "tests/protected-guide-header.test.mjs", "tests/pages-deployment-hardening.test.mjs", "tests/mobile-header.test.mjs"];

test("modal child changes exactly one src value per approved page, including five protected guides", () => {
  assert.equal(assetDelivery.modalFocus.parentCommit, parent);
  assert.equal(assetDelivery.modalFocus.previousAsset, old.js.to);
  assert.deepEqual(assetDelivery.htmlReferenceChangesOnly, old.htmlReferenceChangesOnly);
  for (const file of old.htmlReferenceChangesOnly) {
    const previous = before(file).toString(), current = beforeHomepageCleanup(preLocalBusinessFactsHtml(preGoogleReviewFactsHtml(preMarketFaqHtml(preTownFaqHtml(read(file).toString(), file), file), file), file), file);
    assert.equal(previous.split(old.js.to).length, 2, file);
    assert.equal(current.split(assetDelivery.js.to).length, 2, file);
    assert.equal(current.replace(assetDelivery.js.to, old.js.to), previous, file);
  }
  for (const file of Object.keys(old.protectedHashes)) {
    assert.equal(sha(read(file)), assetDelivery.protectedReferenceException.currentHashes[file]);
    assert.notEqual(sha(read(file)), old.protectedReferenceException.currentHashes[file]);
  }
});

test("the historical modal release changed no unrelated source", () => {
  const allowed = new Set([...synchronizationFiles, ...old.htmlReferenceChangesOnly, ...support, "tests/asset-delivery-helpers.mjs", "tests/four-guide-ai-authority-cluster.test.mjs"]);
  const tracked = git("ls-tree", "-r", "--name-only", parent).toString().trim().split("\n");
  for (const file of tracked.filter(file => !allowed.has(file))) assert.deepEqual(released(file), before(file), file);
  const expected = {...old, js: {...old.js, to: releasedManifest.js.to}, assets: {...old.assets, [releasedManifest.js.to]: sha(released(releasedManifest.js.to))}, modalFocus: {parentCommit: parent, previousAsset: old.js.to}, protectedReferenceException: {...old.protectedReferenceException, currentHashes: releasedManifest.protectedReferenceException.currentHashes}};
  assert.deepEqual(releasedManifest, expected);
  assert.equal(released("_headers").toString(), before("_headers").toString() + `\n/${releasedManifest.js.to}\n  Cache-Control: public, max-age=31536000, immutable\n`);
  assert.equal(released("scripts/build-pages-output.mjs").toString(), before("scripts/build-pages-output.mjs").toString().replace(`  "${old.js.to}",`, `  "${old.js.to}",\n  "${releasedManifest.js.to}",`));
});

test("the historical modal asset changed only interaction, not form analytics or submission", () => {
  const previous = before(old.js.to).toString(), current = released(releasedManifest.js.to).toString();
  const start = previous.indexOf("function openModal()"), end = previous.indexOf("function getLeadThankYouModal()");
  const newStart = current.indexOf("let modalInteractionState = null;"), newEnd = current.indexOf("function getLeadThankYouModal()");
  assert.ok(start > 0 && end > start && newStart > 0 && newEnd > newStart);
  assert.equal(current.slice(0, newStart), previous.slice(0, start));
  assert.equal(current.slice(newEnd), previous.slice(end));
  const interaction = current.slice(newStart, newEnd);
  for (const name of ["track", "gtag", "dataLayer", "fetch", "submitLead", "sendBeacon"]) assert.doesNotMatch(interaction, new RegExp(`\\b${name}\\b`));
  assert.match(interaction, /document\.removeEventListener\("focusin", containModalFocus\)/);
  assert.match(interaction, /document\.removeEventListener\("keydown", containModalTab\)/);
});
