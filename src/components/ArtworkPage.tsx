import React, { useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, MessageCircle, Plus } from 'lucide-react';
import type { PricingHistoryEntry, Product, SiteSettings } from '../types';
import {
  buildWhatsAppOrderUrl,
  formatINR,
  getEditionPriceSchedule,
} from '../utils/pricing';
import { optimizeAssetUrl } from '../utils/assetUrls';

interface ArtworkPageProps {
  product: Product;
  allProducts: Product[];
  pricingHistory: PricingHistoryEntry[];
  settings: SiteSettings;
  offerUnlocked: boolean;
  onBack: () => void;
  onSelectProduct: (product: Product) => void;
  onAddToCart: (product: Product) => void;
  onOpenCertificates: () => void;
}

function formatDimensionsWithUnit(raw: string, unit: 'in' | 'cm'): string {
  if (unit === 'in') return raw;
  const nums = raw.match(/\d+(?:\.\d+)?/g);
  if (!nums || nums.length < 2) return raw;
  const cmW = Math.round(Number(nums[0]) * 2.54);
  const cmH = Math.round(Number(nums[1]) * 2.54);
  return `${cmW} × ${cmH} cm`;
}

export const ArtworkPage: React.FC<ArtworkPageProps> = ({
  product,
  allProducts,
  pricingHistory,
  settings,
  offerUnlocked,
  onBack,
  onSelectProduct,
  onAddToCart,
  onOpenCertificates,
}) => {
  const [unit, setUnit] = useState<'in' | 'cm'>('in');

  const isLimited = product.collection === 'limited';
  const isSold =
    product.collection === 'sold' ||
    !product.available ||
    (isLimited && product.soldEditions >= product.maxEditions);

  const schedule = isLimited ? getEditionPriceSchedule(product.basePrice, product.maxEditions) : [];
  const productHistory = pricingHistory.filter((h) => h.productId === product.id);

  const showLaunchPrice =
    !isSold &&
    offerUnlocked &&
    settings.launchOfferActive &&
    settings.launchOfferSlotsRemaining > 0 &&
    product.launchOfferEligible &&
    product.currentPrice > settings.launchOfferPrice;

  const displayPrice = showLaunchPrice ? settings.launchOfferPrice : product.currentPrice;

  const currentIdx = allProducts.findIndex((p) => p.id === product.id);
  const prevProduct =
    allProducts.length > 1
      ? allProducts[(currentIdx - 1 + allProducts.length) % allProducts.length]
      : null;
  const nextProduct =
    allProducts.length > 1
      ? allProducts[(currentIdx + 1) % allProducts.length]
      : null;

  const whatsappUrl = buildWhatsAppOrderUrl(settings.whatsappNumber, {
    orderType: isLimited ? 'limited' : 'signature',
    productTitle: isLimited
      ? `${product.title} (Edition ${String(
          Math.min(product.soldEditions + 1, product.maxEditions)
        ).padStart(2, '0')}/${product.maxEditions})`
      : product.title,
    totalPrice: displayPrice,
    launchOfferApplied: showLaunchPrice,
  });

  const mediumTags = [
    'Frosted Mirror',
    'Low-Iron Silvered Glass',
    'Hand-Etched',
    isLimited ? 'Numbered Series of 10' : 'Made to Order',
    'Architectural Relief',
  ];

  return (
    <article className="relative py-12 md:py-16 min-h-[82vh] animate-reveal">
      {/* Desktop Prev / Next Floating Controls (matching collctn.art/studio/alexcaps/work) */}
      {prevProduct && (
        <button
          type="button"
          onClick={() => onSelectProduct(prevProduct)}
          aria-label={`Previous artwork: ${prevProduct.title}`}
          className="hidden xl:flex fixed left-6 top-1/2 -translate-y-1/2 z-30 w-11 h-11 items-center justify-center rounded-full bg-white/85 backdrop-blur-md border border-[#EAEAEA] text-[#525252] hover:text-[#171717] hover:border-[#171717] transition-colors"
        >
          <ChevronLeft className="w-5 h-5" aria-hidden="true" />
        </button>
      )}
      {nextProduct && (
        <button
          type="button"
          onClick={() => onSelectProduct(nextProduct)}
          aria-label={`Next artwork: ${nextProduct.title}`}
          className="hidden xl:flex fixed right-6 top-1/2 -translate-y-1/2 z-30 w-11 h-11 items-center justify-center rounded-full bg-white/85 backdrop-blur-md border border-[#EAEAEA] text-[#525252] hover:text-[#171717] hover:border-[#171717] transition-colors"
        >
          <ChevronRight className="w-5 h-5" aria-hidden="true" />
        </button>
      )}

      <div className="max-w-5xl mx-auto px-6 space-y-10">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.18em] text-[#8A8A8A] hover:text-[#171717] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>BACK TO STUDIO</span>
        </button>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-14 items-start">
          {/* Left: Museum-scale Artwork Plate */}
          <div className="overflow-hidden rounded-2xl bg-[#F5F5F5]">
            <img
              src={optimizeAssetUrl(product.imageUrl)}
              alt={product.title}
              loading="eager"
              decoding="async"
              fetchPriority="high"
              referrerPolicy="no-referrer"
              className="w-full h-auto object-cover"
            />
          </div>

          {/* Right: Curatorial Accession & Acquisition */}
          <div className="space-y-7">
            <div className="space-y-3 border-b border-[#EFEFEF] pb-6">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.18em] text-[#8A8A8A]">
                  <span>
                    {isSold
                      ? 'Collected Archive'
                      : isLimited
                      ? 'Limited Edition'
                      : 'Signature Collection'}
                  </span>
                  <span aria-hidden="true">&middot;</span>
                  <span>{formatDimensionsWithUnit(product.dimensions, unit)}</span>
                </div>

                {/* in / cm unit toggle */}
                <div className="inline-flex items-center rounded-full border border-[#EFEFEF] p-0.5 text-[10.5px]">
                  <button
                    type="button"
                    onClick={() => setUnit('in')}
                    className={`px-2 py-0.5 rounded-full transition-colors ${
                      unit === 'in'
                        ? 'bg-[#171717] text-white'
                        : 'text-[#8A8A8A] hover:text-[#171717]'
                    }`}
                  >
                    in
                  </button>
                  <button
                    type="button"
                    onClick={() => setUnit('cm')}
                    className={`px-2 py-0.5 rounded-full transition-colors ${
                      unit === 'cm'
                        ? 'bg-[#171717] text-white'
                        : 'text-[#8A8A8A] hover:text-[#171717]'
                    }`}
                  >
                    cm
                  </button>
                </div>
              </div>

              <h1 className="font-display text-3xl sm:text-[40px] font-light tracking-[-0.025em] text-[#171717] leading-tight">
                {product.title}
              </h1>

              <p className="text-[14px] font-light text-[#737373]">{product.subtitle}</p>
            </div>

            <p className="text-[15px] font-light text-[#525252] leading-relaxed">
              {product.description}
            </p>

            {/* Subtle Medium Tags matching collctn.art/studio/alexcaps/work */}
            <div className="flex flex-wrap gap-1.5">
              {mediumTags.map((tag) => (
                <span
                  key={tag}
                  className="px-3 py-1 rounded-full text-[10px] tracking-[0.14em] uppercase text-[#8A8A8A] border border-[#EFEFEF]"
                >
                  {tag}
                </span>
              ))}
            </div>

            {/* Accession Details */}
            <dl className="border-t border-[#EFEFEF] divide-y divide-[#F5F5F5] text-xs">
              <div className="py-3 flex justify-between gap-4">
                <dt className="uppercase tracking-[0.14em] text-[#8A8A8A]">MEDIUM</dt>
                <dd className="text-[#171717] text-right">{product.medium}</dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="uppercase tracking-[0.14em] text-[#8A8A8A]">DIMENSIONS</dt>
                <dd className="font-mono text-[#171717]">
                  {formatDimensionsWithUnit(product.dimensions, unit)}
                </dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="uppercase tracking-[0.14em] text-[#8A8A8A]">AVAILABILITY</dt>
                <dd className="font-mono text-[#171717]">
                  {isSold
                    ? 'Collected / Sold Out'
                    : isLimited
                    ? `${product.maxEditions - product.soldEditions} of ${product.maxEditions} Remaining`
                    : 'Made to Order'}
                </dd>
              </div>
              <div className="py-3 flex justify-between items-baseline gap-4">
                <dt className="uppercase tracking-[0.14em] text-[#8A8A8A]">ACQUISITION</dt>
                <dd className="font-mono text-lg font-medium text-[#171717] tabular-nums">
                  {isSold ? 'Sold' : formatINR(displayPrice)}
                </dd>
              </div>
            </dl>

            {/* Edition Escalation Schedule */}
            {isLimited && schedule.length > 0 && (
              <div className="space-y-3 border-t border-[#EFEFEF] pt-5">
                <div className="flex items-center justify-between text-xs font-mono text-[#8A8A8A]">
                  <span>+25% EDITION ESCALATION</span>
                  <button
                    type="button"
                    onClick={onOpenCertificates}
                    className="underline underline-offset-4 text-[#171717]"
                  >
                    Verify Certificate
                  </button>
                </div>
                <div className="grid grid-cols-5 gap-1.5 text-center">
                  {schedule.map((tierPrice, idx) => {
                    const editionNum = idx + 1;
                    const isClaimed = editionNum <= product.soldEditions;
                    const isCurrent = !isSold && editionNum === product.soldEditions + 1;
                    return (
                      <div
                        key={editionNum}
                        className={`p-2 rounded-lg border text-[11px] font-mono tabular-nums ${
                          isCurrent
                            ? 'border-[#171717] bg-[#171717] text-white font-medium'
                            : isClaimed
                            ? 'border-[#EFEFEF] bg-[#F7F7F7] text-[#A3A3A3] line-through'
                            : 'border-[#EFEFEF] bg-white text-[#525252]'
                        }`}
                      >
                        <div>#{String(editionNum).padStart(2, '0')}</div>
                        <div>{formatINR(tierPrice)}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {productHistory.length > 0 && (
              <div className="border-t border-[#EFEFEF] pt-5 space-y-2">
                <p className="text-[11px] uppercase tracking-[0.16em] text-[#8A8A8A]">
                  PROVENANCE & PRICE LOG
                </p>
                <div className="space-y-1.5">
                  {productHistory.map((h) => (
                    <div
                      key={h.id}
                      className="flex justify-between text-xs font-mono text-[#525252]"
                    >
                      <span>
                        {h.editionNumber === 0 ? 'Initial Release' : `Edition #${h.editionNumber}`}
                      </span>
                      <span className="tabular-nums text-[#171717]">{formatINR(h.newPrice)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Actions */}
            {!isSold ? (
              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onAddToCart(product)}
                  className="flex-1 rounded-full inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-[#171717] text-white text-[11px] font-light uppercase tracking-[0.18em] hover:bg-black transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {isLimited
                      ? `Reserve Edition #${String(product.soldEditions + 1).padStart(2, '0')}`
                      : 'Acquire Artwork'}
                  </span>
                </button>
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-full inline-flex items-center justify-center gap-2 px-6 py-3.5 border border-[#E5E5E5] bg-white text-[#171717] text-[11px] font-light uppercase tracking-[0.16em] hover:border-[#171717] transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>WhatsApp Studio</span>
                </a>
              </div>
            ) : (
              <div className="rounded-2xl border border-[#EAEAEA] bg-[#FAFAFA] p-4 text-xs text-[#737373]">
                This artwork is permanently held in a private collection. You may commission a
                bespoke piece in the Custom Commission Studio.
              </div>
            )}
          </div>
        </div>
      </div>
    </article>
  );
};
