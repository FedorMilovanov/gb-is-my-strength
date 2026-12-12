#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const ROOT = process.cwd();
const policyPath = path.join(ROOT, "data/glossary-policy.json");
const dictionaryPath = path.join(ROOT, "data/glossary.json");
const runtimePath = path.join(ROOT, "js/glossary.js");
const siteRuntimePath = path.join(ROOT, "js/site.js");

const roots = [
  "src",
  "articles",
  "biografii",
  "hard-texts",
  "konfessii",
  "pastor-series",
  "baptisty-rossii"
];

const extensions = new Set([".astro", ".html", ".md", ".mdx", ".jsx", ".tsx"]);
const errors = [];
const warnings = [];

// Exact negative fixture for the confession-lineage row
// (GBS-GLOSSARY-1689-CONFESSION-LINEAGE-MISSTATEMENT): the Second London
// confession (text of 1677, adopted 1689) must never be described again as a
// "revision of the London Confession of 1644". The regex is deliberately
// narrow — it fires only on the revision-of-1644 lineage claim itself, so
// accurate discussion of either confession keeps passing: mentions of the
// First London Confession 1644/1646 without the revision claim, and the
// Westminster record's accurate "переработали его [Вестминстерское]" (the
// antecedent there is Westminster, not the 1644 London text).
const CONFESSION_LINEAGE_RX = /переработ[а-яё]*(?:\s+[а-яё]+){0,2}\s+Лондонского\s+исповедания\s+1644/i;

function reportLineageClaim(label, text) {
  if (typeof text === "string" && CONFESSION_LINEAGE_RX.test(text)) {
    fail(
      `${label}: confession lineage claim — the 1677/1689 text is not a revision ` +
        "of the 1644 First London confession (see BaptistSymbolics/1689Confession@6d1e08ab)"
    );
  }
}

const fail = (message) => errors.push(message);
const warn = (message) => warnings.push(message);
const rel = (file) => path.relative(ROOT, file).replaceAll(path.sep, "/");
const normalize = (value) =>
  String(value || "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[‐‑‒–—−]/g, "-")
    .replace(/\s+/g, " ")
    .trim();

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    fail(`${rel(file)}: invalid JSON (${error.message})`);
    return null;
  }
}

function walk(directory, output = []) {
  if (!fs.existsSync(directory)) return output;

  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if ([".git", "node_modules", "dist", "reports", "public"].includes(entry.name)) {
      continue;
    }

    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(file, output);
    else if (extensions.has(path.extname(entry.name).toLowerCase())) output.push(file);
  }

  return output;
}

