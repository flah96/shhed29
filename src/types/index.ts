import type { Timestamp } from 'firebase/firestore';

export type ContentStatus = 'draft' | 'published';
export type FeedFormat = 'auto' | 'json' | 'rss';

export interface SiteSettings {
  contactEmail: string;
  gaMeasurementId: string;
  searchConsoleCode: string;
  updatedAt: Timestamp | null;
  updatedBy: string;
}

export interface CustomSection {
  id: string;
  name: string;
  sortOrder: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface FeedSource {
  id: string;
  feedUrl: string;
  format: FeedFormat;
  sectionId: string;
  autoPublish: boolean;
  active: boolean;
  lastSyncedAt: Timestamp | null;
  lastSyncSummary: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Listing {
  id: string;
  feedId: string;
  externalId: string;
  externalUrl: string;
  title: string;
  description: string;
  imageUrl: string;
  videoUrl: string;
  mediaUrls: string[];
  sectionId: string;
  status: ContentStatus;
  publishedAt: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}
