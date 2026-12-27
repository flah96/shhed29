import type { FeedSource } from '../types';
import { getFeedDisplayLabel, sanitizeId } from './format';
import { findFirstVideoUrlInText, getVideoThumbnail, looksLikeVideoUrl } from './mediaUtils';

export interface ParsedFeedListing {
  id: string;
  feedId: string;
  externalId: string;
  externalUrl: string;
  title: string;
  description: string;
  imageUrl: string;
  videoUrl: string;
  mediaUrls: string[];
  status: 'draft' | 'published';
}

function clamp(text: string, maxLen: number): string {
  const cleaned = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1).trim()}…` : cleaned;
}

function safeHttps(url: unknown, baseUrl?: string): string {
  if (typeof url !== 'string') return '';
  let trimmed = url.trim().replace(/&amp;/g, '&');
  if (!trimmed || trimmed.length > 500) return '';
  if (trimmed.startsWith('//')) trimmed = `https:${trimmed}`;
  else if (trimmed.startsWith('http://')) trimmed = `https://${trimmed.slice(7)}`;
  try {
    const parsed = baseUrl ? new URL(trimmed, baseUrl) : new URL(trimmed);
    if (parsed.protocol === 'http:') parsed.protocol = 'https:';
    if (parsed.protocol !== 'https:') return '';
    const out = parsed.toString();
    return out.length <= 500 ? out : '';
  } catch {
    return '';
  }
}

function simpleHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function buildListingId(feedId: string, externalKey: string): string {
  const prefix = sanitizeId(feedId).slice(0, 32) || 'feed';
  const suffix = sanitizeId(externalKey).slice(0, 60);
  if (suffix && suffix.length >= 3) {
    return `${prefix}-${suffix}-${simpleHash(externalKey)}`.slice(0, 120);
  }
  return `${prefix}-${simpleHash(externalKey)}`.slice(0, 120);
}

function normalizeImageUrl(raw: unknown, baseUrl?: string): string {
  const out = safeHttps(raw, baseUrl);
  if (!out) return '';
  if (/(sprite|favicon|1x1|blank\.|spacer\.|placeholder|no[-_]?image|default[-_]?avatar|logo\.(png|svg|webp))/i.test(out)) {
    return '';
  }
  return out;
}

const IMAGE_KEY_REGEX = /(image|img|photo|pic|thumb|cover|gallery|media|attachment|poster|banner|src)/i;
const IMAGE_EXT_REGEX = /\.(?:jpe?g|png|webp|gif|avif)(?:\?|$)/i;

function extractImagesFromText(text: string, found: string[], baseUrl?: string): void {
  if (!text || found.length >= 8) return;
  const imgTagRegex = /(?:src|data-src|data-lazy-src)=["']([^"']+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = imgTagRegex.exec(text)) !== null && found.length < 8) {
    const valid = normalizeImageUrl(m[1], baseUrl);
    if (valid && !found.includes(valid)) found.push(valid);
  }
  const urlRegex = /(?:https?:)?\/\/[^\s"'<>\\)]+/gi;
  while ((m = urlRegex.exec(text)) !== null && found.length < 8) {
    const candidate = m[0].replace(/[).,;]+$/, '');
    if (IMAGE_EXT_REGEX.test(candidate) || /cloudinary|imgur|s3\.amazonaws|cloudfront|imagekit|cdn/i.test(candidate)) {
      const valid = normalizeImageUrl(candidate, baseUrl);
      if (valid && !found.includes(valid)) found.push(valid);
    }
  }
}

function collectImagesRecursive(
  val: unknown,
  found: string[],
  keyHint: string,
  depth: number,
  baseUrl?: string,
): void {
  if (found.length >= 8 || depth > 3 || val === null || val === undefined) return;
  if (typeof val === 'string') {
    if (IMAGE_KEY_REGEX.test(keyHint)) {
      if (val.includes('<img') || (val.includes(',') && val.includes('http'))) {
        extractImagesFromText(val, found, baseUrl);
      } else {
        const valid = normalizeImageUrl(val, baseUrl);
        if (valid && !found.includes(valid)) found.push(valid);
      }
    } else if (val.includes('<img') || IMAGE_EXT_REGEX.test(val)) {
      extractImagesFromText(val, found, baseUrl);
    }
    return;
  }
  if (Array.isArray(val)) {
    for (const entry of val) {
      collectImagesRecursive(entry, found, keyHint, depth + 1, baseUrl);
      if (found.length >= 8) break;
    }
    return;
  }
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    for (const [k, v] of Object.entries(obj)) {
      if (/token|secret|password|apikey/i.test(k)) continue;
      collectImagesRecursive(v, found, k || keyHint, depth + 1, baseUrl);
      if (found.length >= 8) break;
    }
  }
}

