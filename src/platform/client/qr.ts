'use client';

/** QR code as a data: URL. The encoder is loaded on first use, so pages that never show a QR don't ship it. */
export async function qrDataUrl(text: string, width: number): Promise<string> {
  const { default: QRCode } = await import('qrcode');
  return QRCode.toDataURL(text, { margin: 1, width, color: { dark: '#0d1214', light: '#ffffff' } });
}
