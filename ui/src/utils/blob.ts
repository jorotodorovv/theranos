export const DEFAULT_BLOB_BASE_URL =
  (import.meta.env.VITE_BLOB_BASE_URL as string) ||
  'https://pub-8e9e0b2236b14f7d89bd3d3f3bf82873.r2.dev/';

/**
 * Resolves any exhibit asset path (PDF, image, spreadsheet attachment, or audio clip)
 * against the configured Cloudflare R2 / blob base URL.
 */
export function resolveBlobUrl(pathOrUrl: string, customBaseUrl?: string): string {
  if (!pathOrUrl) return '';

  const rawBase = customBaseUrl || DEFAULT_BLOB_BASE_URL;
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;

  if (pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://')) {
    // Rewrite legacy placeholder URLs if present in JSON data
    if (pathOrUrl.includes('blob.yourdomain.com')) {
      const stripped = pathOrUrl.replace(/^https?:\/\/blob\.yourdomain\.com\/?(exhibits\/)?/, '');
      return `${normalizedBase}${stripped}`;
    }
    return pathOrUrl;
  }

  const cleanPath = pathOrUrl.replace(/^\/+/, '');
  return `${normalizedBase}${cleanPath}`;
}
