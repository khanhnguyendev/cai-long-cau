'use client';
/**
 * Photos are resized in the browser before upload (keeps Supabase Storage small and pages fast):
 * full ≤ 2048 px and thumbnail ≤ 640 px on the long edge, WebP when the browser can encode it
 * (older Safari can't → JPEG). EXIF orientation is applied; EXIF metadata (GPS…) is dropped.
 */
export const FULL_EDGE = 2048;
export const THUMB_EDGE = 640;

let webpOk: boolean | null = null;
export async function outputFormat(): Promise<{ ext: 'webp' | 'jpg'; mime: string }> {
  if (webpOk === null) {
    const c = document.createElement('canvas');
    c.width = c.height = 2;
    const b = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/webp', 0.8));
    webpOk = b?.type === 'image/webp';
  }
  return webpOk ? { ext: 'webp', mime: 'image/webp' } : { ext: 'jpg', mime: 'image/jpeg' };
}

async function encode(bmp: ImageBitmap, edge: number, mime: string, quality: number) {
  const scale = Math.min(1, edge / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * scale));
  const h = Math.max(1, Math.round(bmp.height * scale));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Trình duyệt không xử lý được ảnh');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, w, h);
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, mime, quality));
  if (!blob) throw new Error('Không nén được ảnh');
  return { blob, w, h };
}

export async function prepareImage(file: File, mime: string) {
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error(`Không đọc được ảnh "${file.name}" (định dạng chưa hỗ trợ?)`);
  }
  try {
    const full = await encode(bmp, FULL_EDGE, mime, 0.82);
    const thumb = await encode(bmp, THUMB_EDGE, mime, 0.75);
    return { full: full.blob, thumb: thumb.blob, width: full.w, height: full.h };
  } finally {
    bmp.close();
  }
}
