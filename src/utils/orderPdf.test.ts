import assert from 'node:assert/strict';
import test from 'node:test';
import { PDFDocument } from 'pdf-lib';
import { assembleOrderPdfFromBuffers } from './orderPdf.ts';

// Minimal valid 1×1 transparent PNG (67 bytes)
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

test('assembleOrderPdfFromBuffers builds a 1-page PDF when no reference photo is uploaded', async () => {
  const pdfBytes = await assembleOrderPdfFromBuffers(new Uint8Array(TINY_PNG), null, null);
  const loaded = await PDFDocument.load(pdfBytes);

  assert.equal(loaded.getPageCount(), 1);
  const page1 = loaded.getPage(0);
  assert.ok(page1.getWidth() > 500);
  assert.ok(page1.getHeight() >= 200);
});

test('assembleOrderPdfFromBuffers builds a 2-page PDF with original reference photo on Page 2', async () => {
  const pdfBytes = await assembleOrderPdfFromBuffers(
    new Uint8Array(TINY_PNG),
    new Uint8Array(TINY_PNG),
    'image/png'
  );
  const loaded = await PDFDocument.load(pdfBytes);

  assert.equal(loaded.getPageCount(), 2);
  const page1 = loaded.getPage(0);
  const page2 = loaded.getPage(1);
  assert.ok(page1.getWidth() > 0 && page1.getHeight() > 0);
  assert.ok(page2.getWidth() > 0 && page2.getHeight() > 0);
});
