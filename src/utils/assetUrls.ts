/**
 * Maps heavy legacy PNG/JPEG local studio asset paths to their optimized WebP
 * counterparts so existing Firestore product records and cached URLs load
 * instantaneously without compromising visual sharpness or requiring DB writes.
 */
const OPTIMIZED_ASSET_MAP: Record<string, string> = {
  '/assets/aistudio/clean_1000347679_e7dce4e1.png':
    '/assets/aistudio/clean_1000347679_e7dce4e1.webp',
  '/assets/aistudio/clean_1000347708_3e7209e3.png':
    '/assets/aistudio/clean_1000347708_3e7209e3.webp',
  '/assets/aistudio/anuj_cutout_clean.png':
    '/assets/aistudio/anuj_cutout_clean.webp',
  '/assets/aistudio/1797613398882_1ca325d6.png':
    '/assets/aistudio/1797613398882_1ca325d6.webp',
  '/assets/aistudio/1797613363442_e225f732.png':
    '/assets/aistudio/1797613363442_e225f732.webp',
  '/assets/aistudio/1798000874034_65075041.png':
    '/assets/aistudio/1798000874034_65075041.webp',
  '/assets/studio/single_framed.jpg':
    '/assets/studio/single_framed.webp',
  '/assets/studio/couple_framed.jpg':
    '/assets/studio/couple_framed.webp',
  '/src/assets/images/artist_studio_anuj_1797583980487.jpg':
    '/src/assets/images/artist_studio_anuj_1797583980487.webp',
};

export const PREWARM_ASSET_URLS: readonly string[] = [
  '/assets/aistudio/clean_1000347679_e7dce4e1.webp',
  '/assets/aistudio/clean_1000347708_3e7209e3.webp',
  '/assets/aistudio/anuj_cutout_clean.webp',
  '/assets/studio/single_framed.webp',
  '/assets/studio/couple_framed.webp',
];

export function optimizeAssetUrl(url: string | undefined | null): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  return OPTIMIZED_ASSET_MAP[trimmed] || trimmed;
}
