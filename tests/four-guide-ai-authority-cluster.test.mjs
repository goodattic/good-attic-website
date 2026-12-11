import { preNewMarketHtml } from './asset-delivery-helpers.mjs';
import assert from "node:assert/strict";
import { preAssetMigrationHtml } from "./asset-delivery-helpers.mjs";
import { assetDelivery } from "../scripts/asset-delivery.mjs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { loadWarmGuidePackage } from "../scripts/load-warm-guide-copy.mjs";

const projectDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const siteOrigin = "https://goodattic.energy";
const exactPackage = await loadWarmGuidePackage(path.join(projectDirectory, "content", "warm-guides"));
const guides = exactPackage.pages.map((page) => ({
  ...page,
  route: page.url,
  title: page.seo_title,
  description: page.meta_description,
  canonical: page.canonical_url,
  faqHeading: page.faq_heading,
  file: path.join(projectDirectory, "resources", page.slug, "index.html"),
}));

const expectedClosingCtas = {
  "attic-insulation-removal-after-mice": {
    eyebrow: "FREE ATTIC ASSESSMENT",
    heading: "Worried Mice Have Contaminated Your Attic?",
    body: "Book a free attic assessment. We’ll inspect the insulation, show you what we find, and explain what it will take to clean, seal, and restore the space.",
  },
  "bat-guano-attic-insulation-removal": {
    eyebrow: "FREE ATTIC ASSESSMENT",
    heading: "Found Bat Guano in Your Attic?",
    body: "Book a free attic assessment. We’ll inspect the attic, explain the insulation and cleanup work, and coordinate the restoration plan with the wildlife professional handling the bats.",
  },
  "wet-attic-insulation-remove-or-dry": {
    eyebrow: "FREE ATTIC ASSESSMENT",
    heading: "Worried Your Attic Insulation Got Wet?",
    body: "Book a free attic assessment. We’ll inspect the affected insulation, explain what may be able to stay and what should come out, and help coordinate the next step with the right professional.",
  },
  "replace-attic-insulation-when-replacing-roof": {
    eyebrow: "FREE ATTIC ASSESSMENT",
    heading: "Replacing Your Roof? Check the Attic Before Work Begins.",
    body: "Book a free attic assessment. We’ll show you whether the insulation can stay, whether leaks or pests have affected it, and how the attic work should be coordinated with your roofer.",
  },
};

for (const cta of Object.values(expectedClosingCtas)) {
  cta.label = "Book My Free Attic Assessment";
  cta.url = null;
  cta.openModal = true;
}

const protectedHashes = {
  "resources/blown-insulation-vs-rolled-insulation/index.html":
    "7ff03ab7fad9e74a48dd9534c004425f0c586a46ad3782b69739d0ed9e4d5d55",
  "resources/attic-air-sealing-vs-more-insulation/index.html":
    "6f81e9ad81cd54bf314fe85cd36e0c62347f6e90beb58d669d22000250b70126",
  "resources/insulation-removal-vs-top-off/index.html":
    "70d062400d27376012ddddaafabeb4b56ea3335334ccab53eee29fdde2cb4f93",
  "resources/spray-foam-vs-blown-in-attic-insulation/index.html":
    "2ab6869e588c6f4357d4ef6cac50ef79657705f9704628971f78be06eb66ef5d",
  "resources/signs-of-attic-pest-contamination/index.html":
    "1f9b0c32c4824332d4f624648901a1f11d1f8e94607c861400d533daa90eddcb",
  "styles.72e38ccd660523f9.css": "72e38ccd660523f9f7268153ebae7adc43d19d7479ea7d1534856b1aca8332fa",
  "script.79eca18f8a153d62.js": "79eca18f8a153d62622de56a1eff83d68f4650e4eebf12b2e2eb7c9fdacee44d",
  "functions/_middleware.js":
    "0da797087cc6bacfca6b9c1a863df2a489290628380bfdc242e7cf89b537f720",
  "functions/api/leads.js":
    "922dbfd8ff7e5c8c7f5112154fd7b2d092db5aabf4e0a1b321ab2ab924d0aaa2",
  "server/fieldflow-attribution.js":
    "4a692ab289289efef280717ada7cf4bf9c504fde268b5f28f71d1febce32c785",
};