function validateDictionaryEntries(dictionary, reportError) {
  const aliases = new Map();
  const conceptIds = new Map();
  const displayTitles = new Map();

  for (const [canonical, raw] of Object.entries(dictionary || {})) {
    const entry = raw || {};
    if (typeof entry.conceptId !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.conceptId)) {
      reportError(`data/glossary.json: "${canonical}" must declare a kebab-case conceptId`);
    } else {
      const priorConcept = conceptIds.get(entry.conceptId);
      if (priorConcept) {
        reportError(`data/glossary.json: conceptId "${entry.conceptId}" is claimed by both "${priorConcept}" and "${canonical}"`);
      } else {
        conceptIds.set(entry.conceptId, canonical);
      }
    }

    if (typeof entry.displayTitle !== "string" || !entry.displayTitle.trim() || entry.displayTitle !== entry.displayTitle.trim()) {
      reportError(`data/glossary.json: "${canonical}" has no trimmed nonempty displayTitle`);
    } else {
      const normTitle = normalize(entry.displayTitle);
      if (normalize(canonical) !== normTitle) {
        reportError(`data/glossary.json: canonical key "${canonical}" must match its nominative displayTitle "${entry.displayTitle}"`);
      }
      const priorTitle = displayTitles.get(normTitle);
      if (priorTitle) {
        reportError(`data/glossary.json: displayTitle "${entry.displayTitle}" is duplicated by "${priorTitle}" and "${canonical}"`);
      } else {
        displayTitles.set(normTitle, canonical);
      }
    }
    const nested =
      entry.definition && typeof entry.definition === "object"
        ? entry.definition
        : {};

    const definition =
      typeof entry === "string"
        ? entry
        : typeof entry.definition === "string"
          ? entry.definition
          : typeof nested.definition === "string"
            ? nested.definition
            : "";

    if (!definition.trim()) {
      reportError(`data/glossary.json: "${canonical}" has no brief definition`);
    }
    reportLineageClaim(`data/glossary.json: "${canonical}".definition`, definition);
    if (typeof entry.detail === "string") {
      reportLineageClaim(`data/glossary.json: "${canonical}".detail`, entry.detail);
    }
    if (typeof nested.detail === "string") {
      reportLineageClaim(`data/glossary.json: "${canonical}".detail`, nested.detail);
    }

    const category =
      typeof entry.category === "string"
        ? entry.category
        : typeof nested.category === "string"
          ? nested.category
          : "";
    const categorySlug =
      typeof entry.categorySlug === "string"
        ? entry.categorySlug
        : typeof entry.category_slug === "string"
          ? entry.category_slug
          : typeof nested.categorySlug === "string"
            ? nested.categorySlug
            : typeof nested.category_slug === "string"
              ? nested.category_slug
              : "";

    if (!category.trim()) {
      reportError(`data/glossary.json: "${canonical}" has no category`);
    }
    if (!categorySlug.trim()) {
      reportError(`data/glossary.json: "${canonical}" has no categorySlug`);
    }

    const forms = Array.isArray(entry.aliases)
      ? entry.aliases.slice()
      : Array.isArray(nested.aliases)
        ? nested.aliases.slice()
        : [];
    forms.unshift(canonical);

    const normalizedForms = new Set();
    for (const form of forms) {
      const key = normalize(form);
      if (!key) {
        reportError(`data/glossary.json: "${canonical}" contains an empty alias`);
        continue;
      }
      normalizedForms.add(key);

      const previous = aliases.get(key);
      if (previous && previous !== canonical) {
        reportError(
          `data/glossary.json: alias "${form}" maps to both "${previous}" and "${canonical}"`
        );
      } else {
        aliases.set(key, canonical);
      }
    }

    if (entry.formerKeys !== undefined) {
      if (!Array.isArray(entry.formerKeys) || entry.formerKeys.length === 0) {
        reportError(`data/glossary.json: "${canonical}.formerKeys" must be a non-empty array`);
      } else {
        for (const former of entry.formerKeys) {
          const fk = normalize(former);
          if (!fk) {
            reportError(`data/glossary.json: "${canonical}.formerKeys" contains an empty key`);
          } else {
            if (Object.hasOwn(dictionary, former)) {
              reportError(`data/glossary.json: former key "${former}" must not remain as a separate canonical record`);
            }
            if (!normalizedForms.has(fk)) {
              reportError(`data/glossary.json: former key "${former}" must remain resolvable in "${canonical}.aliases"`);
            }
          }
        }
      }
    }

    for (const field of ["minWordGap", "minBlockGap", "maxPerArticle"]) {
      if (entry[field] !== undefined && !Number.isFinite(Number(entry[field]))) {
        reportError(`data/glossary.json: "${canonical}.${field}" must be numeric`);
      }
    }
  }

  return { aliases, conceptIds, displayTitles };
}

