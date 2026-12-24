import React, { useState } from 'react';
import { ArrowRight, Lock, Pencil } from 'lucide-react';
import type { SiteSettings } from '../types';
import { buildArtisticEnquiryWhatsAppUrl } from '../utils/pricing';
import { normalizeSiteContent } from '../utils/siteContent';

const ARTIST_CUTOUT_URL = '/assets/aistudio/anuj_cutout_clean.webp';

interface AboutArtistProps {
  settings: SiteSettings;
  isAdmin?: boolean;
  onEditAbout?: () => void;
  onOpenAdmin?: () => void;
}

interface ArtistCutoutStageProps {
  imgFailed: boolean;
  onError: () => void;
  compact?: boolean;
}

const ArtistCutoutStage: React.FC<ArtistCutoutStageProps> = ({
  imgFailed,
  onError,
  compact = false,
}) => (
  <div
    className={`relative w-full overflow-hidden glass-frame bg-[linear-gradient(162deg,#c8d0da_0%,#b5bec9_50%,#a8b2be_100%)] ${
      compact ? 'h-[268px] sm:h-[310px] rounded-[20px]' : 'aspect-[3/4] rounded-[26px]'
    }`}
  >
    {/* Warm diagonal sunlight wash from upper-left matching the website's gallery lighting */}
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_96%_82%_at_12%_12%,rgba(255,233,196,0.54)_0%,rgba(255,228,186,0.20)_44%,transparent_76%)]"
    />
    {/* Soft architectural window shadow plane across upper-right wall */}
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 bg-[linear-gradient(122deg,transparent_0%,transparent_54%,rgba(30,38,48,0.085)_54.6%,rgba(30,38,48,0.045)_71%,transparent_71.6%)]"
    />
    {/* Cool-neutral gallery floor plane & subtle baseboard meeting line */}
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-[12%] bg-[linear-gradient(180deg,#b7c0cb_0%,#cfd6de_38%,#dde2e8_100%)] border-t border-white/55"
    >
      <div className="h-[5px] w-full bg-[linear-gradient(180deg,rgba(255,255,255,0.42)_0%,rgba(18,22,28,0.10)_100%)]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_75%_110%_at_18%_28%,rgba(255,230,188,0.34)_0%,transparent_72%)]" />
    </div>

    {!imgFailed ? (
      <div className="relative z-10 w-full h-full flex items-end justify-center pb-[1.2%]">
        {/* Aspect-locked cutout stage so contact shadows align with both sneakers on every viewport */}
        <div className="relative h-[95%] aspect-[758/2072] shrink-0">
          {/* Soft cast shadow on wall drifting down-right from left window sunlight */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-[24%] bottom-[4%] w-[86%] h-[84%] rounded-full bg-[#1b222c]/12 blur-2xl"
          />
          {/* Directional warm-angle floor shadows under both sneakers */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-[15%] bottom-[0.6%] w-[30%] h-[2.4%] rounded-full bg-[#12171e]/22 blur-[5px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-[66%] bottom-[0.6%] w-[30%] h-[2.4%] rounded-full bg-[#12171e]/22 blur-[5px]"
          />
          {/* Tight ambient-occlusion contact shadows hugging shoe soles */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-[13%] bottom-[0.8%] w-[22%] h-[1.5%] rounded-full bg-[#0f1318]/40 blur-[2.5px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-[64%] bottom-[0.8%] w-[21%] h-[1.5%] rounded-full bg-[#0f1318]/40 blur-[2.5px]"
          />
          {/* Tightly cropped watermark-free artist cutout */}
          <img
            src={ARTIST_CUTOUT_URL}
            alt="Anuj Kurothe standing in the sunlit AK KALAKAR studio"
            loading="eager"
            decoding="async"
            fetchPriority="high"
            referrerPolicy="no-referrer"
            onError={onError}
            className="relative z-10 w-full h-full object-contain object-bottom contrast-[1.03] saturate-[0.95] brightness-[0.985] drop-shadow-[10px_6px_14px_rgba(18,24,32,0.16)]"
          />
        </div>
      </div>
    ) : (
      <div className="relative z-10 w-full h-full flex items-center justify-center p-4 text-center text-xs text-[#434950]">
        Studio Portrait
      </div>
    )}

    {/* Subtle frosted-glass specular bevel edge matching site surfaces */}
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-20 shadow-[inset_0_1px_0_rgba(255,255,255,0.68),inset_0_0_0_1px_rgba(255,255,255,0.34)] ${
        compact ? 'rounded-[20px]' : 'rounded-[26px]'
      }`}
    />
  </div>
);

export const AboutArtist: React.FC<AboutArtistProps> = ({
  settings,
  isAdmin = false,
  onEditAbout,
  onOpenAdmin,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const content = normalizeSiteContent(settings.content);
  const enquiryUrl = buildArtisticEnquiryWhatsAppUrl(
    settings.whatsappNumber,
    content.whatsappEnquiryText
  );

  return (
    <section
      id="about-artist"
      className="py-6 sm:py-12 md:py-16 min-h-[78vh] scroll-mt-24 animate-reveal"
    >
      <div className="max-w-6xl mx-auto px-3 sm:px-6">
        <div className="grid grid-cols-1 md:grid-cols-[minmax(300px,46%)_1fr] gap-6 sm:gap-8 lg:gap-12 items-start">
          {/* Desktop / Tablet Side Column: Larger Sticky Cutout Portrait */}
          <figure className="hidden md:block md:sticky md:top-24 space-y-3">
            <ArtistCutoutStage
              imgFailed={imgFailed}
              onError={() => setImgFailed(true)}
            />
            <figcaption className="text-[13.5px] font-light text-[#2B3138] tracking-[0.01em] px-1">
              {content.aboutIntroLine}
            </figcaption>
          </figure>

          {/* Main Frosted Editorial Card */}
          <div className="glass-panel rounded-[24px] sm:rounded-[26px] p-5 sm:p-9 lg:p-12 space-y-7 sm:space-y-8 relative">
            {isAdmin && onEditAbout && (
              <button
                type="button"
                onClick={onEditAbout}
                data-testid="admin-edit-about-button"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#121417]/20 bg-white/85 hover:bg-[#121417] text-[#121417] hover:text-white px-3.5 py-1.5 text-[10.5px] uppercase tracking-[0.16em] transition-colors cursor-pointer sm:absolute sm:top-5 sm:right-5"
              >
                <Pencil className="w-3 h-3" aria-hidden="true" />
                <span>Edit About</span>
              </button>
            )}

            {/* Opening Header (on mobile, larger side-by-side layout with taller cutout portrait) */}
            <header className="grid grid-cols-[1fr_144px] sm:grid-cols-[1fr_174px] gap-3.5 sm:gap-5 items-center md:block md:text-center">
              <div className="space-y-3 md:max-w-lg md:mx-auto">
                <p className="text-[11.5px] sm:text-[12px] uppercase tracking-[0.22em] text-[#4B535D]">
                  {content.aboutEyebrow}
                </p>
                <h1 className="font-display text-[30px] sm:text-[40px] lg:text-[44px] font-light tracking-[-0.025em] text-[#121417] leading-[1.08]">
                  {content.aboutTitle}
                </h1>
                <p className="text-[14.5px] sm:text-[16.5px] font-light italic text-[#2F363F] leading-snug">
                  &ldquo;{content.aboutQuote}&rdquo;
                </p>
                <p className="md:hidden text-[13.5px] font-light text-[#2B3138] leading-snug pt-0.5">
                  {content.aboutIntroLine}
                </p>
              </div>

              {/* Mobile-only enlarged watermark-free side cutout */}
              <figure className="md:hidden">
                <ArtistCutoutStage
                  imgFailed={imgFailed}
                  onError={() => setImgFailed(true)}
                  compact
                />
              </figure>
            </header>

            {/* Psychological & Poetic Statement */}
            <div className="space-y-4 text-[15.5px] sm:text-[16px] font-light text-[#2B3138] leading-[1.76] md:max-w-[54ch] md:mx-auto">
              <p>{content.aboutParagraph1}</p>
              <p>{content.aboutParagraph2}</p>
              <p>{content.aboutParagraph3}</p>
            </div>

            <hr className="border-0 border-t border-[#121417]/10" />

            {/* On Perception */}
            <section className="space-y-3 md:max-w-[54ch] md:mx-auto">
              <h2 className="text-[13px] font-normal uppercase tracking-[0.22em] text-[#222830]">
                {content.aboutPerceptionHeading}
              </h2>
              <p className="text-[15.5px] sm:text-[16px] font-light text-[#2B3138] leading-[1.76]">
                {content.aboutPerceptionBody}
              </p>
            </section>

            <hr className="border-0 border-t border-[#121417]/10" />

            {/* The Medium: Handwritten Dew Art Lockup */}
            <section className="space-y-4 md:max-w-[54ch] md:mx-auto">
              <h2 className="text-[13px] font-normal uppercase tracking-[0.22em] text-[#222830]">
                {content.aboutMediumHeading}
              </h2>
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6">
                <div className="shrink-0">
                  <p className="font-['Sacramento',cursive] text-[54px] sm:text-[60px] leading-[0.82] text-[#121417] select-none">
                    {content.aboutMediumScript}
                  </p>
                  <p className="mt-1.5 text-[10.5px] font-normal uppercase tracking-[0.24em] text-[#373E47]">
                    {content.aboutMediumSublabel}
                  </p>
                </div>
                <span
                  aria-hidden="true"
                  className="hidden sm:block h-12 w-px bg-[#121417]/14 shrink-0"
                />
                <p className="text-[15px] sm:text-[15.5px] font-light text-[#2B3138] leading-relaxed max-w-[32ch]">
                  {content.aboutMediumBody}
                </p>
              </div>
            </section>

            <hr className="border-0 border-t border-[#121417]/10" />

            {/* The Practice */}
            <section className="space-y-4 md:max-w-[54ch] md:mx-auto">
              <h2 className="text-[13px] font-normal uppercase tracking-[0.22em] text-[#222830]">
                {content.aboutPracticeHeading}
              </h2>
              <dl className="divide-y divide-[#121417]/8 border-t border-b border-[#121417]/8 text-[14px] sm:text-[14.5px]">
                <div className="py-3 grid grid-cols-[100px_1fr] sm:grid-cols-[124px_1fr] items-baseline gap-4">
                  <dt className="text-[10.5px] uppercase tracking-[0.2em] text-[#5C646D]">
                    Work
                  </dt>
                  <dd className="text-[#121417] font-light">{content.aboutPracticeWork}</dd>
                </div>
                <div className="py-3 grid grid-cols-[100px_1fr] sm:grid-cols-[124px_1fr] items-baseline gap-4">
                  <dt className="text-[10.5px] uppercase tracking-[0.2em] text-[#5C646D]">
                    Scale
                  </dt>
                  <dd className="text-[#121417] font-light tabular-nums">
                    {content.aboutPracticeScale}
                  </dd>
                </div>
                <div className="py-3 grid grid-cols-[100px_1fr] sm:grid-cols-[124px_1fr] items-baseline gap-4">
                  <dt className="text-[10.5px] uppercase tracking-[0.2em] text-[#5C646D]">
                    Dispatch
                  </dt>
                  <dd className="text-[#121417] font-light">{content.aboutPracticeDispatch}</dd>
                </div>
              </dl>
            </section>

            {/* Closing Quote & CTA */}
            <div className="pt-2 space-y-6 text-center md:max-w-[54ch] md:mx-auto">
              <div className="flex items-center gap-4">
                <span aria-hidden="true" className="h-px flex-1 bg-[#121417]/12" />
                <p className="text-[15.5px] sm:text-[16px] italic font-light text-[#2A3038]">
                  {content.aboutClosingQuote}
                </p>
                <span aria-hidden="true" className="h-px flex-1 bg-[#121417]/12" />
              </div>

              <div className="flex flex-col items-center gap-4 pt-1">
                <a
                  href={enquiryUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="about-discuss-cta"
                  className="inline-flex items-center gap-2.5 rounded-full border border-[#121417]/40 hover:border-[#121417] bg-white/55 hover:bg-[#121417] text-[#121417] hover:text-white px-8 py-3.5 text-[11.5px] font-normal uppercase tracking-[0.2em] transition-colors whitespace-nowrap"
                >
                  <span>{content.aboutCtaLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>

                {onOpenAdmin && (
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    data-testid="about-admin-link"
                    className="inline-flex items-center gap-1.5 text-[11px] font-light uppercase tracking-[0.18em] text-[#5C646D] hover:text-[#121417] transition-colors cursor-pointer px-2 py-1.5"
                  >
                    <Lock className="w-3 h-3" aria-hidden="true" />
                    <span>Admin</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
