import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { defaultSettings, fetchPublicSettings } from '../lib/firestoreService';
import { fetchPublishedListings } from '../lib/listingsFirestoreService';
import type { Listing, SiteSettings } from '../types';

interface CatalogContextValue {
  settings: SiteSettings;
  listings: Listing[];
  loading: boolean;
  error: string | null;
  refreshPublicCatalog: () => Promise<void>;
}

const CatalogContext = createContext<CatalogContextValue | null>(null);

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<SiteSettings>(defaultSettings());
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshPublicCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [s, l] = await Promise.all([
        fetchPublicSettings().catch(() => defaultSettings()),
        fetchPublishedListings(300).catch(() => [] as Listing[]),
      ]);
      setSettings(s);
      setListings(l);
    } catch {
      setError('تعذر تحميل البيانات حالياً. تحقق من اتصال الإنترنت وحاول مجدداً.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshPublicCatalog();
  }, [refreshPublicCatalog]);

  const value = useMemo<CatalogContextValue>(
    () => ({
      settings,
      listings,
      loading,
      error,
      refreshPublicCatalog,
    }),
    [settings, listings, loading, error, refreshPublicCatalog],
  );

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
}

export function useCatalog(): CatalogContextValue {
  const ctx = useContext(CatalogContext);
  if (!ctx) throw new Error('useCatalog must be used inside CatalogProvider');
  return ctx;
}
