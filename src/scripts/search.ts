/** Moteur de recherche partagé par la recherche globale et la bibliothèque. */
export interface SearchEntry {
  title: string;
  authors: string;
  genres: string;
  series: string;
  publisher: string;
  review: string;
  url: string;
  cover: string | null;
  color: string;
  toRead: boolean;
  rating: number | null;
}

const STOPWORDS = new Set(['le', 'la', 'les', 'l', 'de', 'des', 'du', 'd', 'un', 'une', 'et', 'a', 'au', 'aux', 'en']);

/** Minuscules sans accents. Garde la longueur de la chaîne, pour pouvoir surligner l'original. */
export function normalize(text: string) {
  return Array.from(text, (c) => {
    const base = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    return base.length === c.length ? base : c;
  }).join('');
}

const words = (text: string) => normalize(text).replace(/œ/g, 'oe').split(/[^a-z0-9]+/).filter(Boolean);

export function queryTokens(query: string) {
  const all = words(query);
  const useful = all.filter(w => !STOPWORDS.has(w));
  return useful.length ? useful : all;
}

/** Distance d'édition bornée (insertion, suppression, substitution, inversion de deux lettres). */
function withinDistance(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return false;
  let before: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        row[j] = Math.min(row[j], before[j - 2] + 1);
      }
    }
    if (Math.min(...row) > max) return false;
    before = prev;
    prev = row;
  }
  return prev[b.length] <= max;
}

function matchWord(token: string, word: string, fuzzy: boolean) {
  if (word === token) return 1;
  if (word.startsWith(token)) return 0.85;
  if (!fuzzy) return 0;
  if (token.length >= 3 && word.includes(token)) return 0.55;
  const max = token.length >= 8 ? 2 : token.length >= 4 ? 1 : 0;
  if (!max) return 0;
  if (withinDistance(token, word, max)) return 0.45;
  // Mot encore en cours de frappe : on compare au début du mot
  if (word.length > token.length && withinDistance(token, word.slice(0, token.length), 1)) return 0.3;
  return 0;
}

type Field = { words: string[]; weight: number; fuzzy: boolean };
export type Indexed<T> = { item: T; fields: Field[] };

export function indexEntry<T extends Pick<SearchEntry, 'title' | 'authors' | 'genres' | 'series' | 'publisher' | 'review'>>(item: T): Indexed<T> {
  return {
    item,
    fields: [
      { words: words(item.title), weight: 10, fuzzy: true },
      { words: words(item.authors), weight: 8, fuzzy: true },
      { words: words(item.series), weight: 7, fuzzy: true },
      { words: words(item.genres), weight: 5, fuzzy: true },
      { words: words(item.publisher), weight: 3, fuzzy: true },
      { words: words(item.review), weight: 2, fuzzy: false },
    ],
  };
}

/** Tous les mots cherchés doivent être trouvés, chacun dans n'importe quel champ. */
export function search<T>(index: Indexed<T>[], query: string): T[] {
  const tokens = queryTokens(query);
  if (!tokens.length) return index.map(e => e.item);
  const scored: { item: T; score: number; exact: boolean }[] = [];
  for (const { item, fields } of index) {
    let score = 0;
    let exact = true;
    const ok = tokens.every((token) => {
      let best = 0;
      let quality = 0;
      for (const field of fields) {
        for (const word of field.words) {
          const q = matchWord(token, word, field.fuzzy);
          if (q * field.weight > best) best = q * field.weight;
          if (q > quality) quality = q;
        }
      }
      score += best;
      if (quality < 0.5) exact = false;
      return best > 0;
    });
    if (ok) scored.push({ item, score, exact });
  }
  // Les approximations ne servent que si rien ne correspond vraiment
  const pool = scored.some(s => s.exact) ? scored.filter(s => s.exact) : scored;
  return pool.sort((a, b) => b.score - a.score).map(s => s.item);
}
