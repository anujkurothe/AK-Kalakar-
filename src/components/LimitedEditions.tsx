import React, { useState } from 'react';
import { ArrowUpRight, Award, MessageCircle, Plus, TrendingUp } from 'lucide-react';
import type { PricingHistoryEntry, Product, SiteSettings } from '../types';
import {
  buildWhatsAppOrderUrl,
  calculateNextEditionPrice,
  formatINR,
} from '../utils/pricing';
import { optimizeAssetUrl } from '../utils/assetUrls';

interface LimitedEditionsProps {
  products: Product[];
  pricingHistory: PricingHistoryEntry[];
  settings: SiteSettings;
  onSelectProduct: (product: Product) => void;
  onAddToCart: (product: Product) => void;
  onOpenCertificates: () => void;
}

export const LimitedEditions: React.FC<LimitedEditionsProps> = ({
  products,
  pricingHistory,
  settings,
  onSelectProduct,
  onAddToCart,
  onOpenCertificates,
}) => {
  const limitedItems = products.filter((p) => p.collection === 'limited');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  return (
    <section
      id="limited-editions"
      className="py-24 border-b border-[#EFEFEF] bg-[#FAFAFA] scroll-mt-24"
    >
      <div className="max-w-6xl mx-auto px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14">
          <div className="space-y-2.5 max-w-2xl">
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#8A8A8A]">
              02 · Limited Editions
            </p>
            <h2 className="text-3xl sm:text-4xl font-normal tracking-[-0.02em] text-[#111111]">
              Numbered releases · +25% per sale
            </h2>
          </div>
          <div className="space-y-2.5 max-w-md">
            <p className="text-sm text-[#737373] leading-relaxed">
              Strictly limited to 10 collector orders per design. Each confirmed sale issues a
              Digital Certificate and raises the next edition price by 25%.
            </p>
            <button
              type="button"
              onClick={onOpenCertificates}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#111111] underline underline-offset-4 hover:text-[#525252]"
            >
              <Award className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Verify a Digital Certificate</span>
            </button>
          </div>
        </div>

        {limitedItems.length === 0 ? (
          <div className="rounded-2xl border border-[#EAEAEA] bg-white p-12 text-center text-sm text-[#737373]">
            No Limited Editions currently scheduled.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
            {limitedItems.map((product) => {
              const remaining = Math.max(0, product.maxEditions - product.soldEditions);
              const isSoldOut = remaining <= 0 || !product.available;
              const nextEscalatedPrice =
                remaining > 1 ? calculateNextEditionPrice(product.currentPrice) : null;

              const productHistory = pricingHistory
                .filter((h) => h.productId === product.id)
                .slice(0, 3);

              const whatsappUrl = buildWhatsAppOrderUrl(settings.whatsappNumber, {
                orderType: 'limited',
                productTitle: `${product.title} (Edition ${String(
                  Math.min(product.soldEditions + 1, product.maxEditions)
                ).padStart(2, '0')}/${product.maxEditions})`,
                totalPrice: product.currentPrice,
              });

              return (
                <article
                  key={product.id}
                  className="rounded-2xl border border-[#EAEAEA] bg-white overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => onSelectProduct(product)}
                      aria-label={`View artwork page for ${product.title}`}
                      className="block w-full aspect-[4/3] overflow-hidden bg-[#F5F5F5]"
                    >
                      {!failedImages[product.id] ? (
                        <img
                          src={optimizeAssetUrl(product.imageUrl)}
                          alt={product.title}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedImages((prev) => ({ ...prev, [product.id]: true }))
                          }
                          className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-500"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs text-[#737373]">
                          {product.title}
                        </div>
                      )}
                    </button>

                    <div className="p-8 space-y-6">
                      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#F0F0F0] pb-5">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 text-[11px] font-mono text-[#8A8A8A]">
                            <span>
                              {isSoldOut
                                ? `SOLD OUT (${product.maxEditions}/${product.maxEditions})`
                                : `EDITION ${String(product.soldEditions + 1).padStart(2, '0')} OF ${product.maxEditions}`}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{product.dimensions}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onSelectProduct(product)}
                            className="text-2xl font-normal tracking-tight text-[#111111] hover:underline underline-offset-4 text-left"
                          >
                            {product.title}
                          </button>
                        </div>

                        <div className="text-right">
                          <p className="text-[11px] text-[#8A8A8A]">
                            {isSoldOut ? 'Status' : 'Current Edition'}
                          </p>
                          <p className="font-mono text-2xl font-medium text-[#111111] tabular-nums">
                            {isSoldOut ? 'Sold' : formatINR(product.currentPrice)}
                          </p>
                        </div>
                      </div>

                      <p className="text-sm text-[#525252] leading-relaxed">{product.description}</p>

                      {/* 10-Edition Allocation Bar */}
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between text-xs font-mono text-[#737373]">
                          <span className="tabular-nums">
                            {product.soldEditions} / {product.maxEditions} Sold
                          </span>
                          <span className="tabular-nums text-[#111111]">
                            {remaining} Remaining
                          </span>
                        </div>
                        <div className="grid grid-cols-10 gap-1.5" aria-hidden="true">
                          {Array.from({ length: product.maxEditions }).map((_, idx) => (
                            <div
                              key={idx}
                              className={`h-1.5 rounded-full ${
                                idx < product.soldEditions ? 'bg-[#181818]' : 'bg-[#EAEAEA]'
                              }`}
                            />
                          ))}
                        </div>
                      </div>

                      {/* Next Escalation & Provenance */}
                      <div className="border-t border-[#F0F0F0] pt-5 space-y-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-1.5 text-[#525252]">
                            <TrendingUp className="w-3.5 h-3.5 text-[#111111]" aria-hidden="true" />
                            <span>Next Edition Escalation (+25%)</span>
                          </span>
                          <span className="font-mono text-[#111111] tabular-nums">
                            {isSoldOut
                              ? 'Edition Closed'
                              : nextEscalatedPrice
                              ? formatINR(nextEscalatedPrice)
                              : 'Final Edition'}
                          </span>
                        </div>

                        {productHistory.length > 0 && (
                          <div className="space-y-1.5 pt-1">
                            {productHistory.map((entry) => (
                              <div
                                key={entry.id}
                                className="flex items-center justify-between text-xs font-mono text-[#737373]"
                              >
                                <span>
                                  {entry.editionNumber === 0
                                    ? 'Initial Release'
                                    : `Edition #${String(entry.editionNumber).padStart(2, '0')} Sold`}
                                </span>
                                <span className="tabular-nums text-[#111111]">
                                  {entry.previousPrice > 0
                                    ? `${formatINR(entry.previousPrice)} -> ${formatINR(
                                        entry.newPrice
                                      )}`
                                    : formatINR(entry.newPrice)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="px-8 pb-8 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={isSoldOut}
                      onClick={() => onAddToCart(product)}
                      className="flex-1 rounded-full inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#181818] text-white text-xs font-medium hover:bg-black disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {isSoldOut
                          ? 'Sold Out'
                          : `Reserve Edition #${String(product.soldEditions + 1).padStart(2, '0')}`}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectProduct(product)}
                      className="rounded-full inline-flex items-center gap-1.5 px-4 py-3 border border-[#E5E5E5] text-xs text-[#111111] hover:border-[#111111] transition-colors whitespace-nowrap"
                    >
                      <span>View Page</span>
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>

                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`WhatsApp enquiry for ${product.title}`}
                      className="rounded-full inline-flex items-center gap-1.5 px-4 py-3 border border-[#E5E5E5] text-xs text-[#111111] hover:border-[#111111] transition-colors whitespace-nowrap"
                    >
                      <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>WhatsApp</span>
                    </a>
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
