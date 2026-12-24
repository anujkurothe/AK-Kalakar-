import React, { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { Product } from '../types';
import { optimizeAssetUrl } from '../utils/assetUrls';

interface SoldWorksGalleryProps {
  products: Product[];
  onSelectProduct: (product: Product) => void;
}

export const SoldWorksGallery: React.FC<SoldWorksGalleryProps> = ({
  products,
  onSelectProduct,
}) => {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const soldWorks = products.filter(
    (p) =>
      p.collection === 'sold' ||
      !p.available ||
      (p.collection === 'limited' && p.maxEditions > 0 && p.soldEditions >= p.maxEditions)
  );

  return (
    <section id="sold-works" className="py-24 border-b border-[#EFEFEF] bg-white scroll-mt-24">
      <div className="max-w-6xl mx-auto px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14">
          <div className="space-y-2.5 max-w-xl">
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#8A8A8A]">
              03 · Sold Works
            </p>
            <h2 className="text-3xl sm:text-4xl font-normal tracking-[-0.02em] text-[#111111]">
              Collected archive
            </h2>
          </div>
          <p className="text-sm text-[#737373] max-w-md leading-relaxed">
            Previously acquired mirror works held in private residences and architectural spaces.
            Each archived piece remains documented for studio provenance.
          </p>
        </div>

        {soldWorks.length === 0 ? (
          <div className="rounded-2xl border border-[#EAEAEA] bg-[#FAFAFA] p-12 text-center text-sm text-[#737373]">
            No artworks currently moved to the Sold Archive.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-10">
            {soldWorks.map((product) => (
              <article key={product.id} className="group flex flex-col justify-between space-y-4">
                <div className="space-y-4">
                  <button
                    type="button"
                    onClick={() => onSelectProduct(product)}
                    aria-label={`Inspect archived artwork ${product.title}`}
                    className="block w-full aspect-square overflow-hidden rounded-2xl bg-[#F5F5F5] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111]/30"
                  >
                    {!failedImages[product.id] && product.imageUrl ? (
                      <img
                        src={optimizeAssetUrl(product.imageUrl)}
                        alt={product.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [product.id]: true }))
                        }
                        className="w-full h-full object-cover grayscale-[15%] group-hover:grayscale-0 transition-all duration-500"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center p-6 text-xs text-[#737373]">
                        {product.title}
                      </div>
                    )}
                  </button>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#8A8A8A]">
                      <span>{product.dimensions}</span>
                      <span className="text-[#111111]">SOLD</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectProduct(product)}
                      className="text-[16px] font-medium text-[#111111] hover:underline underline-offset-4 text-left"
                    >
                      {product.title}
                    </button>

                    <p className="text-[13px] text-[#737373] line-clamp-1">{product.subtitle}</p>
                  </div>
                </div>

                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => onSelectProduct(product)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525252] hover:text-[#111111] transition-colors"
                  >
                    <span>View archive record</span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
