import type { Book } from '../types/book';
import { bookUrl, formatDate, readBooks, reviewOf, toReadBooks } from '../utils/books';
import { genreLabel } from '../utils/genres';

const SITE = 'https://lectures.yoandev.co';

const byline = (book: Book) => `${book.title}, par ${(book.authors ?? []).join(', ') || 'auteur inconnu'}`;
const genresOf = (book: Book) => (book.genres ?? []).map(genreLabel).join(', ');

function entry(book: Book) {
  const review = reviewOf(book);
  const status = book.status === 'reading' ? 'en cours de lecture'
    : book.abandoned ? 'abandonné, pas lu jusqu\'au bout'
    : book.endDate ? `lu en ${formatDate(book.endDate, { month: 'long', year: 'numeric' })}` : 'lu';
  return [
    `### ${byline(book)}`,
    `- Statut : ${status}`,
    `- Note : ${book.rating ? `${book.rating}/5` : 'aucune'}${book.favorite ? ', coup de cœur' : ''}`,
    genresOf(book) && `- Genres : ${genresOf(book)}`,
    `- Critique : ${review || 'aucune'}`,
    `- Fiche : ${SITE}${bookUrl(book)}`,
  ].filter(Boolean).join('\n');
}

/** Tout le journal en un seul texte, à donner à lire à une IA (voir la page /conseil/). */
export function GET() {
  const text = `# Journal de lecture de Yoan Bernabeu

Source : ${SITE}/
Ce fichier contient ${readBooks.length} livres lus ou en cours, avec notes sur 5 et critiques personnelles, puis ${toReadBooks.length} livres pas encore lus.
Quand la critique ou la note vaut « aucune », Yoan n'a pas donné son avis : ne pas le deviner.

## Livres lus ou en cours

${readBooks.map(entry).join('\n\n')}

## Pile à lire

Yoan n'a pas encore lu ces livres : il ne les recommande pas, il n'en a pas d'avis.

${toReadBooks.map(b => `- ${byline(b)}${genresOf(b) ? ` (${genresOf(b)})` : ''}`).join('\n')}
`;
  return new Response(text, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
