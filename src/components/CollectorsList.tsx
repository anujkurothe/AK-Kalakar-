import React, { useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { subscribeCollectorEmail } from '../services/firestoreService';

const REFERRAL_SOURCES = [
  'Instagram',
  'WhatsApp / Studio Referral',
  'Exhibition or Gallery',
  'Architect / Interior Designer',
  'Friend or Collector',
  'Search / Online',
];

export const CollectorsList: React.FC = () => {
  const [email, setEmail] = useState('');
  const [referralSource, setReferralSource] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [subscribedEmail, setSubscribedEmail] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMsg('Please enter your email address.');
      return;
    }

    setSubmitting(true);
    try {
      await subscribeCollectorEmail(
        cleanEmail,
        '',
        referralSource || 'collectors_list'
      );
      setSubscribedEmail(cleanEmail);
      setEmail('');
      setReferralSource('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to join the Collectors List right now. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="collectors-list"
      className="bg-white pt-4 pb-20 md:pb-24 px-6 scroll-mt-24"
    >
      <div className="max-w-[704px] mx-auto border-t border-[#EFEFEF] pt-14 md:pt-16">
        <div className="max-w-[448px] mx-auto text-center">
          <h2 className="font-display text-2xl sm:text-[32px] font-light tracking-[-0.025em] text-[#171717] leading-tight">
            The good ones go quickly.
          </h2>
          <p className="text-[13.5px] font-light text-[#737373] mt-2.5 leading-relaxed">
            Get first access to new work before it&apos;s released publicly.
          </p>

          {subscribedEmail ? (
            <div
              data-testid="collectors-confirmation"
              className="mt-8 rounded-2xl border border-[#EAEAEA] bg-[#FAFAFA] p-6 space-y-3 text-center"
            >
              <div className="inline-flex items-center justify-center gap-2 text-[11px] uppercase tracking-[0.18em] text-[#171717]">
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>You&apos;re on the Collectors List</span>
              </div>
              <p className="text-xs text-[#525252] leading-relaxed">
                <span className="font-mono text-[#171717]">{subscribedEmail}</span> will receive
                private viewing access before new mirror editions release publicly.
              </p>
              <button
                type="button"
                onClick={() => setSubscribedEmail('')}
                className="text-xs font-medium text-[#171717] underline underline-offset-4 hover:text-[#525252]"
              >
                Add another email
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-8 space-y-3" noValidate>
              <div>
                <label htmlFor="collector-email-input" className="sr-only">
                  Email Address
                </label>
                <input
                  id="collector-email-input"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@email.com"
                  maxLength={160}
                  className="w-full h-[50px] rounded-full bg-white border border-[#E5E5E5] px-5 text-[15px] font-light text-[#171717] placeholder:text-[#A3A3A3] focus:outline-none focus:border-[#171717] transition-colors"
                />
              </div>

              <div className="relative">
                <label htmlFor="collector-source-select" className="sr-only">
                  How did you hear about us?
                </label>
                <select
                  id="collector-source-select"
                  value={referralSource}
                  onChange={(e) => setReferralSource(e.target.value)}
                  className={`w-full h-[47px] appearance-none rounded-full bg-white border border-[#E5E5E5] pl-5 pr-11 text-[15px] font-light focus:outline-none focus:border-[#171717] transition-colors cursor-pointer ${
                    referralSource ? 'text-[#171717]' : 'text-[#525252]'
                  }`}
                >
                  <option value="">How did you hear about us?</option>
                  {REFERRAL_SOURCES.map((source) => (
                    <option key={source} value={source}>
                      {source}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none w-4 h-4 text-[#525252] absolute right-4 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
              </div>

              {errorMsg && (
                <p
                  role="alert"
                  className="text-xs text-[#171717] rounded-full border border-[#171717]/20 bg-[#FAFAFA] px-4 py-2"
                >
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-[42px] rounded-full bg-[#171717] hover:bg-black text-white text-[11px] font-light tracking-[0.2em] uppercase disabled:opacity-50 transition-colors whitespace-nowrap flex items-center justify-center"
              >
                {submitting ? 'JOINING...' : 'JOIN THE COLLECTORS LIST'}
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
};