function dictionaryIndex(dictionary) {
  const { aliases } = validateDictionaryEntries(dictionary, fail);

  // Verify the six consolidated concept pairs and three normalized lemmas
  // share one canonical owner and conceptId without merging distinct terms.
  const consolidatedGroups = [
    ["regula fidei", "правило веры"],
    ["pactum salutis", "завет искупления"],
    ["antinomianism", "антиномианизм"],
    ["well-meant offer", "искреннее предложение"],
    ["free offer", "свободное предложение"],
    ["особые баптисты", "партикулярные баптисты", "particular baptists"],
    ["Кархемише", "Кархемиш", "битва при Кархемише"],
    ["козьего двора", "козий двор"],
    ["христотелический", "христотелический подход"]
  ];
  for (const group of consolidatedGroups) {
    const owners = new Set(group.map((form) => aliases.get(normalize(form))).filter(Boolean));
    if (owners.size !== 1) {
      fail(`data/glossary.json: concept group [${group.join(", ")}] must resolve to one canonical owner`);
    }
  }

  const distinctPairs = [
    ["искреннее предложение", "свободное предложение"],
    ["солтерс-холл", "солтерс-холльский синод"],
    ["остаточный грех", "остаточная порча"]
  ];
  for (const [left, right] of distinctPairs) {
    const a = aliases.get(normalize(left));
    const b = aliases.get(normalize(right));
    if (!a || !b || a === b) {
      fail(`data/glossary.json: distinct concepts "${left}" and "${right}" must not be merged`);
    }
  }

  // Negative self-controls for concept identity & lemma checks
  const baseValid = {
    "пример": {
      conceptId: "example-concept",
      displayTitle: "Пример",
      definition: "Краткое определение.",
      aliases: ["пример"],
      category: "Богословие",
      categorySlug: "doctrine"
    }
  };
  const probes = [
    {
      name: "duplicate conceptId",
      dict: {
        ...baseValid,
        "второй пример": { ...baseValid["пример"], displayTitle: "Второй пример", aliases: ["второй пример"] }
      }
    },
    {
      name: "inflected canonical key",
      dict: {
        "Кархемише": {
          conceptId: "battle-of-carchemish",
          displayTitle: "Битва при Кархемише",
          definition: "Событие 605 г.",
          aliases: ["Кархемише", "Кархемиш"],
          category: "История",
          categorySlug: "history"
        }
      }
    },
    {
      name: "duplicate displayTitle",
      dict: {
        ...baseValid,
        "пример копия": {
          conceptId: "example-copy",
          displayTitle: "Пример",
          definition: "Другое определение.",
          aliases: ["пример копия"],
          category: "Богословие",
          categorySlug: "doctrine"
        }
      }
    },
    {
      name: "unresolvable formerKey",
      dict: {
        "пример": { ...baseValid["пример"], formerKeys: ["утраченный ключ"] }
      }
    }
  ];
  for (const probe of probes) {
    const probeErrors = [];
    validateDictionaryEntries(probe.dict, (msg) => probeErrors.push(msg));
    if (probeErrors.length === 0) {
      fail(`glossary-contract-audit self-test failed to reject: ${probe.name}`);
    }
  }

  return aliases;
}

function validatePolicy(policy) {
  if (!policy) return;

  for (const field of [
    "rootSelectors",
    "proseSelectors",
    "hydrationForbiddenSelectors",
    "placementForbiddenSelectors"
  ]) {
    if (!Array.isArray(policy[field]) || policy[field].length === 0) {
      fail(`data/glossary-policy.json: ${field} must be a non-empty array`);
    }
  }

  for (const field of ["minWordGap", "minBlockGap", "maxPerArticle"]) {
    const value = policy.cadence && policy.cadence[field];
    if (!Number.isFinite(Number(value)) || Number(value) < 0) {
      fail(`data/glossary-policy.json: cadence.${field} must be non-negative`);
    }
  }

  for (const selector of [
    ".summary-card",
    ".note-box",
    ".context-bridge",
    ".reading-list-section",
    "table",
    "nav",
    "figure",
    "[data-glossary-skip]"
  ]) {
    if (!policy.placementForbiddenSelectors.includes(selector)) {
      fail(
        `data/glossary-policy.json: placement policy is missing ${selector}`
      );
    }
  }

  for (const selector of ["a", "abbr", ".gterm", ".gtip", "code", "pre"]) {
    if (!policy.hydrationForbiddenSelectors.includes(selector)) {
      fail(
        `data/glossary-policy.json: hydration policy is missing ${selector}`
      );
    }
  }
}

