import React, { useState } from 'react';
import { Award, Printer, Search, ShieldCheck } from 'lucide-react';
import { fetchCertificateBySerial } from '../services/firestoreService';
import type { Certificate } from '../types';

export const CertificateVerifier: React.FC = () => {
  const [serialInput, setSerialInput] = useState('');
  const [certificate, setCertificate] = useState<Certificate | null>(null);
  const [loading, setLoading] = useState(false);
  const [notFound, setNotFound] = useState(false);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = serialInput.trim().toUpperCase();
    if (!cleaned) return;
    setLoading(true);
    setNotFound(false);
    try {
      const result = await fetchCertificateBySerial(cleaned);
      if (result) {
        setCertificate(result);
      } else {
        setCertificate(null);
        setNotFound(true);
      }
    } catch {
      setCertificate(null);
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section id="certificates-registry" className="py-16 md:py-20 min-h-[75vh]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-10">
        <div className="space-y-3 max-w-2xl no-print">
          <p className="text-[11px] uppercase tracking-[0.22em] text-[#5C646D]">
            Provenance & Authentication
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-light tracking-[-0.02em] text-[#121417]">
            Digital Certificate Registry
          </h1>
          <p className="text-sm text-[#434950] leading-relaxed">
            Every confirmed custom mirror artwork from AK KALAKAR receives an immutable
            serial number and verification hash. Enter a serial number below to inspect or print
            provenance.
          </p>
        </div>

        <form onSubmit={handleVerify} className="flex flex-col sm:flex-row gap-3 max-w-xl no-print">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-[#5C646D] absolute left-4 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              aria-label="Certificate Serial Number"
              value={serialInput}
              onChange={(e) => setSerialInput(e.target.value)}
              placeholder="Enter serial number"
              className="glass-input w-full rounded-full pl-11 pr-5 py-3 text-sm font-mono uppercase placeholder:text-[#6B737C]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="glass-btn-primary rounded-full px-7 py-3 text-xs font-medium disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            {loading ? 'Verifying...' : 'Verify Serial'}
          </button>
        </form>

        {notFound && (
          <div className="glass-panel rounded-2xl p-8 text-sm text-[#434950] no-print">
            No issued certificate matched serial{' '}
            <span className="font-mono text-[#18181B]">{serialInput.toUpperCase()}</span>.
          </div>
        )}

        {certificate && (
          <div className="space-y-6">
            <div className="print-certificate glass-panel rounded-[26px] p-8 sm:p-12 space-y-10">
              <div className="flex flex-wrap items-start justify-between gap-6 border-b border-black/10 pb-8">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs font-mono tracking-widest text-[#71717A]">
                    <Award className="w-4 h-4" aria-hidden="true" />
                    <span>DIGITAL CERTIFICATE OF AUTHENTICITY</span>
                  </div>
                  <h2 className="font-display text-3xl font-semibold tracking-[0.14em] text-[#18181B]">
                    AK KALAKAR®
                  </h2>
                </div>

                <div className="text-left sm:text-right space-y-1">
                  <div className="inline-flex items-center gap-2 text-xs font-mono text-[#18181B]">
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {certificate.status === 'valid' ? 'VERIFIED EDITION' : 'REVOKED'}
                    </span>
                  </div>
                  <p className="font-mono text-lg text-[#18181B] tabular-nums">
                    {certificate.serialNumber}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
                <div className="space-y-1">
                  <p className="text-xs font-mono text-[#71717A]">ARTWORK TITLE</p>
                  <p className="font-display text-2xl font-medium text-[#18181B]">
                    {certificate.productTitle}
                  </p>
                </div>

                <div className="space-y-1">
                  <p className="text-xs font-mono text-[#71717A]">EDITION NUMBER</p>
                  <p className="font-mono text-xl text-[#18181B] tabular-nums">
                    {String(certificate.editionNumber).padStart(2, '0')} / {certificate.maxEditions}
                  </p>
                </div>

                <div className="space-y-1">
                  <p className="text-xs font-mono text-[#71717A]">REGISTERED COLLECTOR</p>
                  <p className="text-lg text-[#18181B]">{certificate.collectorName}</p>
                </div>

                <div className="space-y-1">
                  <p className="text-xs font-mono text-[#71717A]">DIMENSIONS</p>
                  <p className="font-mono text-sm text-[#3F3F46]">{certificate.dimensions}</p>
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <p className="text-xs font-mono text-[#71717A]">MEDIUM & EXECUTION</p>
                  <p className="text-sm text-[#3F3F46]">{certificate.medium}</p>
                </div>
              </div>

              <div className="border-t border-[#E5E4E0] pt-6 flex flex-wrap items-center justify-between gap-4 text-xs font-mono text-[#71717A]">
                <div>
                  <span>VERIFICATION HASH: </span>
                  <span className="text-[#18181B]">{certificate.verificationHash}</span>
                </div>
                <div>
                  <span>ISSUED: </span>
                  <span className="text-[#18181B]">
                    {new Date(certificate.issuedAt).toLocaleDateString('en-IN', {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                    })}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex justify-end no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="glass-btn-secondary rounded-full inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium transition-colors"
              >
                <Printer className="w-4 h-4" aria-hidden="true" />
                <span>Print / Save Certificate PDF</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
