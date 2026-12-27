import type { Book } from '../types/book';
import { formatDate, reviewOf } from './books';
import { byVolume, seriesKey, seriesOf } from './series';

export interface ReviewGroup {
  /** Nom de la série, ou null pour un livre seul */
  series: string | null;
  books: Book[];
}

/** Réunit les tomes d'une même série (dans l'ordre des tomes), à la place du plus récent. */
export function groupBySeries(books: Book[]): ReviewGroup[] {
  const groups = new Map<string, ReviewGroup>();
  for (const book of books) {
    const key = seriesKey(book) ?? book.id;
    const group = groups.get(key);
    if (group) group.books.push(book);
    else groups.set(key, { series: seriesOf(book)?.name ?? null, books: [book] });
  }
  return [...groups.values()].map(({ series, books }) =>
    books.length > 1
      ? { series, books: books.sort(byVolume) }
      : { series: null, books });
}

/** Les `count` mois qui finissent par celui de la dernière lecture, dans l'ordre, mois sans lecture compris. */
export function lastMonths(finished: Book[], count: number) {
  const dated = finished.filter(b => b.endDate).sort((a, b) => a.endDate!.localeCompare(b.endDate!));
  const latest = dated.at(-1)?.endDate;
  if (!latest) return [];
  const [year, month] = latest.split('-').map(Number);
  return Array.from({ length: count }, (_, i) => {
    const key = new Date(Date.UTC(year, month - count + i, 1)).toISOString().slice(0, 7);
    return { key, books: dated.filter(b => b.endDate!.startsWith(key)) };
  });
}

/** Un coup de cœur commenté, qui change à chaque nouveau livre terminé. */
export function pickFavorite(favorites: Book[], finishedCount: number, exclude: Book[]) {
  const candidates = favorites.filter(b => reviewOf(b) && !exclude.includes(b));
  return candidates[finishedCount % candidates.length] as Book | undefined;
}