function extractImages(item: Record<string, unknown>, baseUrl?: string): string[] {
  const found: string[] = [];
  const priorityKeys = [
    'image', 'imageUrl', 'image_url', 'imageUrls', 'image_urls', 'images',
    'photo', 'photos', 'photoUrl', 'photo_url', 'picture', 'pictures',
    'img', 'imgUrl', 'img_url', 'imgSrc', 'thumbnail', 'thumbnailUrl',
    'thumbnail_url', 'thumb', 'thumbs', 'cover', 'coverImage', 'cover_image',
    'coverUrl', 'ogImage', 'og_image', 'mainImage', 'main_image',
    'featuredImage', 'featured_image', 'media', 'mediaUrls', 'media_urls',
    'gallery', 'attachments', 'imageLink', 'image_link',
  ];
  for (const key of priorityKeys) {
    if (key in item) {
      collectImagesRecursive(item[key], found, key, 0, baseUrl);
      if (found.length >= 8) break;
    }
  }
  if (found.length === 0) {
    collectImagesRecursive(item, found, '', 0, baseUrl);
  }
  return found;
}

function extractVideoUrl(
  item: Record<string, unknown>,
  externalUrl: string,
  textFallback: string,
  baseUrl?: string,
): string {
  const directCandidates = [
    item.videoUrl,
    item.video_url,
    item.video,
    item.youtubeUrl,
    item.embedUrl,
    item.mediaUrl,
  ];
  for (const c of directCandidates) {
    if (typeof c === 'string') {
      const valid = safeHttps(c, baseUrl);
      if (valid) return valid;
    } else if (c && typeof c === 'object') {
      const obj = c as Record<string, unknown>;
      const valid = safeHttps(obj.url || obj.src || obj.embedUrl, baseUrl);
      if (valid) return valid;
    }
  }
  if (externalUrl && looksLikeVideoUrl(externalUrl)) return externalUrl;
  return findFirstVideoUrlInText(textFallback);
}

function formatUnknownObjectLines(item: Record<string, unknown>): string {
  const lines: string[] = [];
  for (const [key, val] of Object.entries(item)) {
    if (key.startsWith('#') || /token|secret|password|apikey/i.test(key)) continue;
    if (val === null || val === undefined || val === '') continue;
    if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
      const cleaned = clamp(String(val), 400);
      if (cleaned) lines.push(`${key}: ${cleaned}`);
    } else if (Array.isArray(val)) {
      const simple = val
        .filter((x) => typeof x === 'string' || typeof x === 'number')
        .slice(0, 6)
        .map((x) => clamp(String(x), 120))
        .join('، ');
      if (simple) lines.push(`${key}: ${simple}`);
    }
    if (lines.length >= 16) break;
  }
  return clamp(lines.join('\n'), 3000);
}

