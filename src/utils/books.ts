import booksData from '@data/books.json';
import coversFile from '../data/covers.json';
import type { Book } from '../types/book';
import { slugify } from './slugify';

export interface Cover {
  /** Contient {w} quand le serveur sait redimensionner */
  src: string | null;
  width?: number;
  height?: number;
  color?: string;
}

const COVERS = coversFile as unknown as Record<string, Cover>;
const NEUTRAL = '#2b2823';

export const allBooks = booksData.books as Book[];

export const bookUrl = (book: Book) => `/book/${book.title ? slugify(book.title) : book.id}/`;

/** Lu ou en cours : tout ce qui n'est pas dans la pile à lire. */
export const isRead = (book: Book) => book.status !== 'to-read';

export function stripHtml(s?: string | null) {
  return (s ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Critique en texte brut, avec des espaces insécables avant la ponctuation double. */
export const reviewOf = (book: Book) => stripHtml(book.comment).replace(/ (?=[:;!?»])/g, '\u00a0');

const addedOrder = new Map(allBooks.map((book, i) => [book, i]));

/** En cours d'abord, puis lectures terminées (récentes en tête), puis sans date (derniers ajouts en tête). */
export function byRecency(a: Book, b: Book) {
  const rank = (x: Book) => (x.status === 'reading' ? 0 : x.endDate ? 1 : 2);
  return rank(a) - rank(b)
    || (b.endDate ?? '').localeCompare(a.endDate ?? '')
    || addedOrder.get(b)! - addedOrder.get(a)!;
}

export const readBooks = allBooks.filter(isRead).sort(byRecency);
export const toReadBooks = allBooks.filter(b => !isRead(b))
  .sort((a, b) => addedOrder.get(b)! - addedOrder.get(a)!);

export function coverOf(book: Book): Cover & { color: string } {
  const cover = COVERS[book.id];
  if (cover) return { ...cover, color: cover.color ?? NEUTRAL };
  // Livre ajouté sans `npm run covers:refresh` : on garde l'URL d'origine
  return { src: book.imageUrl?.replace(/^http:/, 'https:') || null, color: NEUTRAL };
}

/** URL de couverture à la largeur demandée (Google et Amazon redimensionnent à la volée). */
export function coverSrc(cover: Cover, width: number) {
  return cover.src?.replace('{w}', String(width)) ?? null;
}

/** Début d'un texte, coupé en fin de phrase quand c'est possible. */
export function excerpt(text: string, max: number) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  if (end > max * 0.45) return cut.slice(0, end + 1);
  return cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,;:]+$/, '') + '…';
}

export function formatDate(date: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' }) {
  return new Date(date).toLocaleDateString('fr-FR', { timeZone: 'UTC', ...options });
}

/** « 3 lus, 1 à lire » */
export function countLabel(books: Book[]) {
  const read = books.filter(isRead).length;
  const toRead = books.length - read;
  return [read && `${read} lu${read > 1 ? 's' : ''}`, toRead && `${toRead} à lire`].filter(Boolean).join(', ');
}

/** Sépare la phrase d'attaque d'une critique du reste. Sans attaque assez courte, tout va dans `rest`. */
export function splitVerdict(text: string, max = 150) {
  const match = text.match(/^.+?[.!?…](?=\s|$)/);
  if (!match || match[0].length > max) return { verdict: null, rest: text };
  return { verdict: match[0], rest: text.slice(match[0].length).trim() };
}
