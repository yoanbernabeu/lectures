export type BookStatus = 'reading' | 'finished' | 'to-read';

export interface Book {
  id: string;
  googleBooksId: string;
  babelioBookId?: string;
  /** Seulement si Google Books ne le donne pas, ou donne celui d'une autre édition */
  isbn?: string;
  /** Seulement si ni le titre ni Babelio n'indiquent la série */
  series?: { name: string; volume: number };
  status: BookStatus;
  genres?: string[];
  progress?: number;
  startDate?: string;
  endDate?: string;
  rating?: number | null;
  comment?: string | null;
  abandoned?: boolean;
  favorite?: boolean;
  title: string;
  authors: string[];
  imageUrl?: string;
  description?: string;
} 