import React, { useState } from 'react';
import { ArrowUpRight, Plus } from 'lucide-react';
import type { Product, SiteSettings } from '../types';
import { formatINR } from '../utils/pricing';
import { optimizeAssetUrl } from '../utils/assetUrls';

interface SignatureCollectionProps {
  products: Product[];
  settings: SiteSettings;
  offerUnlocked: boolean;
  onSelectProduct: (product: Product) => void;
  onAddToCart: (product: Product) => void;
}

const GalleryImage: React.FC<{ src: string; alt: string }> = ({ src, alt }) => {
  const [failed, setFailed] = useState(false);
  if (failed || !src) {
    return (
      <div className="w-full h-full bg-[#F5F5F5] flex items-center justify-center p-6">
        <p className="text-xs text-[#737373]">{alt}</p>
      </div>
    );
  }
  return (
    <img
      src={optimizeAssetUrl(src)}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]"
    />
  );
};

export const SignatureCollection: React.FC<SignatureCollectionProps> = ({
  products,
  settings,
  offerUnlocked,
  onSelectProduct,
  onAddToCart,
}) => {
  const collectionItems = products.filter(
    (p) => p.collection === 'signature' && p.available
  );

  return (
    <section id="the-collection" className="py-24 border-b border-[#EFEFEF] bg-white scroll-mt-24">
      <div className="max-w-6xl mx-auto px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14">
          <div className="space-y-2.5 max-w-xl">
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#8A8A8A]">
              01 · The Collection
            </p>
            <h2 className="text-3xl sm:text-4xl font-normal tracking-[-0.02em] text-[#111111]">
              Signature mirror works
            </h2>
          </div>
          <p className="text-sm text-[#737373] max-w-md leading-relaxed">
            Fixed-price studio originals crafted to order on low-iron silvered glass. Select any
            artwork to inspect specifications and provenance.
          </p>
        </div>

        {collectionItems.length === 0 ? (
          <div className="rounded-2xl border border-[#EAEAEA] bg-[#FAFAFA] p-12 text-center text-sm text-[#737373]">
            All current Signature works have been acquired. View Sold Works or request a custom
            commission below.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-10">
            {collectionItems.map((product) => {
              const showLaunchPrice =
                offerUnlocked &&
                settings.launchOfferActive &&
                settings.launchOfferSlotsRemaining > 0 &&
                product.launchOfferEligible &&
                product.currentPrice > settings.launchOfferPrice;

              return (
                <article key={product.id} className="group flex flex-col justify-between space-y-4">
                  <div className="space-y-4">
                    <button
                      type="button"
                      onClick={() => onSelectProduct(product)}
                      aria-label={`View artwork page for ${product.title}`}
                      className="block w-full aspect-square overflow-hidden rounded-2xl bg-[#F5F5F5] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111]/30"
                    >
                      <GalleryImage src={product.imageUrl} alt={product.title} />
                    </button>

                    <div className="space-y-1">
                      <div className="flex items-baseline justify-between gap-4">
                        <button
                          type="button"
                          onClick={() => onSelectProduct(product)}
                          className="text-[16px] font-medium text-[#111111] hover:underline underline-offset-4 text-left"
                        >
                          {product.title}
                        </button>

                        <div className="text-right shrink-0">
                          {showLaunchPrice ? (
                            <div className="flex items-baseline gap-2">
                              <span className="font-mono text-xs text-[#A3A3A3] line-through tabular-nums">
                                {formatINR(product.currentPrice)}
                              </span>
                              <span className="font-mono text-sm font-medium text-[#111111] tabular-nums">
                                {formatINR(settings.launchOfferPrice)}
                              </span>
                            </div>
                          ) : (
                            <span className="font-mono text-sm font-medium text-[#111111] tabular-nums">
                              {formatINR(product.currentPrice)}
                            </span>
                          )}
                        </div>
                      </div>

                      <p className="text-[13px] text-[#737373] line-clamp-1">
                        {product.subtitle} · {product.dimensions}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 flex items-center justify-between gap-4">
                    <button
                      type="button"
                      onClick={() => onSelectProduct(product)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525252] hover:text-[#111111] transition-colors whitespace-nowrap"
                    >
                      <span>View artwork</span>
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onAddToCart(product)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5E5] bg-white px-4 py-2 text-xs font-medium text-[#111111] hover:border-[#111111] transition-colors whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Acquire</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