function parseJsonFeed(rawText: string, source: FeedSource): ParsedFeedListing[] {
  const parsed = JSON.parse(rawText) as unknown;
  const fallbackLabel = getFeedDisplayLabel(source.feedUrl, source.id);

  let items: unknown[] = [];
  if (Array.isArray(parsed)) {
    items = parsed;
  } else if (typeof parsed === 'object' && parsed !== null) {
    const obj = parsed as Record<string, unknown>;
    if (obj.error && typeof obj.error === 'object') {
      const errObj = obj.error as Record<string, unknown>;
      throw new Error(`أرجع الرابط رسالة خطأ: ${String(errObj.message || errObj.type || 'خطأ غير معروف')}`);
    }
    const candidate =
      obj.listings || obj.items || obj.results || obj.data || obj.entries || obj.posts;
    if (Array.isArray(candidate)) {
      items = candidate;
    } else if (candidate && typeof candidate === 'object') {
      const nested = candidate as Record<string, unknown>;
      const nestedArr = nested.items || nested.listings || nested.data || nested.posts;
      if (Array.isArray(nestedArr)) {
        items = nestedArr;
      } else {
        items = [obj];
      }
    } else {
      items = [obj];
    }
  } else {
    const text = clamp(String(parsed ?? ''), 3000);
    if (!text) return [];
    return [
      {
        id: buildListingId(source.id, text.slice(0, 60)),
        feedId: source.id,
        externalId: simpleHash(text),
        externalUrl: safeHttps(source.feedUrl),
        title: clamp(fallbackLabel, 200),
        description: text,
        imageUrl: '',
        videoUrl: findFirstVideoUrlInText(text),
        mediaUrls: [],
        status: source.autoPublish ? 'published' : 'draft',
      },
    ];
  }

  const out: ParsedFeedListing[] = [];
  let idx = 0;

  for (const rawItem of items) {
    idx += 1;
    if (rawItem === null || rawItem === undefined) continue;

    if (typeof rawItem !== 'object') {
      const valText = clamp(String(rawItem), 3000);
      if (!valText) continue;
      out.push({
        id: buildListingId(source.id, `${idx}-${valText.slice(0, 40)}`),
        feedId: source.id,
        externalId: `${idx}-${simpleHash(valText)}`,
        externalUrl: safeHttps(source.feedUrl),
        title: clamp(valText, 120),
        description: valText,
        imageUrl: '',
        videoUrl: findFirstVideoUrlInText(valText),
        mediaUrls: [],
        status: source.autoPublish ? 'published' : 'draft',
      });
      continue;
    }

    const item = rawItem as Record<string, unknown>;
    if (item['#error'] === true) continue;

    const meta =
      item.meta && typeof item.meta === 'object'
        ? (item.meta as Record<string, unknown>)
        : {};
    const externalUrl = safeHttps(
      item.url || item.link || item.externalUrl || item.permalink || item.pageUrl || item.href,
      source.feedUrl || undefined,
    );
    const rawTitleInput = clamp(
      String(
        item.title ||
          item.name ||
          item.headline ||
          item.listingTitle ||
          item.subject ||
          item.pageTitle ||
          item.h1 ||
          meta.title ||
          '',
      ),
      1000,
    );
    let description = clamp(
      String(
        item.description ||
          item.summary ||
          item.details ||
          item.body ||
          item.text ||
          item.content ||
          meta.description ||
          '',
      ),
      3000,
    );

    const images = extractImages(item, externalUrl || source.feedUrl || undefined);
    const videoUrl = extractVideoUrl(
      item,
      externalUrl,
      `${description} ${JSON.stringify(item).slice(0, 1000)}`,
      externalUrl || source.feedUrl || undefined,
    );
    const imageUrl = images[0] || getVideoThumbnail(videoUrl);

    let title = rawTitleInput;
    if (!title) {
      const formatted = formatUnknownObjectLines(item);
      if (!formatted && !imageUrl && !videoUrl) continue;
      if (!description) description = formatted;
      const firstStringVal = Object.entries(item).find(
        ([k, v]) => !k.startsWith('#') && typeof v === 'string' && v.trim().length > 2 && !v.trim().startsWith('http'),
      );
      title = clamp(
        firstStringVal ? String(firstStringVal[1]) : `${fallbackLabel} — منشور ${idx}`,
        200,
      );
    }

    const externalIdRaw = String(item.id || item.externalId || item.sku || externalUrl || `${title}-${idx}`);

    out.push({
      id: buildListingId(source.id, externalIdRaw),
      feedId: source.id,
      externalId: clamp(externalIdRaw, 128),
      externalUrl,
      title: clamp(title, 200),
      description: clamp(description, 3000),
      imageUrl,
      videoUrl,
      mediaUrls: images,
      status: source.autoPublish ? 'published' : 'draft',
    });
  }

  return out;
}

function findXmlElementsByLocalName(node: Element, localName: string): Element[] {
  const results: Element[] = [];
  const all = node.getElementsByTagName('*');
  for (let i = 0; i < all.length; i += 1) {
    const el = all[i];
    if (el.localName === localName || el.tagName.endsWith(`:${localName}`)) {
      results.push(el);
    }
  }
  return results;
}