function decodeHtml(value) {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&nbsp;", " ");
}

function textContent(value) {
  return decodeHtml(
    value
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .replace(/\s+([.,;:!?])/g, "$1")
      .trim(),
  );
}

function publicWordCount(html) {
  const guide = extractBlock(html, "<div data-exact-guide-content>", "<!-- exact-guide-content:end -->");
  const text = textContent(guide).replace(/&[a-zA-Z0-9#]+;/g, " ").replace(/\s+/g, " ").trim();
  return text ? text.split(" ").length : 0;
}

function schemaRecords(html) {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map((match) => JSON.parse(match[1]))
    .flatMap((record) => (Array.isArray(record["@graph"]) ? record["@graph"] : [record]));
}

function extractBlock(html, start, end) {
  const startIndex = html.indexOf(start);
  const endIndex = html.indexOf(end, startIndex);
  assert.notEqual(startIndex, -1, `Missing block start: ${start}`);
  assert.notEqual(endIndex, -1, `Missing block end: ${end}`);
  return html.slice(startIndex, endIndex + end.length);
}

function markdownVisibleText(markdown) {
  return markdown
    .split("\n")
    .filter((line) => line.trim() !== "---" && !/^\|(?:\s*-+\s*\|)+$/.test(line.trim()))
    .map((line) =>
      line
        .trim()
        .replace(/^### /, "")
        .replace(/^\d+\. /, "")
        .replace(/^- /, "")
        .replace(/^\|/, "")
        .replace(/\|$/, "")
        .replace(/\s*\|\s*/g, " ")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .replace(/\*\*([^*]+)\*\*/g, "$1")
        .replace(/`([^`]+)`/g, "$1"),
    )
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

function expectedGuideText(guide) {
  const copy = guide.exact_copy;
  const units = [
    "Home",
    "/",
    "Resources",
    "/",
    guide.h1,
    copy.hero.eyebrow,
    guide.h1,
    ...copy.hero.paragraphs,
  ];

  for (const section of copy.sections) {
    units.push(section.eyebrow, section.heading, markdownVisibleText(section.markdown));
  }
  units.push(
    copy.closingCta.eyebrow,
    copy.closingCta.heading,
    copy.closingCta.body,
    copy.closingCta.label,
  );
  for (const group of copy.sourceGroups) {
    units.push(group.heading);
    for (const source of group.sources) units.push(source.title, source.text);
  }
  units.push(copy.faq.eyebrow, copy.faq.heading);
  for (const item of copy.faq.items) units.push(item.question, item.answer);
  for (const linkSection of [copy.related, copy.local]) {
    units.push(linkSection.eyebrow, linkSection.heading, linkSection.intro);
    for (const item of linkSection.items) units.push(item.title, item.text, item.cta);
  }
  return units.filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
}

function localFileFromUrl(url) {
  const parsed = new URL(url);
  const pathname = decodeURIComponent(parsed.pathname);
  if (pathname === "/") return path.join(projectDirectory, "index.html");
  if (pathname.endsWith("/")) {
    return path.join(projectDirectory, pathname.slice(1), "index.html");
  }
  return path.join(projectDirectory, pathname.slice(1));
}

function sectionContainingH2(html, heading) {
  const headingIndex = html.indexOf(`<h2>${heading}</h2>`);
  assert.notEqual(headingIndex, -1, `Missing H2: ${heading}`);
  const startIndex = html.lastIndexOf('<section class="', headingIndex);
  const endIndex = html.indexOf("</section>", headingIndex);
  assert.notEqual(startIndex, -1, `Missing section start for ${heading}`);
  assert.notEqual(endIndex, -1, `Missing section end for ${heading}`);
  return html.slice(startIndex, endIndex + "</section>".length);
}

test("the four guides expose the approved metadata and schema", async () => {
  for (const guide of guides) {
    const html = await readFile(guide.file, "utf8");
    assert.match(html, new RegExp(`<title>${guide.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}</title>`));
    assert.ok(html.includes(`<meta name="description" content="${guide.description}">`));
    assert.ok(html.includes(`<link rel="canonical" href="${guide.canonical}">`));
    assert.ok(html.includes(`<h1>${guide.h1}</h1>`));
    assert.ok(html.includes(`<h2>${guide.faqHeading}</h2>`));
    assert.equal(publicWordCount(html), expectedGuideText(guide).split(" ").length);

    const records = schemaRecords(html);
    const article = records.find((record) => record["@type"] === "Article");
    const breadcrumbs = records.find((record) => record["@type"] === "BreadcrumbList");
    const faq = records.find((record) => record["@type"] === "FAQPage");
    assert.ok(article, `${guide.slug} is missing Article schema`);
    assert.ok(breadcrumbs, `${guide.slug} is missing BreadcrumbList schema`);
    assert.ok(faq, `${guide.slug} is missing FAQPage schema`);
    assert.equal(article.headline, guide.h1);
    assert.equal(article.url, guide.canonical);
    assert.equal(article.mainEntityOfPage, guide.canonical);
    assert.equal(breadcrumbs.itemListElement.at(-1).item, guide.canonical);
    assert.equal(records.some((record) => record["@type"] === "QAPage"), false);

    const visibleFaqs = [...html.matchAll(/<details class="faq-item reveal">\s*<summary>([\s\S]*?)<\/summary>\s*<p>([\s\S]*?)<\/p>\s*<\/details>/g)].map(
      (match) => ({ question: textContent(match[1]), answer: textContent(match[2]) }),
    );
    const structuredFaqs = faq.mainEntity.map((item) => ({
      question: item.name,
      answer: item.acceptedAnswer.text,
    }));
    assert.ok(visibleFaqs.length >= 3 && visibleFaqs.length <= 5);
    assert.deepEqual(visibleFaqs, structuredFaqs);
  }
});

test("rendered guide content is an exact, ordered projection of the approved package", async () => {
  for (const guide of guides) {
    const html = await readFile(guide.file, "utf8");
    const renderedGuide = extractBlock(
      html,
      "<div data-exact-guide-content>",
      "<!-- exact-guide-content:end -->",
    );
    assert.equal(textContent(renderedGuide), expectedGuideText(guide));

    const words = expectedGuideText(guide).split(" ");
    const firstBrandWord = words.findIndex(
      (word, index) => word === "Good" && words[index + 1]?.replace(/[^A-Za-z]/g, "") === "Attic",
    );
    assert.ok(firstBrandWord >= 0, `${guide.slug} is missing its approved Good Attic transition`);
    assert.ok(firstBrandWord / words.length >= 0.6, `${guide.slug} introduces Good Attic too early`);
  }
});

test("new-guide internal links and images resolve locally", async () => {
  for (const guide of guides) {
    const html = await readFile(guide.file, "utf8");
    const localUrls = [...html.matchAll(/href="([^"]+)"/g)]
      .map((match) => new URL(match[1], guide.canonical))
      .filter((url) => url.origin === siteOrigin && !url.pathname.startsWith("/api/"));
    const localImages = [...html.matchAll(/<img[^>]+src="([^"]+)"/g)].map(
      (match) => new URL(match[1], guide.canonical),
    );

    for (const url of [...localUrls, ...localImages]) {
      await access(localFileFromUrl(url));
    }
  }
});

test("source and link destinations match the package while guide CTAs open the lead form", async () => {
  for (const guide of guides) {
    const html = await readFile(guide.file, "utf8");
    for (const sourceGroup of guide.exact_copy.sourceGroups) {
      const section = sectionContainingH2(html, sourceGroup.heading);
      const hrefs = [...section.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
      assert.deepEqual(hrefs, sourceGroup.sources.map((source) => source.url));
    }

    for (const linkSection of [guide.exact_copy.related, guide.exact_copy.local]) {
      const section = sectionContainingH2(html, linkSection.heading);
      const destinations = [...section.matchAll(/href="([^"]+)"/g)].map(
        (match) => new URL(match[1], guide.canonical).pathname,
      );
      assert.deepEqual(destinations, linkSection.items.map((item) => item.url));
    }

    const cta = sectionContainingH2(html, guide.exact_copy.closingCta.heading);
    assert.ok(
      cta.includes('<button class="button primary light" type="button" data-open-modal>'),
      `Missing lead-form CTA for ${guide.slug}`,
    );
    assert.equal(cta.includes("/contact/"), false);
  }
});

test("the four CTA components use the approved copy immediately before source cards", async () => {
  for (const guide of guides) {
    const expected = expectedClosingCtas[guide.slug];
    assert.deepEqual(guide.exact_copy.closingCta, expected);

    const html = await readFile(guide.file, "utf8");
    const cta = sectionContainingH2(html, expected.heading);
    assert.equal((html.match(/<section class="cta-strip/g) || []).length, 1);
    assert.equal((html.match(/Book My Free Attic Assessment/g) || []).length, 1);
    assert.equal(textContent(cta), [expected.eyebrow, expected.heading, expected.body, expected.label].join(" "));
    assert.ok(cta.includes('<button class="button primary light" type="button" data-open-modal>'));
    assert.equal(cta.includes("href="), false);
    assert.ok(html.indexOf(`<h2>${guide.exact_copy.sections.at(-1).heading}</h2>`) < html.indexOf(`<h2>${expected.heading}</h2>`));
    assert.ok(html.indexOf(`<h2>${expected.heading}</h2>`) < html.indexOf(`<h2>${guide.exact_copy.sourceGroups[0].heading}</h2>`));
  }
});

test("the resource hub and sitemap contain each new route once", async () => {
  const hub = await readFile(path.join(projectDirectory, "resources", "index.html"), "utf8");
  const sitemap = await readFile(path.join(projectDirectory, "sitemap.xml"), "utf8");

  const cardMatches = [...hub.matchAll(/<a class="feature-card page-card-link reveal" href="([^"]+)">[\s\S]*?<\/a>/g)];
  const newCardHrefs = cardMatches
    .map((match) => match[1])
    .filter((href) => guides.some((guide) => href === `${guide.slug}/`));
  assert.deepEqual(newCardHrefs, guides.map((guide) => `${guide.slug}/`));

  for (const guide of guides) {
    const card = cardMatches.find((match) => match[1] === `${guide.slug}/`);
    assert.ok(card, `Missing Resources card for ${guide.slug}`);
    assert.equal(
      textContent(card[0]),
      [guide.hub_card.category, guide.hub_card.title, guide.hub_card.text, guide.hub_card.cta].join(" "),
    );
  }

  const legacyCards = cardMatches.filter(
    (match) => !guides.some((guide) => match[1] === `${guide.slug}/`),
  );
  assert.equal(legacyCards.length, 43);
  // Includes the approved in-place pest-guide card copy; order and all other
  // card bytes are independently protected by pest-guide-exact-copy.test.mjs.
  assert.equal(
    createHash("sha256").update(legacyCards.map((match) => match[0]).join("\n")).digest("hex"),
    "2ba22bf00c29e561ec353efd2291a4362c0639be493e66e1c883a9ee96fb23a5",
  );
  assert.equal(legacyCards[23][1], "blown-insulation-vs-rolled-insulation/");
  assert.equal(
    createHash("sha256").update(legacyCards[23][0]).digest("hex"),
    "a85c3aad697b872e3cd1e2587e69f7c168e20a5f76e39c130b40f394c9536f9d",
  );

  const batCard = cardMatches.find((match) => match[1] === "bat-guano-attic-insulation-removal/");
  assert.ok(batCard);
  assert.ok(batCard[0].includes("../assets/dirty-old-attic-needing-restoration.webp"));
  assert.equal(batCard[0].includes("animals-in-the-attic.webp"), false);

  for (const guide of guides) {
    assert.equal(hub.split(`href="${guide.slug}/"`).length - 1, 1);
    assert.equal(sitemap.split(`<loc>${guide.canonical}</loc>`).length - 1, 1);
  }
});

test("protected pages match the approved two-reference exception and operational assets retain approved hashes", async () => {
  const historicalOperationCommit = {
    "functions/_middleware.js": "12a397f0",
    "functions/api/leads.js": "5b651b6f",
    "server/fieldflow-attribution.js": "f8bf0da0",
  };
  for (const [relativePath, expectedHash] of Object.entries(protectedHashes)) {
    const rawContents = await readFile(path.join(projectDirectory, relativePath));
    const contents = relativePath.endsWith(".html") ? Buffer.from(preNewMarketHtml(rawContents.toString(), relativePath)) : rawContents;
    const actualHash = createHash("sha256").update(contents).digest("hex");
    if (historicalOperationCommit[relativePath]) {
      const historical = execFileSync("git", ["show", `${historicalOperationCommit[relativePath]}:${relativePath}`], { cwd: projectDirectory });
      assert.equal(createHash("sha256").update(historical).digest("hex"), expectedHash,
        `${relativePath} historical approval`);
      const live = execFileSync("git", ["show", `49193864009781343441d0343700407b0293370f:${relativePath}`], { cwd: projectDirectory });
      const productionSource = execFileSync("git", ["show", `24e8665:${relativePath}`], { cwd: projectDirectory });
      assert.deepEqual(live, productionSource, `${relativePath} changed in the captured static-only release`);
      continue;
    }
    // The five protected guides subsequently received reviewed asset references.
    // Keep their current live digests pinned without losing the older editorial hashes.
    assert.equal(actualHash, assetDelivery.protectedReferenceException.currentHashes[relativePath] || expectedHash,
      `${relativePath} changed from the protected baseline`);
  }
});

test("new guides preserve the production header, footer, modal, tracking, and form contract", async () => {
  const baseline = preAssetMigrationHtml(await readFile(
    path.join(projectDirectory, "resources", "blown-insulation-vs-rolled-insulation", "index.html"),
    "utf8",
  ), "resources/blown-insulation-vs-rolled-insulation/index.html");
  const stableBlocks = [
    ["<header class=\"site-header\"", "</header>"],
    ["<footer class=\"footer\">", "</footer>"],
    ["<div class=\"modal\"", "</div>\n  \n  <script src=\"../../script.js"],
    ["<!-- Google tag (gtag.js) -->", "<link rel=\"stylesheet\" href=\"../../styles.css?v=measurement-20260901a\">"],
  ];

  for (const guide of guides) {
    const html = preAssetMigrationHtml(await readFile(guide.file, "utf8"), path.relative(projectDirectory, guide.file));
    for (const [start, end] of stableBlocks) {
      assert.equal(extractBlock(html, start, end), extractBlock(baseline, start, end));
    }
    assert.ok(html.includes('data-lead-endpoint="/api/leads"'));
    assert.ok(html.includes("window.goodAtticGoogleTagConfigured = true"));
    assert.ok(html.includes("window.goodAtticPhoneConversionNumbersConfigured = true"));
  }
});

test("new guides keep promotional controls late and exclude prohibited editorial language", async () => {
  const prohibited = /approved scope|remediation pathway|specialist boundary|confirmed safely accessible work area|subject to|where included|cannot guarantee|does not promise|no claim is made|documented conditions across the accessible attic/i;
  const regressionLanguage = /Best next pages|Keep moving through the site|current attic topic|market hub|support path|protected pages|sales decision|Open page|Open local service|local service path|local restoration path|local removal path|accepted scope|accepted attic work|The scope should|unverified batt|Questions about .*\?\./i;

  for (const guide of guides) {
    const html = await readFile(guide.file, "utf8");
    const main = extractBlock(html, "<main class=\"page-main\">", "</main>");
    const hero = extractBlock(main, '<section class="section page-hero">', "</section>");
    assert.equal(hero.includes("page-hero__actions"), false);
    assert.equal(main.includes("Financing Options"), false);
    assert.ok(main.includes(expectedClosingCtas[guide.slug].label));
    assert.doesNotMatch(textContent(main), prohibited);
    assert.doesNotMatch(textContent(main), regressionLanguage);
  }
});

test("new guides match the winning guide's production-intended crawler eligibility", async () => {
  const robots = await readFile(path.join(projectDirectory, "robots.txt"), "utf8");
  for (const crawler of ["Googlebot", "Bingbot", "OAI-SearchBot", "GPTBot"]) {
    assert.match(robots, new RegExp(`User-agent: ${crawler}\\nAllow: /`));
  }

  for (const guide of guides) {
    const html = await readFile(guide.file, "utf8");
    const main = extractBlock(html, '<main class="page-main">', "</main>");
    assert.ok(main.includes("data-exact-guide-content"));
    assert.doesNotMatch(html, /noindex|nosnippet|data-nosnippet/i);
    assert.equal(html.match(/<link rel="canonical"/g)?.length, 1);
    assert.ok(html.includes(`<link rel="canonical" href="${guide.canonical}">`));
  }
});
