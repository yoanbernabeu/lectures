const LABELS: Record<string, string> = {
  'sci-fi': 'Science-fiction',
  'space-opera': 'Space opera',
  'post-apo': 'Post-apocalyptique',
  'non-fiction': 'Non-fiction',
  'self-help': 'Développement personnel',
};

/** Autres façons de chercher un genre. */
const SYNONYMS: Record<string, string> = {
  'sci-fi': 'sci-fi sf scifi anticipation',
  'post-apo': 'post-apo postapo',
  'self-help': 'self-help',
  tech: 'technologie informatique',
  business: 'entreprise',
};

export const genreLabel = (genre: string) =>
  LABELS[genre] ?? genre.charAt(0).toUpperCase() + genre.slice(1);

export const genreKeywords = (genres: string[] = []) =>
  genres.map(g => `${genreLabel(g)} ${SYNONYMS[g] ?? ''}`).join(' ');
