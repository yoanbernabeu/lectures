#!/usr/bin/env node
/**
 * Enregistre les titres Babelio qui annoncent un numéro de tome (« Wayward Pines, tome 3 : Destruction »).
 * Ils servent à reconnaître une série quand le titre du site ne la donne pas (voir src/utils/home.ts).
 * Sans session Babelio, le fichier existant est conservé et le script n'échoue pas.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const path = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const OUT = path('src/data/babelio-series.json');
const SHELVES = ['lus', 'en-cours', 'a-lire', 'abandonnes'];

const { books } = JSON.parse(readFileSync(path('public/data/books.json'), 'utf8'));
const known = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};

const titles = new Map();
try {
  for (const shelf of SHELVES) {
    const out = execFileSync('babeliocli', ['books', '--shelf', shelf], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    for (const b of JSON.parse(out).books ?? []) titles.set(String(b.book_id), b.title);
  }
} catch (err) {
  const reason = (err.stderr || err.message).toString().trim().split('\n')[0];
  console.warn(`[series] Babelio indisponible, séries déjà connues conservées (${reason}). Au besoin : babeliocli login`);
  process.exit(0);
}

const result = {};
for (const book of books) {
  // Un livre absent des étagères garde ce qu'on savait de lui
  const title = titles.get(book.babelioBookId) ?? known[book.id];
  if (title && /\btome\s*\d/i.test(title)) result[book.id] = title;
}
writeFileSync(OUT, JSON.stringify(result, null, 2) + '\n');
console.log(`[series] ${Object.keys(result).length} titres de série connus de Babelio.`);
