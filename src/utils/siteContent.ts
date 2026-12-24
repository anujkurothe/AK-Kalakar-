export interface SiteContent {
  brandName: string;
  navStudioLabel: string;
  navAboutLabel: string;
  whatsappEnquiryText: string;
  studioTitle: string;
  studioSubtitle: string;
  aboutEyebrow: string;
  aboutTitle: string;
  aboutQuote: string;
  aboutIntroLine: string;
  aboutParagraph1: string;
  aboutParagraph2: string;
  aboutParagraph3: string;
  aboutPerceptionHeading: string;
  aboutPerceptionBody: string;
  aboutMediumHeading: string;
  aboutMediumScript: string;
  aboutMediumSublabel: string;
  aboutMediumBody: string;
  aboutPracticeHeading: string;
  aboutPracticeWork: string;
  aboutPracticeScale: string;
  aboutPracticeDispatch: string;
  aboutClosingQuote: string;
  aboutCtaLabel: string;
}

export const DEFAULT_SITE_CONTENT: SiteContent = {
  brandName: 'AK KALAKAR',
  navStudioLabel: 'Studio',
  navAboutLabel: 'About',
  whatsappEnquiryText:
    'Hello, I stepped into AK KALAKAR—and a reflection stayed with me.\nI would love to talk about a piece for my space.',
  studioTitle: 'Moments, etched to stay.',
  studioSubtitle: 'Click or zoom into a mirror · Drag to orbit',
  aboutEyebrow: 'Before You Look',
  aboutTitle: 'Beyond the Reflection',
  aboutQuote:
    'You have never seen a mirror do nothing. The moment you arrive, it begins to remember you.',
  aboutIntroLine: 'I am Anuj Kurothe, the artist behind AK KALAKAR.',
  aboutParagraph1:
    'Most art asks you to step back and stay outside the frame. A mirror refuses that distance. The second your eyes meet the glass, your mood, the hour of the day, and the room behind you quietly enter the work.',
  aboutParagraph2:
    'Think about what fog does to a window in the rain. It hides just enough for the mind to soften. You stop studying every sharp edge of yourself and begin noticing what a moment actually feels like.',
  aboutParagraph3:
    'That fragile pause is where Dew Art lives. Condensation normally lasts a single breath and vanishes—I teach it to stay, etched beneath silver and frost, so a memory keeps its warmth without freezing the world around it.',
  aboutPerceptionHeading: 'On Perception',
  aboutPerceptionBody:
    'People rarely fall in love with a portrait because of lines on a surface. They fall in love because, for half a second, something fleeting waited for them. In a world that never stops scrolling past, choosing to hold one stillness feels almost rebellious.',
  aboutMediumHeading: 'The Medium',
  aboutMediumScript: 'Dew Art',
  aboutMediumSublabel: 'Frosted Mirror Artwork',
  aboutMediumBody:
    'Every piece stays unfinished until you stand before it—shifting quietly with the light and the eyes looking back.',
  aboutPracticeHeading: 'The Practice',
  aboutPracticeWork: 'Original & Custom Portraits',
  aboutPracticeScale: '8×8, 12×12 and 16×16 inches',
  aboutPracticeDispatch: 'India · Worldwide',
  aboutClosingQuote: 'Some moments refuse to evaporate.',
  aboutCtaLabel: 'Discuss an Artwork',
};

export const SITE_CONTENT_LIMITS: Record<keyof SiteContent, number> = {
  brandName: 40,
  navStudioLabel: 24,
  navAboutLabel: 24,
  whatsappEnquiryText: 400,
  studioTitle: 80,
  studioSubtitle: 120,
  aboutEyebrow: 40,
  aboutTitle: 80,
  aboutQuote: 260,
  aboutIntroLine: 140,
  aboutParagraph1: 600,
  aboutParagraph2: 600,
  aboutParagraph3: 600,
  aboutPerceptionHeading: 60,
  aboutPerceptionBody: 600,
  aboutMediumHeading: 60,
  aboutMediumScript: 40,
  aboutMediumSublabel: 60,
  aboutMediumBody: 320,
  aboutPracticeHeading: 60,
  aboutPracticeWork: 100,
  aboutPracticeScale: 100,
  aboutPracticeDispatch: 100,
  aboutClosingQuote: 160,
  aboutCtaLabel: 60,
};

export const SITE_CONTENT_KEYS = Object.keys(
  DEFAULT_SITE_CONTENT
) as Array<keyof SiteContent>;

export function normalizeSiteContent(
  raw?: Partial<Record<keyof SiteContent, unknown>> | null
): SiteContent {
  const result = { ...DEFAULT_SITE_CONTENT };
  if (!raw || typeof raw !== 'object') {
    return result;
  }
  for (const key of SITE_CONTENT_KEYS) {
    const val = raw[key];
    if (typeof val === 'string') {
      const trimmed = val.trim().slice(0, SITE_CONTENT_LIMITS[key]);
      if (trimmed.length > 0) {
        result[key] = trimmed;
      }
    }
  }
  return result;
}
