import { z } from 'zod';

export type MediaType = 'movie' | 'series' | 'documentary' | 'reality' | 'animated';
export type Status = 'watched' | 'upNext' | 'suggestion' | 'passed' | 'dismissed';
export type Rating = 'loved' | 'liked' | 'meh' | 'disliked' | null;
export type FocusTag = 'dirty-cop' | 'gangster-crime' | 'gambling' | 'time-travel';
export type PosterSource = 'tmdb' | 'tvmaze' | 'wikipedia' | 'generated' | null;
export type Source = 'legacy' | 'bulk-import' | 'discover' | 'coming-soon' | 'hunt' | 'manual' | 'random5' | 'catalog';

export const FOCUS_TAGS: FocusTag[] = ['dirty-cop', 'gangster-crime', 'gambling', 'time-travel'];
export const FOCUS_LABEL: Record<FocusTag, string> = {
  'dirty-cop': 'Dirty cops',
  'gangster-crime': 'Gangster',
  gambling: 'Gambling',
  'time-travel': 'Time travel',
};
export const MEDIA_LABEL: Record<MediaType, string> = {
  movie: 'Movie', series: 'Series', documentary: 'Doc', reality: 'Reality', animated: 'Animated',
};

export interface Title {
  id: string;
  title: string;
  altTitles: string[];
  year: number | null;
  type: MediaType;
  status: Status;
  aisleId: string;
  rating: Rating;
  note: string | null;
  sameYearPick: string | null;
  nextUp: { title: string; year: number | null } | null;
  focusTags: FocusTag[];
  genres: string[];
  keywords: string[];
  cast: string[];
  directors: string[];
  creators: string[];
  overview: string | null;
  runtimeMin: number | null;
  seasons: number | null;
  posterUrl: string | null;
  posterSource: PosterSource;
  tmdbId: number | null;
  imdbId: string | null;
  tvmazeId: number | null;
  whereToWatch: { provider: string; kind: 'flatrate' | 'free' | 'ads' | 'rent' | 'buy' }[] | null;
  becauseYouLiked: string[];
  source: Source;
  addedAt: string;
  updatedAt: string;
  enrichedAt: string | null;
  releaseDate: string | null;
  /** extra: why-text for suggestions (AI or catalog) */
  why?: string | null;
  /** extra: legacy pend flag (needs picks) */
  needsPicks?: boolean;
  network?: string | null;
  tvStatus?: string | null;
  /** extra: watched via Tonight, ask "how was it" */
  askRating?: boolean;
}

export interface Aisle { id: string; name: string; order: number; emoji?: string }
export interface Fragment {
  id: string; text: string; kind: 'unclear' | 'person';
  resolvedTitleId: string | null; candidates: string[]; lastHuntAt: string | null; hint?: string;
}
export interface DiscoverFeedback {
  titleKey: string; action: 'seen' | 'notForMe' | 'moreLikeThis' | 'added'; at: string; seedIds: string[];
  keywords?: string[]; focusTags?: FocusTag[];
}
export interface Settings {
  tmdbKey?: string; geminiKey?: string; geminiModel: string;
  theme: 'dark' | 'light' | 'system'; region: string; focusWeight: number; hideReality: boolean;
  discoverCount: number; services: string[]; lastBackupAt?: string; lastPoolSyncAt?: string;
  firstImportDone?: boolean; coachDismissed?: boolean; seededFromBundle?: boolean; installedAt?: string; lastExportAt?: string; welcomeSeen?: boolean;
}
export const DEFAULT_SETTINGS: Settings = {
  geminiModel: 'gemini-2.5-flash', theme: 'dark', region: 'US', focusWeight: 0.7, hideReality: false,
  discoverCount: 8, services: [],
};

export interface CleanupEntry { at: string; removed: string[]; strippedRefs: string[]; droppedOrphans: string[]; borderline: string[] }

export interface ExportV2 {
  app: 'kenneths-watchlist'; v: 2; exportedAt: string; titles: Title[]; aisles: Aisle[];
  fragments: Fragment[]; feedback: DiscoverFeedback[]; settings: Omit<Settings, 'tmdbKey' | 'geminiKey'>;
  seenSuggestionKeys: string[]; cleanupLog?: CleanupEntry[];
}

// Loose zod validation for v2 imports (we accept extra fields).
export const TitleSchema = z.object({
  id: z.string(), title: z.string(), year: z.number().nullable(), type: z.string(), status: z.string(),
  aisleId: z.string(),
}).passthrough();
export const ExportV2Schema = z.object({
  app: z.literal('kenneths-watchlist'), v: z.literal(2), titles: z.array(TitleSchema), aisles: z.array(z.any()),
}).passthrough();

export function blankTitle(p: Partial<Title> & { title: string }): Title {
  const now = new Date().toISOString();
  return {
    id: '', altTitles: [], year: null, type: 'movie', status: 'suggestion', aisleId: '', rating: null,
    note: null, sameYearPick: null, nextUp: null, focusTags: [], genres: [], keywords: [], cast: [],
    directors: [], creators: [], overview: null, runtimeMin: null, seasons: null, posterUrl: null,
    posterSource: null, tmdbId: null, imdbId: null, tvmazeId: null, whereToWatch: null, becauseYouLiked: [],
    source: 'manual', addedAt: now, updatedAt: now, enrichedAt: null, releaseDate: null,
    ...p,
  };
}
