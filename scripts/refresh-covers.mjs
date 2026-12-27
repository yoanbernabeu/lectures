#!/usr/bin/env node
/**
 * Rafraîchit src/data/covers.json : pour chaque livre, la meilleure source de
 * couverture (URL distante, jamais auto-hébergée) et une couleur sombre tirée
 * de l'image, utilisée comme fond des critiques.
 *
 * Sources essayées dans l'ordre, jusqu'à une image assez grande : Google Books,
 * Amazon et les librairies (par ISBN), puis l'imageUrl de books.json.
 * L'ISBN vient de books.json (`isbn`), sinon du cache Google Books.
 *
 * Usage :
 *   node scripts/refresh-covers.mjs            # livres manquants ou modifiés
 *   node scripts/refresh-covers.mjs --force    # tout recalculer
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'src/data/covers.json');
const FORCE = process.argv.includes('--force');

const { books } = JSON.parse(await fs.readFile(path.join(ROOT, 'public/data/books.json'), 'utf8'));
const { entries: googleCache } = JSON.parse(await fs.readFile(path.join(ROOT, 'src/data/google-books-cache.json'), 'utf8'));
const previous = JSON.parse(await fs.readFile(OUT, 'utf8').catch(() => '{}'));

const MIN_WIDTH = 400; // en dessous, la couverture est floue en grand

const isbnOf = (book) => (book.isbn ?? googleCache[book.googleBooksId]?.data?.isbn ?? '').replace(/-/g, '');
const keyOf = (book) => [book.googleBooksId, isbnOf(book), book.imageUrl ?? ''].join('|');

function toIsbn10(isbn) {
  if (isbn.length === 10) return isbn;
  if (!isbn.startsWith('978')) return null;
  const body = isbn.slice(3, 12);
  const check = (11 - ([...body].reduce((sum, d, i) => sum + d * (10 - i), 0) % 11)) % 11;
  return body + (check === 10 ? 'X' : check);
}

/** `src` contient {w} quand le serveur sait redimensionner. */
function candidates(book) {
  const list = [];
  if (!book.googleBooksId.startsWith('local:')) {
    list.push(`https://books.google.com/books/publisher/content/images/frontcover/${book.googleBooksId}?fife=w{w}`);
  }
  const isbn = isbnOf(book);
  const isbn10 = toIsbn10(isbn);
  if (isbn10) list.push(`https://m.media-amazon.com/images/P/${isbn10}.01.MAIN._SCRM_SX{w}_.jpg`);
  if (isbn) {
    list.push(`https://images.epagine.fr/${isbn.slice(-3)}/${isbn}_1_75.jpg`);
    list.push(`https://products-images.di-static.com/image/x/${isbn}-475x500-1.jpg`);
  }
  if (isbn10) list.push(`https://m.media-amazon.com/images/P/${isbn10}.01._SCLZZZZZZZ_.jpg`);
  if (book.imageUrl) list.push(book.imageUrl.replace(/^http:/, 'https:'));
  return list;
}

async function load(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) return null;
    const buffer = Buffer.from(await res.arrayBuffer());
    const { width, height, format } = await sharp(buffer).metadata();
    // Google renvoie une image « non disponible » en guise d'erreur : petit PNG léger
    if (format === 'png' && buffer.length < 10000) return null;
    return { buffer, width, height };
  } catch {
    return null;
  }
}

// --- Couleur : teinte dominante pondérée par la saturation, puis assombrie (OKLCH) ---
const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function rgbToOklab(r, g, b) {
  [r, g, b] = [r, g, b].map((v) => toLinear(v / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabToHex(L, a, b) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return '#' + [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((v) => Math.round(Math.min(1, Math.max(0, toSrgb(Math.max(0, v)))) * 255).toString(16).padStart(2, '0')).join('');
}

async function darkColor(buffer) {
  const { data } = await sharp(buffer).resize(48, 72, { fit: 'fill' }).flatten({ background: '#fff' })
    .toColourspace('srgb').removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const channels = data.length / (48 * 72);
  const bins = Array.from({ length: 18 }, () => ({ weight: 0, a: 0, b: 0 }));
  for (let i = 0; i < data.length; i += channels) {
    const [, a, b] = rgbToOklab(data[i], data[i + (channels > 1 ? 1 : 0)], data[i + (channels > 1 ? 2 : 0)]);
    const chroma = Math.hypot(a, b);
    if (chroma < 0.025) continue;
    const bin = bins[Math.floor(((Math.atan2(b, a) / (2 * Math.PI) + 1) % 1) * 18) % 18];
    bin.weight += chroma; bin.a += a * chroma; bin.b += b * chroma;
  }
  const top = bins.reduce((x, y) => (y.weight > x.weight ? y : x));
  if (top.weight < 12) return oklabToHex(0.27, 0.001, 0.006); // couverture quasi grise
  const [a, b] = [top.a / top.weight, top.b / top.weight];
  const chroma = Math.hypot(a, b);
  const target = Math.min(0.085, chroma);
  return oklabToHex(0.33, (a / chroma) * target, (b / chroma) * target);
}

const result = {};
const failed = [];
let fetched = 0;
const queue = books.filter((book) => {
  const key = keyOf(book);
  if (!FORCE && previous[book.id]?.key === key) {
    result[book.id] = previous[book.id];
    return false;
  }
  return true;
});

await Promise.all(Array.from({ length: 6 }, async () => {
  while (queue.length) {
    const book = queue.shift();
    const key = keyOf(book);
    let src = null;
    let image = null;
    for (const candidate of candidates(book)) {
      const found = await load(candidate.replace('{w}', '800'));
      if (found && found.width > (image?.width ?? 60)) { image = found; src = candidate; }
      if (image?.width >= MIN_WIDTH) break;
    }
    fetched++;
    if (!image) {
      failed.push(book.title);
      result[book.id] = previous[book.id]?.src ? previous[book.id] : { key, src: null };
      continue;
    }
    result[book.id] = {
      key, src, width: image.width, height: image.height,
      color: await darkColor(image.buffer),
    };
  }
}));

const ordered = Object.fromEntries(books.map((b) => [b.id, result[b.id]]));
await fs.writeFile(OUT, JSON.stringify(ordered, null, 1) + '\n');
console.log(`[covers] ${fetched} couverture(s) analysée(s), ${books.length} au total.`);
const small = Object.values(ordered).filter(c => c.src && c.width < MIN_WIDTH).length;
if (small) console.log(`[covers] ${small} couverture(s) sous ${MIN_WIDTH} px, faute de mieux.`);
if (failed.length) console.log(`[covers] Sans couverture utilisable : ${failed.join(' ; ')}`);
