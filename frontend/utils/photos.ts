export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** Spanish reason a photo can't be uploaded (bucket accepts only jpeg/png/webp <= 5 MB), or null if fine. n is 1-based. */
export function photoProblem(asset: { mimeType?: string | null; fileSize?: number | null }, n: number): string | null {
  if (!asset.mimeType || !EXT[asset.mimeType]) return `Foto ${n}: el formato debe ser JPG, PNG o WebP.`;
  if (asset.fileSize != null && asset.fileSize > MAX_PHOTO_BYTES) return `Foto ${n}: supera el máximo de 5 MB.`;
  return null;
}

/** Storage path inside bucket `listings`; publishId is unique per publish attempt. */
export function photoPath(uid: string, publishId: string, n: number, mime: string): string {
  return `${uid}/${publishId}/${n}.${EXT[mime]}`;
}
