export interface DriveImageItem {
  id: string;
  name: string;
  mimeType: string;
  url: string;
  thumbnailUrl: string;
}

export function extractDriveFolderId(rawFolderUrlOrId: string): string {
  const value = (rawFolderUrlOrId || '').trim();
  if (!value) return '';

  if (/^[a-zA-Z0-9_-]{15,}$/.test(value)) {
    return value;
  }

  const match = value.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (match?.[1]) return match[1];

  try {
    const url = new URL(value);
    return url.searchParams.get('id') || '';
  } catch {
    return '';
  }
}

export async function fetchPublicDriveFolderImages(
  folderUrlOrId: string,
  apiKey: string,
  pageSize = 100,
): Promise<DriveImageItem[]> {
  const folderId = extractDriveFolderId(folderUrlOrId);
  const key = (apiKey || '').trim();

  if (!folderId || !key) {
    return [];
  }

  const q = `'${folderId}' in parents and mimeType contains 'image/' and trashed = false`;
  const params = new URLSearchParams({
    q,
    key,
    fields: 'files(id,name,mimeType)',
    pageSize: String(Math.min(Math.max(pageSize, 1), 1000)),
    orderBy: 'name',
  });

  const endpoint = `https://www.googleapis.com/drive/v3/files?${params.toString()}`;
  const response = await fetch(endpoint);

  if (!response.ok) {
    throw new Error(`Google Drive API error: ${response.status}`);
  }

  const data = (await response.json()) as {
    files?: Array<{ id?: string; name?: string; mimeType?: string }>;
  };

  const files = Array.isArray(data.files) ? data.files : [];

  return files
    .filter((f): f is { id: string; name?: string; mimeType?: string } => Boolean(f.id))
    .map((f) => ({
      id: f.id,
      name: f.name || f.id,
      mimeType: f.mimeType || 'image/*',
      url: `https://drive.google.com/thumbnail?id=${encodeURIComponent(f.id)}&sz=w1600`,
      thumbnailUrl: `https://drive.google.com/thumbnail?id=${encodeURIComponent(f.id)}&sz=w1200`,
    }));
}

export async function fetchDriveImages(
  folderUrlOrId: string,
  pageSize = 100,
): Promise<DriveImageItem[]> {
  const apiKey = (import.meta.env.VITE_GOOGLE_DRIVE_API_KEY as string | undefined) || '';
  if (!apiKey.trim()) {
    throw new Error('VITE_GOOGLE_DRIVE_API_KEY غير مضبوط في متغيرات البيئة');
  }
  return fetchPublicDriveFolderImages(folderUrlOrId, apiKey, pageSize);
}
