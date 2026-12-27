import { allBooks, bookUrl, coverOf, coverSrc, isRead, reviewOf } from '../utils/books';
import { fetchGoogleBooksData } from '../utils/googleBooks';
import { genreKeywords } from '../utils/genres';
import { seriesOf } from '../utils/series';
import type { SearchEntry } from '../scripts/search';

// Index de la recherche globale, chargé à la première ouverture seulement
export async function GET() {
  const entries: SearchEntry[] = await Promise.all(allBooks.map(async (book) => {
    const cover = coverOf(book);
    return {
      title: book.title,
      authors: (book.authors ?? []).join(', '),
      genres: genreKeywords(book.genres),
      series: seriesOf(book)?.name ?? '',
      publisher: (await fetchGoogleBooksData(book.googleBooksId))?.publisher ?? '',
      review: reviewOf(book),
      url: bookUrl(book),
      cover: coverSrc(cover, 100),
      color: cover.color,
      toRead: !isRead(book),
      rating: book.rating || null,
    };
  }));
  return new Response(JSON.stringify(entries), { headers: { 'Content-Type': 'application/json' } });
}