function parseXmlFeed(rawText: string, source: FeedSource): ParsedFeedListing[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawText, 'application/xml');
  if (doc.querySelector('parsererror')) {
    return parseUnknownTextOrHtmlFeed(rawText, source);
  }

  const fallbackLabel = getFeedDisplayLabel(source.feedUrl, source.id);
  const nodes = Array.from(doc.querySelectorAll('item, entry'));
  if (nodes.length === 0) {
    const plain = clamp(doc.documentElement?.textContent || '', 3000);
    if (!plain) return [];
    return [
      {
        id: buildListingId(source.id, source.feedUrl || plain.slice(0, 50)),
        feedId: source.id,
        externalId: simpleHash(plain),
        externalUrl: safeHttps(source.feedUrl),
        title: clamp(fallbackLabel, 200),
        description: plain,
        imageUrl: '',
        videoUrl: findFirstVideoUrlInText(plain),
        mediaUrls: [],
        status: source.autoPublish ? 'published' : 'draft',
      },
    ];
  }

  const out: ParsedFeedListing[] = [];

  for (const node of nodes) {
    const title = clamp(node.querySelector('title')?.textContent || '', 200);
    if (!title) continue;

    const rawDescHtml =
      node.querySelector('description, summary, content')?.textContent ||
      findXmlElementsByLocalName(node, 'encoded')[0]?.textContent ||
      '';
    const description = clamp(rawDescHtml, 3000);

    const linkEls = Array.from(node.querySelectorAll('link'));
    const primaryLink =
      linkEls.find((el) => (el.getAttribute('rel') || 'alternate') === 'alternate') || linkEls[0];
    const rawLink = primaryLink?.getAttribute('href') || primaryLink?.textContent || '';
    const externalUrl = safeHttps(rawLink, source.feedUrl || undefined);

    const ytVideoId = (
      findXmlElementsByLocalName(node, 'videoId')[0]?.textContent ||
      ''
    ).trim();
    const guid = (node.querySelector('guid, id')?.textContent || externalUrl || title).trim();

    const foundImages: string[] = [];
    const base = externalUrl || source.feedUrl || undefined;
    let videoUrl = '';

    if (ytVideoId && /^[a-zA-Z0-9_-]{11}$/.test(ytVideoId)) {
      videoUrl = `https://www.youtube.com/watch?v=${ytVideoId}`;
    }

    // Check <enclosure> and Atom <link rel="enclosure">
    const enclosureEls = [
      ...Array.from(node.querySelectorAll('enclosure[url]')),
      ...linkEls.filter((el) => el.getAttribute('rel') === 'enclosure'),
    ];
    for (const enc of enclosureEls) {
      const encType = (enc.getAttribute('type') || '').toLowerCase();
      const encUrl = safeHttps(enc.getAttribute('url') || enc.getAttribute('href') || '', base);
      if (!encUrl) continue;
      if (encType.startsWith('video/') || looksLikeVideoUrl(encUrl)) {
        if (!videoUrl) videoUrl = encUrl;
      } else {
        const normImg = normalizeImageUrl(encUrl, base);
        if (normImg && !foundImages.includes(normImg)) foundImages.push(normImg);
      }
    }

    // Check <media:content>, <media:thumbnail>, <image>
    const mediaNodes = [
      ...findXmlElementsByLocalName(node, 'content'),
      ...findXmlElementsByLocalName(node, 'thumbnail'),
    ];
    for (const mn of mediaNodes) {
      const mUrl = safeHttps(mn.getAttribute('url') || '', base);
      if (!mUrl) continue;
      const mType = (mn.getAttribute('type') || '').toLowerCase();
      const mMedium = (mn.getAttribute('medium') || '').toLowerCase();
      if (mMedium === 'video' || mType.startsWith('video/') || looksLikeVideoUrl(mUrl)) {
        if (!videoUrl) videoUrl = mUrl;
      } else {
        const normImg = normalizeImageUrl(mUrl, base);
        if (normImg && !foundImages.includes(normImg)) foundImages.push(normImg);
      }
    }

    extractImagesFromText(rawDescHtml, foundImages, base);

    if (!videoUrl) {
      if (externalUrl && looksLikeVideoUrl(externalUrl)) {
        videoUrl = externalUrl;
      } else {
        videoUrl = findFirstVideoUrlInText(`${rawDescHtml} ${node.textContent || ''}`.slice(0, 4000));
      }
    }

    const imageUrl = foundImages[0] || getVideoThumbnail(videoUrl);

    out.push({
      id: buildListingId(source.id, guid),
      feedId: source.id,
      externalId: clamp(guid, 128),
      externalUrl,
      title,
      description,
      imageUrl,
      videoUrl,
      mediaUrls: foundImages.slice(0, 8),
      status: source.autoPublish ? 'published' : 'draft',
    });
  }
  return out;
}

