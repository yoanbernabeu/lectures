import type { Book } from '../types/book';
import { reviewOf } from './books';

/** Les `count` mois qui finissent par celui de la dernière lecture, du plus récent au plus ancien, sans les mois vides. */
export function lastMonths(finished: Book[], count: number) {
  const dated = finished.filter(b => b.endDate).sort((a, b) => b.endDate!.localeCompare(a.endDate!));
  const latest = dated[0]?.endDate;
  if (!latest) return [];
  const [year, month] = latest.split('-').map(Number);
  return Array.from({ length: count }, (_, i) => {
    const key = new Date(Date.UTC(year, month - 1 - i, 1)).toISOString().slice(0, 7);
    return { key, books: dated.filter(b => b.endDate!.startsWith(key)) };
  }).filter(m => m.books.length > 0);
}

/** Un coup de cœur commenté, qui change à chaque nouveau livre terminé. */
export function pickFavorite(favorites: Book[], finishedCount: number, exclude: Book[]) {
  const candidates = favorites.filter(b => reviewOf(b) && !exclude.includes(b));
  return candidates[finishedCount % candidates.length] as Book | undefined;
}
