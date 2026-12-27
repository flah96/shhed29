import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { FALLBACK_OG_IMAGE } from '../lib/constants';
import { useCatalog } from '../context/CatalogContext';

interface SeoHeadProps {
  title: string;
  description: string;
  image?: string;
  noIndex?: boolean;
  type?: 'website' | 'article';
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
}

function upsertMeta(selector: string, attrs: Record<string, string>) {
  let el = document.head.querySelector(selector) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    document.head.appendChild(el);
  }
  Object.entries(attrs).forEach(([k, v]) => el!.setAttribute(k, v));
}

function upsertLink(rel: string, href: string) {
  let el = document.head.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.rel = rel;
    document.head.appendChild(el);
  }
  el.href = href;
}

export function SeoHead({
  title,
  description,
  image,
  noIndex = false,
  type = 'website',
  jsonLd,
}: SeoHeadProps) {
  const location = useLocation();
  const { settings } = useCatalog();

  useEffect(() => {
    const fullTitle = title.includes('سدنويا') ? title : `${title} | سدنويا`;
    const canonicalUrl = `${window.location.origin}${location.pathname}`;
    const ogImage =
      image && image.startsWith('https://')
        ? image
        : `${window.location.origin}${image || FALLBACK_OG_IMAGE}`;

    document.title = fullTitle;
    upsertMeta('meta[name="description"]', { name: 'description', content: description });
    upsertMeta('meta[name="robots"]', {
      name: 'robots',
      content: noIndex ? 'noindex, nofollow' : 'index, follow',
    });

    upsertLink('canonical', canonicalUrl);

    upsertMeta('meta[property="og:type"]', { property: 'og:type', content: type });
    upsertMeta('meta[property="og:title"]', { property: 'og:title', content: fullTitle });
    upsertMeta('meta[property="og:description"]', {
      property: 'og:description',
      content: description,
    });
    upsertMeta('meta[property="og:url"]', { property: 'og:url', content: canonicalUrl });
    upsertMeta('meta[property="og:image"]', { property: 'og:image', content: ogImage });
    upsertMeta('meta[property="og:site_name"]', {
      property: 'og:site_name',
      content: 'سدنويا | Sudnoya',
    });

    upsertMeta('meta[name="twitter:card"]', {
      name: 'twitter:card',
      content: 'summary_large_image',
    });
    upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title', content: fullTitle });
    upsertMeta('meta[name="twitter:description"]', {
      name: 'twitter:description',
      content: description,
    });
    upsertMeta('meta[name="twitter:image"]', { name: 'twitter:image', content: ogImage });

    // Optional Google Search Console verification code (Firestore settings or optional Vite env)
    const verificationCode =
      settings.searchConsoleCode?.trim() ||
      (import.meta.env.VITE_GOOGLE_SITE_VERIFICATION as string | undefined)?.trim() ||
      '';
    if (verificationCode) {
      upsertMeta('meta[name="google-site-verification"]', {
        name: 'google-site-verification',
        content: verificationCode,
      });
    }

    // Optional GA4 loader (only if real measurement ID configured by admin or optional Vite env)
    const gaId =
      settings.gaMeasurementId?.trim() ||
      (import.meta.env.VITE_GA_MEASUREMENT_ID as string | undefined)?.trim() ||
      '';
    if (gaId && /^G-[A-Z0-9]+$/i.test(gaId) && !noIndex) {
      const existingScript = document.getElementById('sudnoya-ga4');
      if (!existingScript) {
        const s = document.createElement('script');
        s.id = 'sudnoya-ga4';
        s.async = true;
        s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
        document.head.appendChild(s);
        const w = window as unknown as { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };
        w.dataLayer = w.dataLayer || [];
        w.gtag = (...args: unknown[]) => {
          w.dataLayer?.push(args);
        };
        w.gtag('js', new Date());
        w.gtag('config', gaId);
      }
    }

    // Structured data JSON-LD
    document.head
      .querySelectorAll('script[data-sudnoya-jsonld="true"]')
      .forEach((node) => node.remove());

    if (jsonLd) {
      const list = Array.isArray(jsonLd) ? jsonLd : [jsonLd];
      list.forEach((schema) => {
        const script = document.createElement('script');
        script.type = 'application/ld+json';
        script.setAttribute('data-sudnoya-jsonld', 'true');
        script.textContent = JSON.stringify(schema);
        document.head.appendChild(script);
      });
    }
  }, [title, description, image, noIndex, type, jsonLd, location.pathname, settings.searchConsoleCode, settings.gaMeasurementId]);

  return null;
}
