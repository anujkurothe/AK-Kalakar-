import React, { useState } from 'react';
import { MessageCircle } from 'lucide-react';
import {
  buildWhatsAppOrderUrl,
  formatINR,
  getMirrorPrice,
  REVIEW_REFUND_INR,
  type MirrorEditionId,
} from '../utils/pricing';
import { ArtworkLightbox, type LightboxImage } from './ArtworkLightbox';

interface HeroSectionProps {
  whatsappNumber: string;
  onOrderEdition: (edition: MirrorEditionId) => void;
}

const SINGLE_IMG_URL = '/assets/aistudio/clean_1000347679_e7dce4e1.webp';
const couplePortraitImg = '/assets/aistudio/clean_1000347708_3e7209e3.webp';
const SINGLE_ALT_URL = '/assets/aistudio/1797613398882_1ca325d6.webp';

const LIGHTBOX_IMAGES: LightboxImage[] = [
  {
    src: SINGLE_IMG_URL,
    alt: 'Single Portrait — 12×12 in frosted mirror artwork',
  },
  {
    src: couplePortraitImg,
    alt: 'Couple Portrait — 12×12 in frosted mirror artwork',
  },
  {
    src: SINGLE_ALT_URL,
    alt: 'Single Portrait — natural light view',
  },
];

const EDITIONS: Array<{
  id: MirrorEditionId;
  title: string;
  price: number;
  imageUrl: string;
  alt: string;
  lightboxIndex: number;
}> = [
  {
    id: 'single',
    title: 'Single Portrait',
    price: getMirrorPrice('single', '8x8').inr,
    imageUrl: SINGLE_IMG_URL,
    alt: 'Single Portrait — 12×12 in frosted mirror artwork',
    lightboxIndex: 0,
  },
  {
    id: 'couple',
    title: 'Couple Portrait',
    price: getMirrorPrice('couple', '8x8').inr,
    imageUrl: couplePortraitImg,
    alt: 'Couple Portrait — 12×12 in frosted mirror artwork',
    lightboxIndex: 1,
  },
];

export const HeroSection: React.FC<HeroSectionProps> = ({
  whatsappNumber,
  onOrderEdition,
}) => {
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);

  const whatsappUrl = buildWhatsAppOrderUrl(whatsappNumber, {
    orderType: 'enquiry',
    productTitle: 'Custom Frosted Mirror Request (Beyond Single / Couple)',
  });

  return (
    <section
      id="studio-intro"
      className="pt-8 pb-14 md:pt-12 md:pb-20 px-4 sm:px-6"
    >
      <div className="max-w-[720px] mx-auto animate-reveal">
        <h1 className="font-display text-[26px] sm:text-[40px] font-light tracking-[-0.025em] text-[#121417] text-center leading-[1.2] mb-7 sm:mb-10">
          Moments, etched to stay.
        </h1>

        {/* Side-by-Side 2-Up Frosted Glass Showcase even on Mobile */}
        <div className="grid grid-cols-2 gap-3 sm:gap-6">
          {EDITIONS.map((item) => (
            <div
              key={item.id}
              className="glass-panel rounded-[22px] sm:rounded-[26px] p-2.5 sm:p-4 flex flex-col transition-transform duration-300 ease-out hover:-translate-y-0.5"
            >
              <button
                type="button"
                onClick={() => {
                  setLightboxIndex(item.lightboxIndex);
                  setLightboxOpen(true);
                }}
                aria-label={`View ${item.title} fullscreen`}
                data-testid={`hero-${item.id}-image-button`}
                className="group relative aspect-square w-full overflow-hidden rounded-[14px] sm:rounded-[18px] bg-[#E6EAEE] glass-frame cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#121417]/30"
              >
                <img
                  src={item.imageUrl}
                  alt={item.alt}
                  loading="eager"
                  decoding="async"
                  fetchPriority="high"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.025]"
                />
              </button>

              <div className="mt-2.5 sm:mt-3.5 px-0.5 flex flex-col gap-2">
                <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5 sm:gap-1.5">
                  <p className="text-[13px] sm:text-[15px] font-medium text-[#121417] leading-snug truncate">
                    {item.title}
                  </p>
                  <span
                    data-testid={`hero-${item.id}-price`}
                    className="font-mono text-[11.5px] sm:text-[13px] text-[#434950] tabular-nums shrink-0"
                  >
                    From {formatINR(item.price)}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onOrderEdition(item.id)}
                  data-testid={`hero-order-${item.id}`}
                  className="glass-btn-primary w-full h-9 sm:h-10 rounded-full text-[10.5px] sm:text-[11px] font-light tracking-[0.16em] uppercase transition-colors"
                >
                  Order
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Minimal Review Refund Line + Personal Custom WhatsApp Invitation */}
        <div className="mt-8 sm:mt-10 flex flex-col items-center text-center space-y-5">
          <p className="text-[12.5px] sm:text-[13px] font-light text-[#434950] leading-relaxed max-w-md">
            Share a genuine 10-second video with your piece and get{' '}
            <span className="font-medium text-[#121417] tabular-nums">
              {formatINR(REVIEW_REFUND_INR)}
            </span>{' '}
            back.
          </p>

          <div className="w-full max-w-md border-t border-white/70 pt-6 flex flex-col items-center gap-3">
            <p className="text-[12.5px] font-light text-[#5C646D]">
              Need something more customized?
            </p>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="hero-whatsapp-cta"
              className="glass-btn-secondary inline-flex items-center justify-center gap-2 h-10 px-6 rounded-full text-[11px] font-normal tracking-[0.14em] uppercase transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Talk on WhatsApp</span>
            </a>
          </div>
        </div>
      </div>

      <ArtworkLightbox
        images={LIGHTBOX_IMAGES}
        initialIndex={lightboxIndex}
        isOpen={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
      />
    </section>
  );
};
