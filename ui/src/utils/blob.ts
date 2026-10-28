const getEnvBlobBaseUrl = (): string | undefined => {
  try {
    if (typeof import.meta !== 'undefined' && (import.meta as any).env) {
      return import.meta.env.VITE_BLOB_BASE_URL;
    }
  } catch {}
  try {
    const proc = typeof globalThis !== 'undefined' ? (globalThis as any).process : undefined;
    if (proc?.env?.VITE_BLOB_BASE_URL) {
      return proc.env.VITE_BLOB_BASE_URL;
    }
  } catch {}
  return undefined;
};

export const DEFAULT_BLOB_BASE_URL =
  getEnvBlobBaseUrl() || '/api/blob/';

const LEGACY_ATTACHMENT_PATHS: Record<string, string> = {
  'attachments/trial_exh_0143_attachment.xls': 'attachments/Trial Exh. 0143 Attachment.xls',
  'attachments/trial_exh_5206_attachment.xlsm': 'attachments/Trial Exh. 5206 Email Attachment.xlsm',
  'attachments/trial_exh_5172_cash_balance.xlsx': 'attachments/Trial Exh. 5172 Theranos Cash Balance.xlsx',
};

function encodeBlobPath(cleanPath: string): string {
  const [pathPart, hashPart] = cleanPath.split('#');
  const encodedSegments = pathPart
    .split('/')
    .map((segment) => {
      try {
        return encodeURIComponent(decodeURIComponent(segment));
      } catch {
        return encodeURIComponent(segment);
      }
    })
    .join('/');
  return hashPart ? `${encodedSegments}#${hashPart}` : encodedSegments;
}

/**
 * Resolves any exhibit asset path (PDF, image, spreadsheet attachment, or audio clip)
 * against the configured Cloudflare R2 / blob base URL.
 */
export function resolveBlobUrl(pathOrUrl: string, customBaseUrl?: string): string {
  if (!pathOrUrl) return '';

  const rawBase = customBaseUrl || DEFAULT_BLOB_BASE_URL;
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;

  if (pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://')) {
    // Rewrite legacy placeholder, direct R2 bucket URLs, or absolute proxy URLs if present in JSON data
    if (
      pathOrUrl.includes('blob.yourdomain.com') ||
      pathOrUrl.includes('.r2.dev') ||
      pathOrUrl.includes('.r2.cloudflarestorage.com') ||
      pathOrUrl.includes('/api/blob/')
    ) {
      const stripped = pathOrUrl
        .replace(/^https?:\/\/blob\.yourdomain\.com\/?(exhibits\/)?/, '')
        .replace(/^https?:\/\/[^/]+\.r2\.dev\/?/, '')
        .replace(/^https?:\/\/[^/]+\.r2\.cloudflarestorage\.com\/[^/]+\/?/, '')
        .replace(/^https?:\/\/[^/]+\/(?:api\/blob\/)+/, '');
      const mapped = LEGACY_ATTACHMENT_PATHS[stripped] || stripped;
      return `${normalizedBase}${encodeBlobPath(mapped)}`;
    }
    return pathOrUrl;
  }

  // Strip leading slashes and redundant api/blob/ prefixes so resolving is idempotent
  const cleanPath = pathOrUrl
    .replace(/^\/+/, '')
    .replace(/^(?:api\/blob\/)+/i, '');
  const mappedPath = LEGACY_ATTACHMENT_PATHS[cleanPath] || cleanPath;
  return `${normalizedBase}${encodeBlobPath(mappedPath)}`;
}