function parseUnknownTextOrHtmlFeed(rawText: string, source: FeedSource): ParsedFeedListing[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawText, 'text/html');
  doc.querySelectorAll('script, style, noscript, svg').forEach((el) => el.remove());

  const fallbackLabel = getFeedDisplayLabel(source.feedUrl, source.id);
  const base = source.feedUrl || undefined;

  const ogTitle = doc.querySelector('meta[property="og:title"]')?.getAttribute('content') || '';
  const ogDesc =
    doc.querySelector('meta[property="og:description"], meta[name="description"]')?.getAttribute('content') || '';

  const foundImages: string[] = [];
  const metaImageSelectors = [
    'meta[property="og:image:secure_url"]',
    'meta[property="og:image"]',
    'meta[name="twitter:image"]',
    'meta[property="twitter:image"]',
  ];
  for (const sel of metaImageSelectors) {
    const val = doc.querySelector(sel)?.getAttribute('content');
    const norm = normalizeImageUrl(val, base);
    if (norm && !foundImages.includes(norm)) foundImages.push(norm);
  }
  doc.querySelectorAll('img').forEach((img) => {
    if (foundImages.length >= 8) return;
    const candidate = img.getAttribute('src') || img.getAttribute('data-src') || '';
    const norm = normalizeImageUrl(candidate, base);
    if (norm && !foundImages.includes(norm)) foundImages.push(norm);
  });

  const ogVideo = safeHttps(
    doc.querySelector('meta[property="og:video:secure_url"], meta[property="og:video"], meta[property="og:video:url"]')?.getAttribute('content') || '',
    base,
  );
  const iframeSrc = safeHttps(doc.querySelector('iframe[src]')?.getAttribute('src') || '', base);
  const videoTagSrc = safeHttps(
    doc.querySelector('video[src]')?.getAttribute('src') ||
      doc.querySelector('video source[src]')?.getAttribute('src') ||
      '',
    base,
  );

  const bodyText = clamp(doc.body?.textContent || rawText, 3000);
  const title = clamp(
    ogTitle || doc.querySelector('title')?.textContent || doc.querySelector('h1')?.textContent || fallbackLabel,
    200,
  );
  const description = clamp(ogDesc || bodyText, 3000);
  if (!title && !description) return [];

  const videoUrl =
    (ogVideo && looksLikeVideoUrl(ogVideo) ? ogVideo : '') ||
    (videoTagSrc && looksLikeVideoUrl(videoTagSrc) ? videoTagSrc : '') ||
    (iframeSrc && looksLikeVideoUrl(iframeSrc) ? iframeSrc : '') ||
    (looksLikeVideoUrl(source.feedUrl) ? safeHttps(source.feedUrl) : '') ||
    findFirstVideoUrlInText(rawText);
  const imageUrl = foundImages[0] || getVideoThumbnail(videoUrl);

  return [
    {
      id: buildListingId(source.id, source.feedUrl || title),
      feedId: source.id,
      externalId: simpleHash(`${source.feedUrl}-${title}`),
      externalUrl: safeHttps(source.feedUrl),
      title,
      description,
      imageUrl,
      videoUrl,
      mediaUrls: foundImages.slice(0, 8),
      status: source.autoPublish ? 'published' : 'draft',
    },
  ];
}

