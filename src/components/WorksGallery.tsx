import React, { useMemo, useState } from 'react';
import { ArrowRight, Plus, Sparkles } from 'lucide-react';
import type { Product, SiteSettings } from '../types';
import { formatINR } from '../utils/pricing';
import { optimizeAssetUrl } from '../utils/assetUrls';

interface WorksGalleryProps {
  products: Product[];
  settings: SiteSettings;
  offerUnlocked: boolean;
  onSelectProduct: (product: Product) => void;
  onAddToCart: (product: Product) => void;
  onOpenOfferModal: () => void;
  onOpenCustom: () => void;
  onOpenCertificates: () => void;
}

type CategoryFilter = 'all' | 'signature' | 'limited' | 'sold';
type AvailabilityFilter = 'all' | 'available' | 'sold';

export const WorksGallery: React.FC<WorksGalleryProps> = ({
  products,
  settings,
  offerUnlocked,
  onSelectProduct,
  onAddToCart,
  onOpenOfferModal,
  onOpenCustom,
  onOpenCertificates,
}) => {
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [availability, setAvailability] = useState<AvailabilityFilter>('all');

  const isProductSold = (p: Product) =>
    p.collection === 'sold' ||
    !p.available ||
    (p.collection === 'limited' && p.maxEditions > 0 && p.soldEditions >= p.maxEditions);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (category !== 'all' && p.collection !== category) return false;
      const sold = isProductSold(p);
      if (availability === 'available' && sold) return false;
      if (availability === 'sold' && !sold) return false;
      return true;
    });
  }, [products, category, availability]);

  const categoryTabs: { id: CategoryFilter; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: products.length },
    {
      id: 'signature',
      label: 'Signature',
      count: products.filter((p) => p.collection === 'signature').length,
    },
    {
      id: 'limited',
      label: 'Limited Editions',
      count: products.filter((p) => p.collection === 'limited').length,
    },
    {
      id: 'sold',
      label: 'Sold Archive',
      count: products.filter((p) => p.collection === 'sold').length,
    },
  ];

  const availabilityTabs: { id: AvailabilityFilter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'available', label: 'Available' },
    { id: 'sold', label: 'Sold' },
  ];

  return (
    <section className="bg-white py-12 md:py-16 px-6 min-h-[78vh] animate-reveal">
      <div className="max-w-6xl mx-auto">
        {/* Top Studio Manifesto (matching collctn.art/studio/alexcaps/works) */}
        <p className="text-sm sm:text-[15px] font-light text-[#525252] max-w-3xl leading-relaxed pb-10 border-b border-[#EFEFEF]">
          Every mirror piece is etched by hand, one at a time. Popular designs are released as a
          numbered Limited Series of ten. The first edition is priced lowest, and each confirmed
          sale lifts the next edition price by 25%, so earlier collectors lock in studio allocation.
          Once a series reaches 10 of 10, that edition closes permanently.
        </p>

        {/* 12-Column Sidebar + Gallery Grid Layout */}
        <div className="md:grid md:grid-cols-12 md:gap-x-10 mt-8 md:mt-10">
          {/* Left Sticky Sidebar */}
          <aside className="md:col-span-3 space-y-8 mb-10 md:mb-0">
            <div>
              <h1 className="font-display text-[22px] font-light text-[#171717] tracking-[-0.02em] mb-4">
                Works
              </h1>
              <div className="flex flex-wrap md:flex-col gap-2 md:gap-1.5">
                {categoryTabs.map((tab) => {
                  const active = category === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setCategory(tab.id)}
                      className={`text-left text-[13px] py-1 transition-colors flex items-center justify-between gap-2 ${
                        active
                          ? 'text-[#171717] font-medium underline underline-offset-4'
                          : 'text-[#737373] font-light hover:text-[#171717]'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span className="text-[11px] font-mono text-[#A3A3A3] tabular-nums">
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-5 border-t border-[#EFEFEF]">
              <p className="text-[10.5px] uppercase tracking-[0.2em] text-[#8A8A8A] mb-3">
                SHOW
              </p>
              <div className="flex flex-wrap md:flex-col gap-2 md:gap-1.5">
                {availabilityTabs.map((tab) => {
                  const active = availability === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setAvailability(tab.id)}
                      className={`text-left text-[13px] py-0.5 transition-colors ${
                        active
                          ? 'text-[#171717] font-medium'
                          : 'text-[#737373] font-light hover:text-[#171717]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-5 border-t border-[#EFEFEF] space-y-3 text-xs">
              {settings.launchOfferActive && (
                <button
                  type="button"
                  onClick={onOpenOfferModal}
                  className="w-full rounded-xl border border-[#EAEAEA] bg-[#FAFAFA] p-3.5 text-left hover:border-[#171717] transition-colors space-y-1"
                >
                  <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] text-[#171717]">
                    <Sparkles className="w-3 h-3" aria-hidden="true" />
                    <span>{offerUnlocked ? 'Offer Active' : 'Launch Offer'}</span>
                  </span>
                  <p className="text-[#525252] font-light">
                    {offerUnlocked
                      ? `${formatINR(settings.launchOfferPrice)} allocation unlocked`
                      : `Unlock ${formatINR(settings.launchOfferPrice)} studio piece`}
                  </p>
                </button>
              )}

              <button
                type="button"
                onClick={onOpenCustom}
                className="w-full flex items-center justify-between text-[#525252] hover:text-[#171717] py-1 transition-colors"
              >
                <span>Commission a Piece</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onOpenCertificates}
                className="w-full flex items-center justify-between text-[#525252] hover:text-[#171717] py-1 transition-colors"
              >
                <span>Verify Certificate</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </aside>

          {/* Right Artwork Grid */}
          <div className="md:col-span-9">
            {filteredProducts.length === 0 ? (
              <div className="rounded-2xl border border-[#EAEAEA] bg-[#FAFAFA] p-14 text-center space-y-3">
                <p className="text-sm text-[#737373]">
                  No works match the current filter selection.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setCategory('all');
                    setAvailability('all');
                  }}
                  className="text-xs font-medium text-[#171717] underline underline-offset-4"
                >
                  Reset filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-x-4 gap-y-8 md:gap-x-6 md:gap-y-10">
                {filteredProducts.map((product) => {
                  const sold = isProductSold(product);
                  const isLimited = product.collection === 'limited';
                  const showLaunchPrice =
                    !sold &&
                    offerUnlocked &&
                    settings.launchOfferActive &&
                    settings.launchOfferSlotsRemaining > 0 &&
                    product.launchOfferEligible &&
                    product.currentPrice > settings.launchOfferPrice;

                  return (
                    <article key={product.id} className="group flex flex-col justify-between">
                      <div>
                        <button
                          type="button"
                          onClick={() => onSelectProduct(product)}
                          aria-label={`View artwork ${product.title}`}
                          className="relative block w-full aspect-square overflow-hidden rounded-xl bg-[#F5F5F5] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#171717]/30"
                        >
                          <img
                            src={optimizeAssetUrl(product.imageUrl)}
                            alt={product.title}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className={`w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03] ${
                              sold ? 'opacity-80 grayscale-[20%]' : ''
                            }`}
                          />
                        </button>

                        <div className="mt-3 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => onSelectProduct(product)}
                              className="text-[14px] font-medium text-[#171717] hover:underline underline-offset-4 text-left line-clamp-1"
                            >
                              {product.title}, 2026
                            </button>

                            <span className="shrink-0 font-mono text-[13px] text-[#171717] tabular-nums">
                              {sold ? (
                                <span className="text-[#8A8A8A]">Sold</span>
                              ) : showLaunchPrice ? (
                                <span className="inline-flex items-baseline gap-1.5">
                                  <span className="text-[11px] text-[#A3A3A3] line-through">
                                    {formatINR(product.currentPrice)}
                                  </span>
                                  <span>{formatINR(settings.launchOfferPrice)}</span>
                                </span>
                              ) : (
                                formatINR(product.currentPrice)
                              )}
                            </span>
                          </div>

                          <p className="text-[12px] font-light text-[#737373] line-clamp-1">
                            {isLimited
                              ? `${product.soldEditions}/${product.maxEditions} sold · ${product.dimensions}`
                              : product.dimensions}
                          </p>
                        </div>
                      </div>

                      {!sold && (
                        <div className="mt-2.5 flex items-center justify-between text-[11px]">
                          <button
                            type="button"
                            onClick={() => onSelectProduct(product)}
                            className="text-[#737373] hover:text-[#171717] transition-colors"
                          >
                            View details
                          </button>
                          <button
                            type="button"
                            onClick={() => onAddToCart(product)}
                            className="inline-flex items-center gap-1 text-[#171717] font-medium hover:underline underline-offset-4"
                          >
                            <Plus className="w-3 h-3" aria-hidden="true" />
                            <span>Acquire</span>
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
