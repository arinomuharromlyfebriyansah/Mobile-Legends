#!/usr/bin/env node
/**
 * UI Audit Script (Rule 04 — Tactical Matte Esports Pro)
 * Scans src/ui/** and src/styles/** for design-system violations and a11y coverage.
 *
 * Usage:
 *   npm run ui:audit                  # compare against scripts/ui-audit.baseline.json
 *   npm run ui:audit -- --verbose     # also print per-file breakdown
 *   npm run ui:audit -- --update-baseline  # write current counts as baseline
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const BASELINE_PATH = path.join(__dirname, 'ui-audit.baseline.json');
const SCAN_DIRS = [path.join(ROOT, 'src', 'ui'), path.join(ROOT, 'src', 'styles')];

const args = new Set(process.argv.slice(2));
const UPDATE_BASELINE = args.has('--update-baseline');
const VERBOSE = args.has('--verbose');

const EMOJI_RE = /[\u{1F1E6}-\u{1F1FF}\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu;
const INLINE_STYLE_RE = /\bstyle="/g;
const INLINE_ONCLICK_RE = /\bonclick\s*=/gi;
const GRADIENT_RE = /(?:linear|radial)-gradient\s*\(/gi;
const BOX_SHADOW_RE = /(?:box-shadow|--shadow[a-z0-9-]*)\s*:([^;}\n]+)/gi;
const BORDER_RADIUS_RE = /border(?:-(?:top|bottom)-(?:left|right))?-radius\s*:([^;}\n]+)/gi;
const HEX_COLOR_RE = /(?<![&\w])#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})(?![0-9a-fA-F_-])/g;
const FOCUS_VISIBLE_RE = /:focus-visible\b/g;
const ARIA_RE = /\baria-[a-z-]+\s*=/gi;

const NAMED_NON_NEUTRAL_RE =
  /\b(?:red|blue|green|yellow|orange|purple|cyan|magenta|pink|gold|lime|teal|aqua|violet|indigo|crimson|coral|tomato|dodgerblue|deepskyblue)\b/i;
const VAR_NON_NEUTRAL_RE = /var\(\s*--(?:accent|status|rating|gold|cyan|green|red|blue|purple)/i;

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walk(full));
    } else if (/\.(?:ts|tsx|js|jsx|css)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results.sort();
}

function isHexNonNeutral(hex) {
  const raw = hex.slice(1);
  let r = 0;
  let g = 0;
  let b = 0;
  if (raw.length === 3) {
    r = parseInt(raw[0] + raw[0], 16);
    g = parseInt(raw[1] + raw[1], 16);
    b = parseInt(raw[2] + raw[2], 16);
  } else if (raw.length >= 6) {
    r = parseInt(raw.slice(0, 2), 16);
    g = parseInt(raw.slice(2, 4), 16);
    b = parseInt(raw.slice(4, 6), 16);
  }
  return r !== g || g !== b;
}

function hasNonNeutralShadowColor(value) {
  if (/^\s*none\s*$/i.test(value)) return false;

  for (const m of value.matchAll(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/gi)) {
    const r = Number(m[1]);
    const g = Number(m[2]);
    const b = Number(m[3]);
    if (r !== g || g !== b) return true;
  }

  for (const m of value.matchAll(/hsla?\(\s*[\d.]+\s*,\s*([\d.]+)%/gi)) {
    if (Number(m[1]) > 0) return true;
  }

  for (const m of value.matchAll(HEX_COLOR_RE)) {
    if (isHexNonNeutral(m[0])) return true;
  }

  if (VAR_NON_NEUTRAL_RE.test(value)) return true;
  if (NAMED_NON_NEUTRAL_RE.test(value)) return true;

  return false;
}

function hasLargeRadius(value) {
  for (const m of value.matchAll(/(\d+(?:\.\d+)?)px\b/gi)) {
    if (Number(m[1]) > 8) return true;
  }
  for (const m of value.matchAll(/(\d+(?:\.\d+)?)r?em\b/gi)) {
    if (Number(m[1]) * 16 > 8) return true;
  }
  return false;
}

function scanAll() {
  const files = SCAN_DIRS.flatMap(walk);
  const totals = {
    emoji: 0,
    inlineStyle: 0,
    inlineOnclick: 0,
    gradients: 0,
    coloredBoxShadow: 0,
    largeRadius: 0,
    hexOutsideTokens: 0,
    focusVisible: 0,
    aria: 0
  };
  const byFile = {};

  for (const file of files) {
    const rel = path.relative(ROOT, file).replace(/\\/g, '/');
    const text = fs.readFileSync(file, 'utf8');
    const isTokensCss = rel === 'src/styles/tokens.css';

    const emoji = (text.match(EMOJI_RE) || []).length;
    const inlineStyle = (text.match(INLINE_STYLE_RE) || []).length;
    const inlineOnclick = (text.match(INLINE_ONCLICK_RE) || []).length;
    const gradients = (text.match(GRADIENT_RE) || []).length;

    let coloredBoxShadow = 0;
    for (const m of text.matchAll(BOX_SHADOW_RE)) {
      if (hasNonNeutralShadowColor(m[1])) coloredBoxShadow += 1;
    }

    let largeRadius = 0;
    for (const m of text.matchAll(BORDER_RADIUS_RE)) {
      if (hasLargeRadius(m[1])) largeRadius += 1;
    }

    const hexOutsideTokens = isTokensCss ? 0 : (text.match(HEX_COLOR_RE) || []).length;
    const focusVisible = (text.match(FOCUS_VISIBLE_RE) || []).length;
    const aria = (text.match(ARIA_RE) || []).length;

    const counts = {
      emoji,
      inlineStyle,
      inlineOnclick,
      gradients,
      coloredBoxShadow,
      largeRadius,
      hexOutsideTokens,
      focusVisible,
      aria
    };

    for (const key of Object.keys(totals)) {
      totals[key] += counts[key];
    }
    byFile[rel] = counts;
  }

  return { fileCount: files.length, totals, byFile };
}

const METRICS = [
  { key: 'emoji', label: 'Emoji characters', kind: 'violation' },
  { key: 'inlineStyle', label: 'Inline style="..."', kind: 'violation' },
  { key: 'inlineOnclick', label: 'Inline onclick=', kind: 'violation' },
  { key: 'gradients', label: 'linear/radial-gradient', kind: 'violation' },
  { key: 'coloredBoxShadow', label: 'Colored box-shadow glow', kind: 'violation' },
  { key: 'largeRadius', label: 'border-radius > 8px', kind: 'violation' },
  { key: 'hexOutsideTokens', label: 'Hex colors outside tokens.css', kind: 'violation' },
  { key: 'focusVisible', label: ':focus-visible rules', kind: 'a11y' },
  { key: 'aria', label: 'aria-* attributes', kind: 'a11y' }
];

const { fileCount, totals, byFile } = scanAll();

if (UPDATE_BASELINE) {
  const payload = {
    updatedAt: new Date().toISOString(),
    metrics: totals
  };
  fs.writeFileSync(BASELINE_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  console.log(`Updated baseline at ${path.relative(ROOT, BASELINE_PATH)}`);
}

let baseline = null;
if (fs.existsSync(BASELINE_PATH)) {
  const raw = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8'));
  baseline = raw.metrics || raw;
}

const colMetric = 32;
const colNum = 10;
const colDelta = 10;
const colStatus = 10;

const line =
  '-'.repeat(colMetric + colNum * 2 + colDelta + colStatus + 13);

console.log(`\nUI Audit — scanned ${fileCount} files in src/ui/** and src/styles/**`);
console.log(line);
console.log(
  `| ${'Metric'.padEnd(colMetric)} | ${'Baseline'.padStart(colNum)} | ${'Now'.padStart(colNum)} | ${'Delta'.padStart(colDelta)} | ${'Status'.padEnd(colStatus)} |`
);
console.log(line);

let regressions = 0;

for (const m of METRICS) {
  const now = totals[m.key];
  const base = baseline && typeof baseline[m.key] === 'number' ? baseline[m.key] : null;
  const delta = base === null ? 0 : now - base;
  const deltaStr = base === null ? 'n/a' : delta > 0 ? `+${delta}` : `${delta}`;

  let status = 'OK';
  if (m.kind === 'violation') {
    if (base !== null && now > base) {
      status = 'REGRESSED';
      regressions += 1;
    } else if (base !== null && now < base) {
      status = 'IMPROVED';
    }
  } else {
    if (base !== null && now > base) {
      status = 'IMPROVED';
    } else if (base !== null && now < base) {
      status = 'LOWER';
    }
  }

  console.log(
    `| ${m.label.padEnd(colMetric)} | ${(base === null ? 'n/a' : String(base)).padStart(colNum)} | ${String(now).padStart(colNum)} | ${deltaStr.padStart(colDelta)} | ${status.padEnd(colStatus)} |`
  );
}

console.log(line);

if (VERBOSE) {
  console.log('\nPer-file breakdown (non-zero violations):');
  for (const [rel, counts] of Object.entries(byFile)) {
    const parts = METRICS.filter((m) => counts[m.key] > 0).map((m) => `${m.key}=${counts[m.key]}`);
    if (parts.length > 0) {
      console.log(`  ${rel.padEnd(36)} ${parts.join(', ')}`);
    }
  }
}

if (regressions > 0) {
  console.error(`\nUI Audit FAILED: ${regressions} violation metric(s) increased above baseline.`);
  process.exit(1);
}

console.log('\nUI Audit PASSED (zero regressions vs baseline).\n');
