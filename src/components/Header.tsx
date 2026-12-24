import React from 'react';
import { Pencil } from 'lucide-react';
import { DEFAULT_SITE_SETTINGS } from '../data/catalog';
import type { AppSection, SiteSettings } from '../types';
import { buildArtisticEnquiryWhatsAppUrl } from '../utils/pricing';
import { normalizeSiteContent } from '../utils/siteContent';

interface HeaderProps {
  activeSection: AppSection;
  onNavigate: (section: AppSection) => void;
  cartCount?: number;
  onOpenCart?: () => void;
  settings?: SiteSettings;
  isAdmin?: boolean;
  onEditHeader?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeSection,
  onNavigate,
  settings,
  isAdmin = false,
  onEditHeader,
}) => {
  const content = normalizeSiteContent(settings?.content);
  const navItems: { label: string; section: AppSection }[] = [
    { label: content.navStudioLabel, section: 'home' },
    { label: content.navAboutLabel, section: 'about' },
    ...(isAdmin ? [{ label: 'Admin', section: 'admin' as AppSection }] : []),
  ];

  const whatsappUrl = buildArtisticEnquiryWhatsAppUrl(
    settings?.whatsappNumber || DEFAULT_SITE_SETTINGS.whatsappNumber,
    content.whatsappEnquiryText
  );

  const handleLinkClick = (section: AppSection) => {
    onNavigate(section);
  };

  return (
    <header className="sticky top-0 z-40 shrink-0 glass-header no-print">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        {/* Unified Centered Gallery Masthead for both Mobile and Desktop */}
        <div className="flex flex-col items-center pt-3.5 pb-2.5 sm:pt-5 sm:pb-3.5 relative">
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => handleLinkClick('home')}
              className="font-display text-[20px] sm:text-[25px] font-light tracking-[0.26em] sm:tracking-[0.3em] text-[#171717] uppercase whitespace-nowrap hover:opacity-70 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#171717]/25"
            >
              {content.brandName}
            </button>
            {isAdmin && onEditHeader && (
              <button
                type="button"
                onClick={onEditHeader}
                aria-label="Edit header and menu"
                title="Edit Menu & Enquiry"
                data-testid="admin-edit-header-button"
                className="inline-flex items-center justify-center w-6 h-6 rounded-full border border-[#121417]/18 bg-white/75 text-[#121417] hover:bg-[#121417] hover:text-white transition-colors shrink-0 cursor-pointer"
              >
                <Pencil className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
          </div>

          <nav
            aria-label="Primary Navigation"
            className="flex items-center justify-center gap-6 sm:gap-10 mt-2.5 sm:mt-3.5 max-w-full"
          >
            {navItems.map((item) => {
              const isActive = item.section === activeSection;
              return (
                <button
                  key={item.section}
                  type="button"
                  onClick={() => handleLinkClick(item.section)}
                  data-testid={`nav-${item.section}`}
                  className={`text-[10px] sm:text-[11px] font-light uppercase tracking-[0.14em] sm:tracking-[0.2em] transition-colors whitespace-nowrap shrink-0 pb-1 border-b ${
                    isActive
                      ? 'text-[#121417] border-[#121417] font-normal'
                      : 'text-[#5C646D] border-transparent hover:text-[#121417]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Chat on WhatsApp for inquiry"
              title="WhatsApp Enquiry"
              data-testid="header-whatsapp-button"
              className="inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 -mt-0.5 rounded-full border border-[#121417]/22 bg-white/55 text-[#121417] hover:bg-[#1E8E5A] hover:border-[#1E8E5A] hover:text-white active:scale-95 transition-all shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#171717]/25"
            >
              <svg
                viewBox="0 0 24 24"
                className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current"
                aria-hidden="true"
              >
                <path d="M12.04 2C6.55 2 2.09 6.46 2.09 11.95c0 1.75.46 3.46 1.33 4.97L2 22l5.22-1.37a9.92 9.92 0 0 0 4.82 1.24h.01c5.49 0 9.95-4.46 9.95-9.95 0-2.66-1.03-5.16-2.92-7.04A9.88 9.88 0 0 0 12.04 2Zm0 18.2h-.01a8.23 8.23 0 0 1-4.2-1.15l-.3-.18-3.1.81.83-3.02-.2-.31a8.24 8.24 0 0 1-1.26-4.4c0-4.56 3.71-8.27 8.28-8.27 2.21 0 4.29.86 5.85 2.43a8.22 8.22 0 0 1 2.42 5.85c0 4.56-3.71 8.27-8.31 8.24Zm4.54-6.19c-.25-.12-1.47-.73-1.7-.81-.23-.08-.39-.12-.56.12-.17.25-.64.81-.79.98-.14.17-.29.19-.54.06-.25-.12-1.05-.39-2-1.23-.74-.66-1.24-1.47-1.38-1.72-.14-.25-.02-.38.11-.5.11-.11.25-.29.37-.43.12-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.35-.77-1.85-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.23.25-.87.85-.87 2.07 0 1.22.89 2.4 1.01 2.57.12.17 1.75 2.67 4.24 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.68-1.18.21-.58.21-1.08.15-1.18-.06-.1-.23-.17-.48-.29Z" />
              </svg>
            </a>
          </nav>
        </div>
      </div>
    </header>
  );
};