export function parseOfficialFeedContent(
  rawText: string,
  source: FeedSource,
): ParsedFeedListing[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  if (source.format === 'json' || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      return parseJsonFeed(trimmed, source);
    } catch (err) {
      if (source.format === 'json') throw err;
      return parseUnknownTextOrHtmlFeed(trimmed, source);
    }
  }
  if (
    source.format === 'rss' ||
    trimmed.startsWith('<?xml') ||
    trimmed.startsWith('<rss') ||
    trimmed.startsWith('<feed')
  ) {
    return parseXmlFeed(trimmed, source);
  }
  return parseUnknownTextOrHtmlFeed(trimmed, source);
}

export async function fetchAndParseFeed(source: FeedSource): Promise<ParsedFeedListing[]> {
  const cleanUrl = (source.feedUrl || '').trim();
  if (!cleanUrl || !cleanUrl.startsWith('https://')) {
    throw new Error('يجب أن يبدأ الرابط بـ https://');
  }

  const fallbackLabel = getFeedDisplayLabel(cleanUrl, source.id);

  if (looksLikeVideoUrl(cleanUrl)) {
    const thumb = getVideoThumbnail(cleanUrl);
    return [
      {
        id: buildListingId(source.id, cleanUrl),
        feedId: source.id,
        externalId: simpleHash(cleanUrl),
        externalUrl: cleanUrl,
        title: clamp(fallbackLabel, 200),
        description: '',
        imageUrl: thumb,
        videoUrl: cleanUrl,
        mediaUrls: thumb ? [thumb] : [],
        status: source.autoPublish ? 'published' : 'draft',
      },
    ];
  }

  if (IMAGE_EXT_REGEX.test(cleanUrl)) {
    const img = normalizeImageUrl(cleanUrl);
    if (img) {
      return [
        {
          id: buildListingId(source.id, cleanUrl),
          feedId: source.id,
          externalId: simpleHash(cleanUrl),
          externalUrl: cleanUrl,
          title: clamp(fallbackLabel, 200),
          description: '',
          imageUrl: img,
          videoUrl: '',
          mediaUrls: [img],
          status: source.autoPublish ? 'published' : 'draft',
        },
      ];
    }
  }

  let res: Response;
  try {
    res = await fetch(cleanUrl);
  } catch {
    throw new Error(
      'تعذر جلب الرابط مباشرة من المتصفح (قد يمنع الموقع الخارجي المشاركة CORS). يمكنك لصق المحتوى أو رفعه مباشرة.',
    );
  }
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new Error(`رمز الدخول في الرابط غير صالح أو منتهي الصلاحية (${res.status}).`);
    }
    if (res.status === 404) {
      throw new Error('الرابط أو مجموعة البيانات غير موجودة (404).');
    }
    if (res.status === 429) {
      throw new Error('تم تجاوز عدد الطلبات المسموح به مؤقتاً (429).');
    }
    throw new Error(`أرجع الرابط خطأ برقم ${res.status}.`);
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (contentType.startsWith('image/')) {
    const img = normalizeImageUrl(cleanUrl);
    return img
      ? [
          {
            id: buildListingId(source.id, cleanUrl),
            feedId: source.id,
            externalId: simpleHash(cleanUrl),
            externalUrl: cleanUrl,
            title: clamp(fallbackLabel, 200),
            description: '',
            imageUrl: img,
            videoUrl: '',
            mediaUrls: [img],
            status: source.autoPublish ? 'published' : 'draft',
          },
        ]
      : [];
  }
  if (contentType.startsWith('video/')) {
    return [
      {
        id: buildListingId(source.id, cleanUrl),
        feedId: source.id,
        externalId: simpleHash(cleanUrl),
        externalUrl: cleanUrl,
        title: clamp(fallbackLabel, 200),
        description: '',
        imageUrl: '',
        videoUrl: cleanUrl,
        mediaUrls: [],
        status: source.autoPublish ? 'published' : 'draft',
      },
    ];
  }

  const text = await res.text();
  return parseOfficialFeedContent(text, source);
}

export const SAMPLE_FEED_JSON = JSON.stringify(
  {
    listings: [
      {
        id: 'sample-101',
        title: 'منشور تجريبي مع صورة ورابط',
        description: 'وصف مختصر للمحتوى مع صورة وفيديو اختياري.',
        url: 'https://example.com/post/101',
        imageUrl: 'https://example.com/photo.jpg',
        videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      },
    ],
  },
  null,
  2,
);
