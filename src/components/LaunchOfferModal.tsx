import React, { useState } from 'react';
import { Check, KeyRound, X } from 'lucide-react';
import type { SiteSettings } from '../types';
import { formatINR } from '../utils/pricing';

interface LaunchOfferModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: SiteSettings;
  offerUnlocked: boolean;
  onUnlockSuccess: () => void;
}

export const LaunchOfferModal: React.FC<LaunchOfferModalProps> = ({
  isOpen,
  onClose,
  settings,
  offerUnlocked,
  onUnlockSuccess,
}) => {
  const [codeInput, setCodeInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const entered = codeInput.trim().toUpperCase();
    const expected = settings.launchOfferCode.trim().toUpperCase();
    if (!entered) {
      setErrorMsg('Please enter the launch access code.');
      return;
    }
    if (entered !== expected) {
      setErrorMsg(`Invalid code. Studio launch access uses code ${expected}.`);
      return;
    }
    onUnlockSuccess();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="launch-offer-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181B]/45 backdrop-blur-sm p-6"
    >
      <div className="max-w-md w-full glass-panel rounded-[26px] p-8 space-y-6 relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close launch offer dialog"
          className="absolute top-5 right-5 p-2 text-[#8A8A8A] hover:text-[#111111] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="space-y-2">
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#8A8A8A]">
            {settings.launchOfferTitle}
          </p>
          <h2 id="launch-offer-title" className="text-2xl sm:text-3xl font-normal tracking-tight text-[#111111]">
            Unlock {formatINR(settings.launchOfferPrice)} Launch Price
          </h2>
          <p className="text-sm text-[#737373] leading-relaxed">
            Collectors with a Founders Launch Code receive a single-piece allocation at{' '}
            <span className="font-mono text-[#111111] tabular-nums font-medium">
              {formatINR(settings.launchOfferPrice)}
            </span>{' '}
            on eligible Signature mirror artworks from the collection.
          </p>
        </div>

        <div className="rounded-xl border border-[#EAEAEA] bg-[#FAFAFA] p-4 flex items-center justify-between text-xs font-mono">
          <span className="text-[#8A8A8A]">STUDIO ACCESS CODE</span>
          <button
            type="button"
            onClick={() => setCodeInput(settings.launchOfferCode)}
            className="text-[#111111] underline underline-offset-4 hover:text-[#525252]"
          >
            {settings.launchOfferCode} (Tap to fill)
          </button>
        </div>

        {offerUnlocked ? (
          <div className="rounded-xl border border-[#EAEAEA] bg-[#FAFAFA] p-4 flex items-center gap-3 text-sm text-[#111111]">
            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              Launch price {formatINR(settings.launchOfferPrice)} unlocked for your session.
            </span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="launch-code-input" className="block text-[11px] uppercase tracking-[0.14em] text-[#8A8A8A]">
                Access Code
              </label>
              <div className="relative">
                <KeyRound
                  className="w-4 h-4 text-[#8A8A8A] absolute left-3.5 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  id="launch-code-input"
                  type="text"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder={settings.launchOfferCode}
                  className="w-full rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] pl-10 pr-4 py-3 text-sm font-mono uppercase text-[#111111] placeholder:text-[#A3A3A3] focus:outline-none focus:border-[#111111]"
                />
              </div>
            </div>

            {errorMsg && (
              <p
                role="alert"
                className="text-xs text-[#111111] rounded-xl border border-[#181818]/20 bg-[#FAFAFA] px-3 py-2"
              >
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              className="w-full rounded-full py-3.5 bg-[#181818] text-white text-xs font-medium hover:bg-black transition-colors"
            >
              Unlock {formatINR(settings.launchOfferPrice)} Price
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
