import type { Book } from '../types/book';
import babelioSeries from '../data/babelio-series.json';
import { allBooks } from './books';
import { slugify } from './slugify';

const BABELIO_TITLES = babelioSeries as Record<string, string>;

export interface Volume {
  name: string;
  volume: number;
  /** Titre du tome sans le nom de la série */
  title: string;
}

export interface Series {
  slug: string;
  name: string;
  /** Dans l'ordre des tomes */
  books: Book[];
}

/**
 * Série et numéro de tome lus dans un titre. Formes reconnues : « X, tome 2 : Y », « X - tome 2 Y »,
 * « X (Tome 2) - Y », « X, T2 : Y », « X - Livre 2 - Y » et « Y (X, tome 2) ».
 */
function parseSeries(text = ''): Volume | null {
  const suffix = text.match(/^(.+?)\s*\(([^()]+),\s*tome\s*(\d+)\)$/i);
  if (suffix) return { name: suffix[2], volume: Number(suffix[3]), title: suffix[1] };
  const match = text.match(/^(.+?)[\s,]+(?:[-–]\s*)?\(?(?:tome|livre|t)\.?\s*(\d+)\)?(?=\s|$|[:\-–])\s*[:\-–]?\s*(.*)$/i);
  return match && { name: match[1], volume: Number(match[2]), title: match[3] };
}

/** Dans l'ordre : champ `series` de books.json, titre du site, titre Babelio (`npm run series:refresh`). */
export function seriesOf(book: Book): Volume | null {
  if (book.series) return { ...book.series, title: book.title };
  const own = parseSeries(book.title);
  const babelio = parseSeries(BABELIO_TITLES[book.id]);
  if (!own) return babelio && { ...babelio, title: babelio.title || book.title };
  return { ...own, title: own.title || babelio?.title || '' };
}

export const byVolume = (a: Book, b: Book) => (seriesOf(a)?.volume ?? 0) - (seriesOf(b)?.volume ?? 0);

/** Clé commune aux tomes d'une série, insensible aux accents et à la casse */
export const seriesKey = (book: Book) => {
  const series = seriesOf(book);
  return series && slugify(series.name);
};

const bySlug = new Map<string, Series>();
for (const book of allBooks) {
  const slug = seriesKey(book);
  if (!slug) continue;
  const series = bySlug.get(slug) ?? { slug, name: seriesOf(book)!.name, books: [] };
  series.books.push(book);
  bySlug.set(slug, series);
}

/** Séries dont la bibliothèque contient au moins deux tomes : les seules à avoir une page. */
export const allSeries: Series[] = [...bySlug.values()]
  .filter(s => s.books.length > 1)
  .map(s => ({ ...s, books: [...s.books].sort(byVolume) }))
  .sort((a, b) => a.name.localeCompare(b.name, 'fr'));

export const seriesPageOf = (book: Book) => allSeries.find(s => s.slug === seriesKey(book)) ?? null;

export const seriesUrl = (series: Series) => `/serie/${series.slug}/`;
