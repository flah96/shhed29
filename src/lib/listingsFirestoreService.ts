import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import type {
  ContentStatus,
  CustomSection,
  FeedFormat,
  FeedSource,
  Listing,
} from '../types';
import type { ParsedFeedListing } from './feedSyncService';
import { db, handleFirestoreError, OperationType } from './firebase';
import { sanitizeId } from './format';

function safeHttpsUrl(url: string | undefined): string {
  const trimmed = (url || '').trim();
  return trimmed.startsWith('https://') && trimmed.length <= 500 ? trimmed : '';
}

function mapSection(id: string, d: Record<string, unknown>): CustomSection {
  return {
    id,
    name: String(d.name || ''),
    sortOrder: typeof d.sortOrder === 'number' && Number.isFinite(d.sortOrder) ? d.sortOrder : 0,
    createdAt: (d.createdAt as Timestamp) || null,
    updatedAt: (d.updatedAt as Timestamp) || null,
  };
}

function mapFeedSource(id: string, d: Record<string, unknown>): FeedSource {
  return {
    id,
    feedUrl: String(d.feedUrl || ''),
    format: (d.format as FeedFormat) || 'auto',
    sectionId: String(d.sectionId || ''),
    autoPublish: Boolean(d.autoPublish),
    active: d.active !== false,
    lastSyncedAt: (d.lastSyncedAt as Timestamp) || null,
    lastSyncSummary: String(d.lastSyncSummary || ''),
    createdAt: (d.createdAt as Timestamp) || null,
    updatedAt: (d.updatedAt as Timestamp) || null,
  };
}

function sanitizeMediaUrls(urls: unknown): string[] {
  if (!Array.isArray(urls)) return [];
  const out: string[] = [];
  for (const item of urls) {
    if (typeof item !== 'string') continue;
    const valid = safeHttpsUrl(item);
    if (valid && !out.includes(valid)) {
      out.push(valid);
      if (out.length >= 8) break;
    }
  }
  return out;
}

function mapListing(id: string, d: Record<string, unknown>): Listing {
  return {
    id,
    feedId: String(d.feedId || ''),
    externalId: String(d.externalId || ''),
    externalUrl: String(d.externalUrl || ''),
    title: String(d.title || ''),
    description: String(d.description || ''),
    imageUrl: String(d.imageUrl || ''),
    videoUrl: String(d.videoUrl || ''),
    mediaUrls: sanitizeMediaUrls(d.mediaUrls),
    sectionId: String(d.sectionId || ''),
    status: (d.status as ContentStatus) || 'draft',
    publishedAt: (d.publishedAt as Timestamp) || null,
    createdAt: (d.createdAt as Timestamp) || null,
    updatedAt: (d.updatedAt as Timestamp) || null,
  };
}

export async function fetchSections(): Promise<CustomSection[]> {
  try {
    const snap = await getDocs(query(collection(db, 'sections'), limit(100)));
    return snap.docs
      .map((d) => mapSection(d.id, d.data()))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'sections');
  }
}

