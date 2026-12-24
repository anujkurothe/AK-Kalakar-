import React from 'react';
import { MessageCircle } from 'lucide-react';
import type { SiteSettings } from '../types';
import { buildWhatsAppOrderUrl } from '../utils/pricing';

interface ContactPageProps {
  settings: SiteSettings;
  onOpenCustom: () => void;
}

export const ContactPage: React.FC<ContactPageProps> = ({
  settings,
  onOpenCustom,
}) => {
  const whatsappUrl = buildWhatsAppOrderUrl(settings.whatsappNumber, {
    orderType: 'enquiry',
    productTitle: 'Custom Mirror Enquiry',
  });

  return (
    <section className="py-20 md:py-28 px-4 sm:px-6 min-h-[75vh] animate-reveal flex items-center justify-center">
      <div className="w-full max-w-lg mx-auto glass-panel rounded-[28px] px-7 py-12 sm:px-12 sm:py-14 text-center space-y-7">
        <h1 className="font-display text-3xl sm:text-[42px] font-light tracking-[-0.025em] text-[#121417] leading-tight">
          Get in touch
        </h1>
        <p className="text-[14.5px] font-light text-[#434950] leading-relaxed">
          Mumbai Studio &middot; Worldwide shipping
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={onOpenCustom}
            className="glass-btn-primary w-full sm:w-auto rounded-full px-8 py-3.5 text-[11px] font-light tracking-[0.2em] uppercase transition-colors whitespace-nowrap"
          >
            ORDER CUSTOM MIRROR
          </button>

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="glass-btn-secondary w-full sm:w-auto rounded-full px-8 py-3.5 text-[11px] font-normal tracking-[0.2em] uppercase inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
            <span>WHATSAPP</span>
          </a>
        </div>
      </div>
    </section>
  );
};
