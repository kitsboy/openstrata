#!/usr/bin/env node
/**
 * Generates static/sitemap.xml from the canonical route list.
 * Run before every build (npm run build runs this first via "prebuild").
 *
 * Only indexable routes belong here. `/search` is deliberately absent: the page
 * sends `noindex, follow` (each query string is a soft-404 for a crawler), and
 * asking a crawler to index a page that tells it not to is a contradiction
 * Search Console reports as a sitemap error.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative, resolve, sep } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://openstrata.giveabit.io';
const TODAY = new Date().toISOString().slice(0, 10);

/** Single source of truth for public routes (mirrors src/lib/nav.ts + extras). */
const routes = [
  '/',
  '/about',
  '/blog',
  '/changelog',
  '/compliance',
  '/custody',
  '/docs',
  '/docs/manual',
  '/docs/manual/welcome',
  '/docs/manual/getting-started',
  '/faq',
  '/legal',
  '/pitch',
  '/roadmap',
  '/rss',
  '/rss.xml',
  '/spec',
  '/templates',
  '/documents',
  '/tools',
  '/tools/wizard',
  '/units',
  '/accounting',
  '/pay',
  '/tax',
  '/calendar',
  '/meetings',
  '/privacy',
  '/terms'
];

// Every lot has its own sheet at /units/[lot] — four floors of ten, the same ids
// `demo/building` builds. They are real pages linked from /units, and search
// results open them by lot, so they belong in the sitemap rather than only in
// the app's route table.
for (const floor of [1, 2, 3, 4]) {
  for (let index = 1; index <= 10; index += 1) {
    routes.push(`/units/${floor}${String(index).padStart(2, '0')}`);
  }
}

/** Route → source file whose commit date feeds <lastmod>. */
function sourceFor(route) {
  if (route === '/') return 'src/routes/+page.svelte';
  if (route === '/rss.xml') return 'src/routes/rss.xml/+server.ts';
  if (route === '/rss') return 'src/routes/rss/+page.svelte';
  if (/^\/units\/\d+$/.test(route)) return 'src/routes/units/[lot]/+page.svelte';
  return `src/routes${route}/+page.svelte`;
}

const commitDateByFile = new Map();

/** Commit date (YYYY-MM-DD) of one file, or null when git has none. Cached by path. */
function commitDate(file) {
  const cached = commitDateByFile.get(file);
  if (cached !== undefined) return cached;

  let date = null;
  try {
    const out = execFileSync('git', ['log', '-1', '--format=%cs', '--', file], {
      cwd: root,
      encoding: 'utf8',
      // stderr stays on the parent so a real git failure is visible; missing history must not fail the build.
      stdio: ['ignore', 'pipe', 'inherit']
    });
    const trimmed = String(out).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) date = trimmed;
  } catch (err) {
    const stderr = err && err.stderr ? String(err.stderr).trim() : '';
    console.error(
      `sitemap: git log failed for ${file}; skipping${stderr ? ` (${stderr})` : ''}`
    );
  }

  commitDateByFile.set(file, date);
  return date;
}

// Static import specifiers only. One level: the modules they name are not scanned.
const IMPORT_SPECIFIER = /\bimport\s+(?:type\s+)?(?:[^'"]*?\sfrom\s+)?['"]([^'"]+)['"]/g;

function importBase(specifier, fromFile) {
  if (specifier.startsWith('$lib/')) return join(root, 'src/lib', specifier.slice('$lib/'.length));
  if (specifier.startsWith('./') || specifier.startsWith('../')) {
    return resolve(dirname(join(root, fromFile)), specifier);
  }
  return null;
}

/** Paths to try for one specifier. Extensionless names get .ts, .svelte, .js, /index.ts. */
function specifierCandidates(specifier, fromFile) {
  const absBase = importBase(specifier, fromFile);
  if (!absBase) return [];
  // Already-suffixed specifiers (including .ts) are used as written.
  if (/\.(?:ts|js|mjs|svelte|css|json)$/.test(specifier)) return [absBase];
  return [absBase + '.ts', absBase + '.svelte', absBase + '.js', join(absBase, 'index.ts')];
}

/**
 * A direct import that should move this URL's lastmod.
 * Shared chrome (i18n, locales, components) is ignored so it does not stamp every route.
 * Null when the specifier is missing, outside src/lib, or chrome.
 */
function libImportFor(specifier, fromFile) {
  for (const abs of specifierCandidates(specifier, fromFile)) {
    if (!existsSync(abs)) continue;
    const rel = relative(root, abs).split(sep).join('/');
    if (!rel.startsWith('src/lib/')) return null;
    if (rel === 'src/lib/i18n.ts') return null;
    if (rel.startsWith('src/lib/locales/')) return null;
    if (rel.startsWith('src/lib/components/')) return null;
    return rel;
  }
  return null;
}

const filesBySource = new Map();

/** Route source plus its direct src/lib data imports. */
function filesFor(route) {
  const source = sourceFor(route);
  const cached = filesBySource.get(source);
  if (cached) return cached;

  const files = [source];
  let text = '';
  try {
    text = readFileSync(join(root, source), 'utf8');
  } catch {
    filesBySource.set(source, files);
    return files;
  }

  const seen = new Set(files);
  for (const match of text.matchAll(IMPORT_SPECIFIER)) {
    const resolved = libImportFor(match[1], source);
    if (!resolved || seen.has(resolved)) continue;
    seen.add(resolved);
    files.push(resolved);
  }
  filesBySource.set(source, files);
  return files;
}

/**
 * Newest YYYY-MM-DD among the route source and its allowed imports.
 * A file git cannot date is skipped. TODAY only when every file misses.
 */
function lastmodFor(route) {
  let best = null;
  for (const file of filesFor(route)) {
    const date = commitDate(file);
    if (date && (best === null || date > best)) best = date;
  }
  return best ?? TODAY;
}

const urls = routes
  .map(
    (route) => `  <url>
    <loc>${SITE}${route}</loc>
    <lastmod>${lastmodFor(route)}</lastmod>
    <changefreq>weekly</changefreq>
  </url>`
  )
  .join('\n');

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;

writeFileSync(join(root, 'static', 'sitemap.xml'), xml);
console.log(`sitemap.xml generated: ${routes.length} routes`);