export async function saveSection(
  input: { id: string; name: string; sortOrder: number },
  isNew: boolean,
): Promise<string> {
  const id = sanitizeId(input.id || `sec-${Date.now()}`).slice(0, 100);
  const path = `sections/${id}`;
  const payload = {
    id,
    name: input.name.trim().slice(0, 100),
    sortOrder: Math.max(0, Math.min(10000, Math.round(input.sortOrder))),
    updatedAt: serverTimestamp(),
  };
  try {
    if (isNew) {
      await setDoc(doc(db, 'sections', id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      const { id: _ignore, ...updatePayload } = payload;
      void _ignore;
      await updateDoc(doc(db, 'sections', id), updatePayload);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteSection(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'sections', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `sections/${id}`);
  }
}

export async function fetchPublishedListings(maxCount = 200): Promise<Listing[]> {
  try {
    const q = query(
      collection(db, 'listings'),
      where('status', '==', 'published'),
      limit(maxCount),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapListing(d.id, d.data()))
      .sort((a, b) => (b.updatedAt?.toMillis() || 0) - (a.updatedAt?.toMillis() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'listings');
  }
}

export async function fetchListingById(id: string): Promise<Listing | null> {
  try {
    const snap = await getDoc(doc(db, 'listings', id));
    if (!snap.exists()) return null;
    return mapListing(snap.id, snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `listings/${id}`);
  }
}

export async function fetchAllListingsAdmin(): Promise<Listing[]> {
  try {
    const q = query(
      collection(db, 'listings'),
      orderBy('updatedAt', 'desc'),
      limit(500),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapListing(d.id, d.data()));
  } catch (error) {
    try {
      const snap = await getDocs(query(collection(db, 'listings'), limit(500)));
      return snap.docs
        .map((d) => mapListing(d.id, d.data()))
        .sort((a, b) => (b.updatedAt?.toMillis() || 0) - (a.updatedAt?.toMillis() || 0));
    } catch {
      handleFirestoreError(error, OperationType.LIST, 'listings');
    }
  }
}

export interface SaveListingInput {
  id: string;
  feedId?: string;
  externalId?: string;
  externalUrl?: string;
  title: string;
  description?: string;
  imageUrl?: string;
  videoUrl?: string;
  mediaUrls?: string[];
  sectionId?: string;
  status: ContentStatus;
}

export async function saveListing(input: SaveListingInput, isNew: boolean): Promise<void> {
  const id = sanitizeId(input.id).slice(0, 128);
  const path = `listings/${id}`;
  const payload = {
    id,
    feedId: (input.feedId || '').slice(0, 100),
    externalId: (input.externalId || '').slice(0, 128),
    externalUrl: safeHttpsUrl(input.externalUrl),
    title: input.title.trim().slice(0, 200),
    description: (input.description || '').trim().slice(0, 3000),
    imageUrl: safeHttpsUrl(input.imageUrl),
    videoUrl: safeHttpsUrl(input.videoUrl),
    mediaUrls: sanitizeMediaUrls(input.mediaUrls),
    sectionId: (input.sectionId || '').trim().slice(0, 100),
    status: input.status,
    publishedAt: input.status === 'published' ? serverTimestamp() : null,
    updatedAt: serverTimestamp(),
  };

  const isPermissionDenied = (err: unknown): boolean => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    return code.includes('permission-denied');
  };

  try {
    if (isNew) {
      await setDoc(doc(db, 'listings', id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      const { id: _ignore, ...updatePayload } = payload;
      void _ignore;
      await updateDoc(doc(db, 'listings', id), updatePayload);
    }
  } catch (error) {
    if (isPermissionDenied(error)) {
      const legacyCompat = {
        ...payload,
        sourceName: '-',
        category: 'general',
        listingType: 'post',
        city: '-',
        currency: 'SDG',
      };
      try {
        if (isNew) {
          await setDoc(doc(db, 'listings', id), {
            ...legacyCompat,
            createdAt: serverTimestamp(),
          });
          return;
        }
        const { id: _ignore, ...updateCompat } = legacyCompat;
        void _ignore;
        await updateDoc(doc(db, 'listings', id), updateCompat);
        return;
      } catch (retryError) {
        handleFirestoreError(retryError, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
      }
    }
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteListing(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'listings', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `listings/${id}`);
  }
}

export async function deleteAllListingsAdmin(): Promise<number> {
  const all = await fetchAllListingsAdmin();
  for (const item of all) {
    await deleteListing(item.id);
  }
  return all.length;
}

export async function fetchFeedSourcesAdmin(): Promise<FeedSource[]> {
  try {
    const snap = await getDocs(query(collection(db, 'feedSources'), limit(50)));
    return snap.docs
      .map((d) => mapFeedSource(d.id, d.data()))
      .sort((a, b) => (b.updatedAt?.toMillis() || 0) - (a.updatedAt?.toMillis() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'feedSources');
  }
}

export interface SaveFeedSourceInput {
  id: string;
  feedUrl: string;
  format: FeedFormat;
  sectionId: string;
  autoPublish: boolean;
  active: boolean;
}

export async function saveFeedSource(
  input: SaveFeedSourceInput,
  isNew: boolean,
): Promise<string> {
  const id = sanitizeId(input.id || `feed-${Date.now()}`).slice(0, 100);
  const path = `feedSources/${id}`;
  const payload = {
    id,
    feedUrl: safeHttpsUrl(input.feedUrl),
    format: input.format,
    sectionId: (input.sectionId || '').trim().slice(0, 100),
    autoPublish: Boolean(input.autoPublish),
    active: Boolean(input.active),
    updatedAt: serverTimestamp(),
  };

  const isPermissionDenied = (err: unknown): boolean => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    return code.includes('permission-denied');
  };

  try {
    if (isNew) {
      await setDoc(doc(db, 'feedSources', id), {
        ...payload,
        lastSyncedAt: null,
        lastSyncSummary: '',
        createdAt: serverTimestamp(),
      });
    } else {
      const { id: _ignore, ...updatePayload } = payload;
      void _ignore;
      await updateDoc(doc(db, 'feedSources', id), updatePayload);
    }
    return id;
  } catch (error) {
    if (isPermissionDenied(error)) {
      const legacyCompat = {
        ...payload,
        name: '-',
        defaultCategory: 'general',
        defaultType: 'auto',
      };
      try {
        if (isNew) {
          await setDoc(doc(db, 'feedSources', id), {
            ...legacyCompat,
            lastSyncedAt: null,
            lastSyncSummary: '',
            createdAt: serverTimestamp(),
          });
          return id;
        }
        const { id: _ignore, ...updateCompat } = legacyCompat;
        void _ignore;
        await updateDoc(doc(db, 'feedSources', id), updateCompat);
        return id;
      } catch (retryError) {
        handleFirestoreError(retryError, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
      }
    }
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function recordFeedSyncError(feedId: string, message: string): Promise<void> {
  const summary = `فشل الجلب: ${message}`.slice(0, 240);
  try {
    await updateDoc(doc(db, 'feedSources', feedId), {
      lastSyncedAt: serverTimestamp(),
      lastSyncSummary: summary,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `feedSources/${feedId}`);
  }
}

export async function deleteFeedSource(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'feedSources', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `feedSources/${id}`);
  }
}

export async function syncFeedListingsToFirestore(
  source: FeedSource,
  parsedItems: ParsedFeedListing[],
  existingIds: Set<string>,
): Promise<{ added: number; updated: number }> {
  let added = 0;
  let updated = 0;

  for (const item of parsedItems) {
    const isNew = !existingIds.has(item.id);
    await saveListing(
      {
        id: item.id,
        feedId: item.feedId,
        externalId: item.externalId,
        externalUrl: item.externalUrl,
        title: item.title,
        description: item.description,
        imageUrl: item.imageUrl,
        videoUrl: item.videoUrl,
        mediaUrls: item.mediaUrls,
        sectionId: source.sectionId || '',
        status: item.status,
      },
      isNew,
    );
    existingIds.add(item.id);
    if (isNew) added += 1;
    else updated += 1;
  }

  const summary = `تم جلب ${parsedItems.length} عنصر (${added} جديد، ${updated} محدّث)`.slice(0, 240);
  try {
    await updateDoc(doc(db, 'feedSources', source.id), {
      lastSyncedAt: serverTimestamp(),
      lastSyncSummary: summary,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `feedSources/${source.id}`);
  }

  return { added, updated };
}
