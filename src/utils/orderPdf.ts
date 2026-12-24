import { PDFDocument } from 'pdf-lib';

function hasJpegMagicBytes(bytes: Uint8Array): boolean {
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

function hasPngMagicBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  );
}

/**
 * Pure PDF assembler (works identically in browser and Node tests).
 * - Page 1: Order Details summary + UPI Payment QR (PNG).
 * - Page 2 (optional): Original uploaded reference photo embedded directly
 *   with ZERO downscaling and ZERO re-compression for JPEG/PNG files.
 */
export async function assembleOrderPdfFromBuffers(
  summaryPngBytes: Uint8Array,
  originalRefBytes?: Uint8Array | null,
  originalRefMime?: string | null
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle('AK KALAKAR® Order Summary');
  pdfDoc.setCreator('AK KALAKAR®');

  // Page 1 — Order Details + Scannable UPI Payment QR
  const summaryImage = await pdfDoc.embedPng(summaryPngBytes);
  const page1Width = 595.28; // Standard A4 width in points
  const page1Height = Math.max(200, (summaryImage.height / summaryImage.width) * page1Width);
  const page1 = pdfDoc.addPage([page1Width, page1Height]);
  page1.drawImage(summaryImage, {
    x: 0,
    y: 0,
    width: page1Width,
    height: page1Height,
  });

  // Page 2 — Uploaded Reference Photo in ORIGINAL quality (exact pixel dimensions & raw bytes)
  if (originalRefBytes && originalRefBytes.length > 0) {
    const normalizedMime = (originalRefMime || '').toLowerCase();
    const isJpeg =
      hasJpegMagicBytes(originalRefBytes) ||
      normalizedMime === 'image/jpeg' ||
      normalizedMime === 'image/jpg';
    const isPng = hasPngMagicBytes(originalRefBytes) || normalizedMime === 'image/png';

    const refImage = isJpeg
      ? await pdfDoc.embedJpg(originalRefBytes)
      : isPng
        ? await pdfDoc.embedPng(originalRefBytes)
        : null;

    if (refImage && refImage.width > 0 && refImage.height > 0) {
      // Scale only PDF page box units to comfortable viewing dimensions while keeping
      // 100% of the embedded original image resolution untouched.
      const maxPageSide = 841.89; // A4 long edge in points
      const scale = Math.min(1, maxPageSide / Math.max(refImage.width, refImage.height));
      const page2Width = Math.max(100, refImage.width * scale);
      const page2Height = Math.max(100, refImage.height * scale);
      const page2 = pdfDoc.addPage([page2Width, page2Height]);
      page2.drawImage(refImage, {
        x: 0,
        y: 0,
        width: page2Width,
        height: page2Height,
      });
    }
  }

  return pdfDoc.save();
}

/**
 * Converts browser-decodable non-JPEG/PNG uploads (e.g., WebP) to lossless PNG
 * at their EXACT naturalWidth × naturalHeight so no resolution is lost.
 */
async function convertFileToLosslessPngBytes(file: File): Promise<Uint8Array | null> {
  if (typeof document === 'undefined') return null;

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement | null>((resolve) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => resolve(null);
      el.src = objectUrl;
    });
    if (!img || !img.naturalWidth || !img.naturalHeight) return null;

    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight);

    const pngBlob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((blob) => resolve(blob), 'image/png');
    });
    if (!pngBlob) return null;
    return new Uint8Array(await pngBlob.arrayBuffer());
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Builds a 2-page PDF Blob (Page 1: Order summary + Payment QR, Page 2: Original
 * quality uploaded reference photo). Falls back to 1 page if no photo was uploaded.
 */
export async function buildOrderPdfBlob(
  summaryPngBlob: Blob,
  uploadedFile?: File | null
): Promise<Blob> {
  const summaryBytes = new Uint8Array(await summaryPngBlob.arrayBuffer());

  let refBytes: Uint8Array | null = null;
  let refMime: string | null = null;

  if (uploadedFile) {
    const rawBytes = new Uint8Array(await uploadedFile.arrayBuffer());
    const mime = (uploadedFile.type || '').toLowerCase();

    if (
      hasJpegMagicBytes(rawBytes) ||
      hasPngMagicBytes(rawBytes) ||
      mime === 'image/jpeg' ||
      mime === 'image/jpg' ||
      mime === 'image/png'
    ) {
      // Exact bit-for-bit original image bytes — zero recompression!
      refBytes = rawBytes;
      refMime = hasJpegMagicBytes(rawBytes) ? 'image/jpeg' : hasPngMagicBytes(rawBytes) ? 'image/png' : mime;
    } else {
      // Non-native PDF format (e.g. WebP): lossless full-resolution PNG conversion
      refBytes = await convertFileToLosslessPngBytes(uploadedFile);
      refMime = refBytes ? 'image/png' : null;
    }
  }

  const pdfBytes = await assembleOrderPdfFromBuffers(summaryBytes, refBytes, refMime);
  const copy = new Uint8Array(pdfBytes.byteLength);
  copy.set(pdfBytes);
  return new Blob([copy], { type: 'application/pdf' });
}

export function downloadOrderPdfBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/**
 * Attempts to open the native Share Sheet with ONLY the PDF file attached (no text).
 * Returns 'shared' when handled by OS share sheet, or 'unsupported' for desktop/fallback.
 */
export async function shareOrderPdfOnly(
  blob: Blob,
  filename: string
): Promise<'shared' | 'unsupported'> {
  try {
    const file = new File([blob], filename, { type: 'application/pdf' });
    const nav = navigator as Navigator & {
      canShare?: (data: ShareData) => boolean;
    };
    if (
      typeof navigator.share === 'function' &&
      (!nav.canShare || nav.canShare({ files: [file] }))
    ) {
      await navigator.share({
        files: [file],
      });
      return 'shared';
    }
  } catch {
    // Fall back to direct PDF download + opening blank WhatsApp chat
  }
  return 'unsupported';
}
