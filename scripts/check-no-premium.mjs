/**
 * Safety check: fails with exit code 1 if any file under public/, dist/, or
 * android/app/src/main/assets/public (when it exists) still ships Plus
 * (informatique) content or any canary question ID from scripts/premium-canaries.txt.
 *
 * Scans EVERY text file including dist/assets/index-*.js and all JS chunks.
 * Not enabled in package.json "build" yet; run manually with: npm run check:premium
 */

import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CANARIES_FILE = path.join(__dirname, 'premium-canaries.txt');

const ROOTS = [
  'public',
  'dist',
  'android/app/src/main/assets/public',
];

const TEXT_EXTENSIONS = new Set([
  '.json',
  '.js',
  '.mjs',
  '.cjs',
  '.ts',
  '.tsx',
  '.jsx',
  '.css',
  '.txt',
  '.csv',
  '.html',
  '.webmanifest',
  '.xml',
  '.svg',
  '.map',
]);

function loadCanaries(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing canary file: ${filePath}`);
  }
  return fs
    .readFileSync(filePath, 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));
}

function walk(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walk(fullPath));
    } else if (entry.isFile()) {
      results.push(fullPath);
    }
  }
  return results;
}

const canaries = loadCanaries(CANARIES_FILE);
if (canaries.length === 0) {
  console.error('FAIL: scripts/premium-canaries.txt is empty.');
  process.exit(1);
}

const offenders = [];

for (const root of ROOTS) {
  if (!fs.existsSync(root)) continue;

  for (const filePath of walk(root)) {
    const normalized = filePath.split(path.sep).join('/');

    // 1. Existing directory rule: any file inside an informatique content folder.
    if (/^(public|dist|android\/app\/src\/main\/assets\/public)\/content\/informatique(\/|$)/.test(normalized)) {
      offenders.push({file: normalized, reason: 'informatique content directory'});
    }

    // 2. Existing directory rule: raw informatique lot files.
    if (/^(public|dist|android\/app\/src\/main\/assets\/public)\/assets\/aistudio\/informatique-/.test(normalized)) {
      offenders.push({file: normalized, reason: 'raw informatique lot file'});
    }

    const ext = path.extname(filePath).toLowerCase();
    if (!TEXT_EXTENSIONS.has(ext)) continue;

    const text = fs.readFileSync(filePath, 'utf8');

    // 3. Canary check on EVERY text file (including index-*.js, chunks, manifest.json).
    const matchedCanaries = canaries.filter((id) => text.includes(id));
    if (matchedCanaries.length > 0) {
      offenders.push({
        file: normalized,
        reason: `canary ID(s) found: ${matchedCanaries.join(', ')}`,
      });
    }

    // 4. Existing pattern rules (applied to all text files including index-*.js,
    //    only skipping manifest.json metadata file).
    if (/^(public|dist|android\/app\/src\/main\/assets\/public)\/content\/manifest\.json$/.test(normalized)) {
      continue;
    }

    if (
      /"(?:track|field|filiere)"\s*:\s*"informatique"/.test(text) ||
      /\binformatique\/(?:culture|logique|python|web)\.json\b/.test(text)
    ) {
      offenders.push({file: normalized, reason: 'contains informatique track data'});
    }
  }
}

if (offenders.length > 0) {
  console.error('FAIL: Plus (informatique) content detected:');
  for (const item of offenders) {
    console.error(`  - ${item.file} (${item.reason})`);
  }
  console.error(`Total findings: ${offenders.length} (${canaries.length} canaries checked).`);
  process.exit(1);
}

console.log(
  `OK: no Plus (informatique) content or canary IDs found (${canaries.length} canaries checked).`,
);