function parseAttributes(raw) {
  const classes = new Set();
  const attributes = new Map();
  const pattern =
    /([:@A-Za-z_][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

  let match;
  while ((match = pattern.exec(raw)) !== null) {
    const name = match[1];
    const value = match[2] ?? match[3] ?? match[4] ?? "";
    attributes.set(name, value);

    if (name === "class" || name === "className") {
      value.split(/\s+/).filter(Boolean).forEach((item) => classes.add(item));
    }
  }

  return { classes, attributes };
}

function frameMatches(selector, frame) {
  if (selector.startsWith(".")) return frame.classes.has(selector.slice(1));

  if (selector.startsWith("[") && selector.endsWith("]")) {
    const attribute = selector.slice(1, -1).split("=")[0].trim();
    return frame.attributes.has(attribute);
  }

  return /^[a-z][a-z0-9-]*$/i.test(selector)
    ? frame.tag === selector.toLowerCase()
    : false;
}

function hasForbiddenAncestor(stack, selectors) {
  return stack.some((frame) =>
    selectors.some((selector) => frameMatches(selector, frame))
  );
}

function dataTermFromTag(tag) {
  const match = tag.match(/data-term\s*=\s*(?:"([^"]+)"|'([^']+)')/i);
  return match ? match[1] || match[2] || "" : "";
}

function auditSource(file, policy, aliases) {
  const source = fs.readFileSync(file, "utf8");

  const lineageIndex = source.search(CONFESSION_LINEAGE_RX);
  if (lineageIndex !== -1) {
    const line = source.slice(0, lineageIndex).split("\n").length;
    reportLineageClaim(`${rel(file)}:${line}`, source.slice(lineageIndex, lineageIndex + 160));
  }

  const stack = [];
  const tags = /<\/?([A-Za-z][\w:-]*)([^>]*)>/g;
  let match;

  while ((match = tags.exec(source)) !== null) {
    const full = match[0];
    const tag = match[1].toLowerCase();
    const isClosing = full.startsWith("</");

    if (isClosing) {
      for (let index = stack.length - 1; index >= 0; index -= 1) {
        if (stack[index].tag === tag) {
          stack.splice(index, 1);
          break;
        }
      }
      continue;
    }

    const parsed = parseAttributes(match[2] || "");
    const frame = { tag, ...parsed };
    const glossaryMarkup =
      frame.classes.has("gterm") || frame.classes.has("gtip");

    if (
      glossaryMarkup &&
      hasForbiddenAncestor(stack, policy.placementForbiddenSelectors)
    ) {
      const line = source.slice(0, match.index).split("\n").length;
      fail(`${rel(file)}:${line}: glossary markup is inside a forbidden container`);
    }

    if (frame.classes.has("gterm")) {
      const key = dataTermFromTag(full);
      if (key && !aliases.has(normalize(key))) {
        const line = source.slice(0, match.index).split("\n").length;
        fail(`${rel(file)}:${line}: unresolved data-term "${key}"`);
      }
    }

    const selfClosing =
      full.endsWith("/>") ||
      ["img", "source", "br", "hr", "meta", "link", "input"].includes(tag);
    if (!selfClosing) stack.push(frame);
  }
}

function validateRuntime(policy) {
  if (!fs.existsSync(runtimePath)) {
    fail("js/glossary.js is missing");
    return;
  }

  const runtime = fs.readFileSync(runtimePath, "utf8");

  for (const token of [
    "/data/glossary-policy.json",
    "conceptId",
    "hydrationForbiddenSelectors",
    "placementForbiddenSelectors",
    "minWordGap",
    "minBlockGap",
    "maxPerArticle",
    "data-glossary-skip",
    "hydrateGlossaryTerms"
  ]) {
    if (!runtime.includes(token)) {
      fail(`js/glossary.js: missing contract token ${token}`);
    }
  }

  if (/\bgill\b|dzhon-gill/i.test(runtime)) {
    fail("js/glossary.js: route- or series-specific logic is forbidden");
  }

  if (fs.existsSync(siteRuntimePath)) {
    const siteRuntime = fs.readFileSync(siteRuntimePath, "utf8");
    if (!siteRuntime.includes(".gtip")) {
      fail("js/site.js: TTS/runtime exclusion for .gtip is missing");
    }
  } else {
    warn("js/site.js is missing; TTS exclusion was not checked");
  }

  for (const selector of [".summary-card", ".note-box", ".context-bridge"]) {
    if (!policy.placementForbiddenSelectors.includes(selector)) {
      fail(`placement policy must forbid ${selector}`);
    }
  }
}

const policy = readJson(policyPath);
const dictionary = readJson(dictionaryPath);

if (policy) validatePolicy(policy);
const aliases = dictionary ? dictionaryIndex(dictionary) : new Map();
if (policy) validateRuntime(policy);

const files = roots.flatMap((root) => walk(path.join(ROOT, root)));
if (policy && dictionary) {
  files.forEach((file) => auditSource(file, policy, aliases));
}

warnings.forEach((message) => console.warn(`WARN: ${message}`));

if (errors.length) {
  errors.slice(0, 200).forEach((message) => console.error(`ERROR: ${message}`));
  if (errors.length > 200) {
    console.error(`ERROR: ${errors.length - 200} additional errors omitted`);
  }
  console.error(
    `Glossary contract failed: ${errors.length} error(s), ${warnings.length} warning(s).`
  );
  process.exit(1);
}

console.log(
  `Glossary contract passed: ${Object.keys(dictionary || {}).length} terms, ${aliases.size} aliases, ${files.length} source files.`
);
