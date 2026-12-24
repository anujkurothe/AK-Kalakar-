import React, { useEffect, useState } from 'react';
import { Check, Loader2, X } from 'lucide-react';
import type { Product, SiteSettings } from '../types';
import { sanitizeWhatsAppNumber } from '../utils/pricing';
import {
  normalizeSiteContent,
  SITE_CONTENT_LIMITS,
  type SiteContent,
} from '../utils/siteContent';

export type InlineEditTarget =
  | { scope: 'header' }
  | { scope: 'studio' }
  | { scope: 'about' }
  | { scope: 'artwork'; product: Product }
  | null;

interface AdminInlineEditorModalProps {
  target: InlineEditTarget;
  settings: SiteSettings;
  onClose: () => void;
  onSaveSettings: (nextSettings: SiteSettings) => Promise<void>;
  onSaveProduct: (nextProduct: Product, previousPrice: number) => Promise<void>;
}

const FieldLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <label className="block text-[10.5px] font-medium uppercase tracking-[0.16em] text-[#5C646D] mb-1.5">
    {children}
  </label>
);

const inputCls =
  'glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-[#121417] placeholder:text-[#8A949F]';

export const AdminInlineEditorModal: React.FC<AdminInlineEditorModalProps> = ({
  target,
  settings,
  onClose,
  onSaveSettings,
  onSaveProduct,
}) => {
  const [contentDraft, setContentDraft] = useState<SiteContent>(() =>
    normalizeSiteContent(settings.content)
  );
  const [whatsappDraft, setWhatsappDraft] = useState(settings.whatsappNumber);
  const [productDraft, setProductDraft] = useState<Product | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!target) return;
    setContentDraft(normalizeSiteContent(settings.content));
    setWhatsappDraft(settings.whatsappNumber);
    setProductDraft(target.scope === 'artwork' ? { ...target.product } : null);
    setSaving(false);
    setSavedOk(false);
    setError('');
  }, [target, settings]);

  useEffect(() => {
    if (!target) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target, saving, onClose]);

  if (!target) return null;

  const setField = <K extends keyof SiteContent>(key: K, value: string) => {
    setContentDraft((prev) => ({
      ...prev,
      [key]: value.slice(0, SITE_CONTENT_LIMITS[key]),
    }));
  };

  const titleByScope: Record<Exclude<InlineEditTarget, null>['scope'], string> = {
    header: 'Edit Menu & Enquiry',
    studio: 'Edit 3D Studio Copy',
    about: 'Edit About Page',
    artwork: 'Edit Artwork',
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSavedOk(false);

    try {
      if (target.scope === 'artwork' && productDraft) {
        await onSaveProduct(
          {
            ...productDraft,
            currentPrice: Math.max(1, Math.round(Number(productDraft.currentPrice) || 1)),
            basePrice: Math.max(
              1,
              Math.round(
                productDraft.collection === 'signature'
                  ? Number(productDraft.currentPrice) || productDraft.basePrice
                  : Number(productDraft.basePrice) || 1
              )
            ),
          },
          target.product.currentPrice
        );
      } else {
        await onSaveSettings({
          ...settings,
          whatsappNumber:
            target.scope === 'header'
              ? sanitizeWhatsAppNumber(whatsappDraft)
              : settings.whatsappNumber,
          content: normalizeSiteContent(contentDraft),
        });
      }
      setSavedOk(true);
      window.setTimeout(() => onClose(), 420);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save changes.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titleByScope[target.scope]}
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#121417]/35 backdrop-blur-sm animate-reveal"
      onClick={() => !saving && onClose()}
    >
      <div
        className="w-full sm:max-w-xl max-h-[88dvh] flex flex-col glass-panel rounded-t-[28px] sm:rounded-[28px] border border-white/80 shadow-[0_32px_80px_-24px_rgba(18,20,23,0.35)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 px-5 sm:px-6 py-4 border-b border-[#121417]/10 shrink-0">
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#5C646D]">
              Live Admin Editor
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-light text-[#121417]">
              {titleByScope[target.scope]}
            </h2>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close editor"
            className="w-9 h-9 rounded-full border border-[#121417]/14 bg-white/70 hover:bg-white flex items-center justify-center text-[#121417] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
          <div className="overflow-y-auto px-5 sm:px-6 py-5 space-y-4">
            {target.scope === 'header' && (
              <>
                <div>
                  <FieldLabel>Brand Name</FieldLabel>
                  <input
                    type="text"
                    required
                    value={contentDraft.brandName}
                    onChange={(e) => setField('brandName', e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <FieldLabel>Studio Nav Label</FieldLabel>
                    <input
                      type="text"
                      required
                      value={contentDraft.navStudioLabel}
                      onChange={(e) => setField('navStudioLabel', e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <FieldLabel>About Nav Label</FieldLabel>
                    <input
                      type="text"
                      required
                      value={contentDraft.navAboutLabel}
                      onChange={(e) => setField('navAboutLabel', e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>
                <div>
                  <FieldLabel>WhatsApp Number (with 91)</FieldLabel>
                  <input
                    type="text"
                    required
                    value={whatsappDraft}
                    onChange={(e) => setWhatsappDraft(e.target.value)}
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div>
                  <FieldLabel>WhatsApp Enquiry Message</FieldLabel>
                  <textarea
                    rows={3}
                    value={contentDraft.whatsappEnquiryText}
                    onChange={(e) => setField('whatsappEnquiryText', e.target.value)}
                    className={inputCls}
                  />
                </div>
              </>
            )}

            {target.scope === 'studio' && (
              <>
                <div>
                  <FieldLabel>Studio Headline</FieldLabel>
                  <input
                    type="text"
                    required
                    value={contentDraft.studioTitle}
                    onChange={(e) => setField('studioTitle', e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <FieldLabel>Studio Subtitle</FieldLabel>
                  <input
                    type="text"
                    required
                    value={contentDraft.studioSubtitle}
                    onChange={(e) => setField('studioSubtitle', e.target.value)}
                    className={inputCls}
                  />
                </div>
              </>
            )}

            {target.scope === 'about' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <FieldLabel>Top Label</FieldLabel>
                    <input
                      type="text"
                      value={contentDraft.aboutEyebrow}
                      onChange={(e) => setField('aboutEyebrow', e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <FieldLabel>Main Heading</FieldLabel>
                    <input
                      type="text"
                      value={contentDraft.aboutTitle}
                      onChange={(e) => setField('aboutTitle', e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>

                <div>
                  <FieldLabel>Opening Quote</FieldLabel>
                  <textarea
                    rows={2}
                    value={contentDraft.aboutQuote}
                    onChange={(e) => setField('aboutQuote', e.target.value)}
                    className={inputCls}
                  />
                </div>

                <div>
                  <FieldLabel>Line Beside Artist Photo</FieldLabel>
                  <input
                    type="text"
                    value={contentDraft.aboutIntroLine}
                    onChange={(e) => setField('aboutIntroLine', e.target.value)}
                    className={inputCls}
                  />
                </div>

                <div>
                  <FieldLabel>Paragraph 1</FieldLabel>
                  <textarea
                    rows={3}
                    value={contentDraft.aboutParagraph1}
                    onChange={(e) => setField('aboutParagraph1', e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <FieldLabel>Paragraph 2</FieldLabel>
                  <textarea
                    rows={3}
                    value={contentDraft.aboutParagraph2}
                    onChange={(e) => setField('aboutParagraph2', e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <FieldLabel>Paragraph 3</FieldLabel>
                  <textarea
                    rows={3}
                    value={contentDraft.aboutParagraph3}
                    onChange={(e) => setField('aboutParagraph3', e.target.value)}
                    className={inputCls}
                  />
                </div>

                <div className="pt-2 border-t border-[#121417]/10 space-y-3">
                  <div>
                    <FieldLabel>Perception Heading</FieldLabel>
                    <input
                      type="text"
                      value={contentDraft.aboutPerceptionHeading}
                      onChange={(e) => setField('aboutPerceptionHeading', e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <FieldLabel>Perception Text</FieldLabel>
                    <textarea
                      rows={3}
                      value={contentDraft.aboutPerceptionBody}
                      onChange={(e) => setField('aboutPerceptionBody', e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-[#121417]/10 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <FieldLabel>Medium Heading</FieldLabel>
                      <input
                        type="text"
                        value={contentDraft.aboutMediumHeading}
                        onChange={(e) => setField('aboutMediumHeading', e.target.value)}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <FieldLabel>Script Title</FieldLabel>
                      <input
                        type="text"
                        value={contentDraft.aboutMediumScript}
                        onChange={(e) => setField('aboutMediumScript', e.target.value)}
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <div>
                    <FieldLabel>Medium Sub-label</FieldLabel>
                    <input
                      type="text"
                      value={contentDraft.aboutMediumSublabel}
                      onChange={(e) => setField('aboutMediumSublabel', e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <FieldLabel>Medium Description</FieldLabel>
                    <textarea
                      rows={2}
                      value={contentDraft.aboutMediumBody}
                      onChange={(e) => setField('aboutMediumBody', e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-[#121417]/10 space-y-3">
                  <div>
                    <FieldLabel>Practice Heading</FieldLabel>
                    <input
                      type="text"
                      value={contentDraft.aboutPracticeHeading}
                      onChange={(e) => setField('aboutPracticeHeading', e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <FieldLabel>Work</FieldLabel>
                      <input
                        type="text"
                        value={contentDraft.aboutPracticeWork}
                        onChange={(e) => setField('aboutPracticeWork', e.target.value)}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <FieldLabel>Scale</FieldLabel>
                      <input
                        type="text"
                        value={contentDraft.aboutPracticeScale}
                        onChange={(e) => setField('aboutPracticeScale', e.target.value)}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <FieldLabel>Dispatch</FieldLabel>
                      <input
                        type="text"
                        value={contentDraft.aboutPracticeDispatch}
                        onChange={(e) => setField('aboutPracticeDispatch', e.target.value)}
                        className={inputCls}
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#121417]/10 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <FieldLabel>Closing Quote</FieldLabel>
                    <input
                      type="text"
                      value={contentDraft.aboutClosingQuote}
                      onChange={(e) => setField('aboutClosingQuote', e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <FieldLabel>CTA Button Text</FieldLabel>
                    <input
                      type="text"
                      value={contentDraft.aboutCtaLabel}
                      onChange={(e) => setField('aboutCtaLabel', e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>
              </div>
            )}

            {target.scope === 'artwork' && productDraft && (
              <>
                <div>
                  <FieldLabel>Artwork Title</FieldLabel>
                  <input
                    type="text"
                    required
                    value={productDraft.title}
                    onChange={(e) =>
                      setProductDraft((p) => (p ? { ...p, title: e.target.value } : null))
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <FieldLabel>Subtitle</FieldLabel>
                  <input
                    type="text"
                    required
                    value={productDraft.subtitle}
                    onChange={(e) =>
                      setProductDraft((p) => (p ? { ...p, subtitle: e.target.value } : null))
                    }
                    className={inputCls}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <FieldLabel>Dimensions</FieldLabel>
                    <input
                      type="text"
                      required
                      value={productDraft.dimensions}
                      onChange={(e) =>
                        setProductDraft((p) => (p ? { ...p, dimensions: e.target.value } : null))
                      }
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <FieldLabel>Base 12×12 Price (INR)</FieldLabel>
                    <input
                      type="number"
                      min={500}
                      required
                      value={productDraft.currentPrice}
                      onChange={(e) =>
                        setProductDraft((p) =>
                          p ? { ...p, currentPrice: Number(e.target.value) } : null
                        )
                      }
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                </div>
                <div>
                  <FieldLabel>Medium</FieldLabel>
                  <input
                    type="text"
                    required
                    value={productDraft.medium}
                    onChange={(e) =>
                      setProductDraft((p) => (p ? { ...p, medium: e.target.value } : null))
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <FieldLabel>Description</FieldLabel>
                  <textarea
                    rows={3}
                    required
                    value={productDraft.description}
                    onChange={(e) =>
                      setProductDraft((p) => (p ? { ...p, description: e.target.value } : null))
                    }
                    className={inputCls}
                  />
                </div>
              </>
            )}

            {error && (
              <p role="alert" className="text-xs text-red-700 bg-red-50/80 border border-red-200 rounded-xl px-3.5 py-2.5">
                {error}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 px-5 sm:px-6 py-4 border-t border-[#121417]/10 bg-white/45 shrink-0">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="glass-btn-secondary rounded-full px-5 py-2.5 text-[11px] uppercase tracking-[0.16em] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-full px-6 py-2.5 bg-[#121417] hover:bg-black text-white text-[11px] uppercase tracking-[0.16em] inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  <span>Saving…</span>
                </>
              ) : savedOk ? (
                <>
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Saved</span>
                </>
              ) : (
                <span>Save Changes</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
