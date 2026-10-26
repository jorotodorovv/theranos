import React from 'react';
import { X, Scale, ExternalLink, ShieldCheck } from 'lucide-react';

interface ComparisonModalProps {
  isOpen: boolean;
  onClose: () => void;
  blobBaseUrl?: string;
}

export const ComparisonModal: React.FC<ComparisonModalProps> = ({
  isOpen,
  onClose,
  blobBaseUrl = (import.meta.env.VITE_BLOB_BASE_URL as string) || '/',
}) => {
  if (!isOpen) return null;

  const normalizedBase = blobBaseUrl.endsWith('/') ? blobBaseUrl : `${blobBaseUrl}/`;
  const edisonImg = normalizedBase.startsWith('http')
    ? `${normalizedBase}assets/exhibits/exhibit_5388_edison.png`
    : '/assets/exhibits/exhibit_5388_edison.png';
  const adviaImg = normalizedBase.startsWith('http')
    ? `${normalizedBase}assets/exhibits/exhibit_5389_siemens_advia.png`
    : '/assets/exhibits/exhibit_5389_siemens_advia.png';

  const edisonPdf = `${normalizedBase}${encodeURIComponent('Trial Exh. 5388')}.pdf`;
  const adviaPdf = `${normalizedBase}${encodeURIComponent('Trial Exh. 5389')}.pdf`;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto ios-font flex items-center justify-center p-4 sm:p-6 lg:p-10">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm transition-opacity"
      />

      {/* Modal Dialog */}
      <div className="relative w-full max-w-6xl glass-panel bg-white/95 border border-white/90 rounded-3xl shadow-2xl p-6 sm:p-8 z-10 max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-5 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-rose-500 to-amber-500 text-white flex items-center justify-center shadow-md">
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono uppercase tracking-wider font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">
                  Core Prosecution Evidence
                </span>
                <span className="text-xs text-slate-400 font-mono">U.S. v. HOLMES</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                Representation vs. Reality: The Analyzer Deception
              </h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Narrative Context Banner */}
        <div className="my-6 p-4.5 rounded-2xl bg-gradient-to-r from-teal-50/70 via-slate-50 to-rose-50/70 border border-slate-200/80 text-xs sm:text-sm text-slate-700 leading-relaxed">
          <span className="font-semibold text-slate-900">Trial Context: </span>
          During federal court proceedings, the prosecution presented Exhibit 5388 and Exhibit 5389 together to expose the central misrepresentation of Theranos. While marketing collateral and investor pitches showcased the desktop Edison analyzer, the vast majority of patient tests were secretly run on commercially modified Siemens analyzers in the basement Normandy lab.
        </div>

        {/* Two-Column Side-by-Side Comparison */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8">
          
          {/* Column 1: Public Representation (Trial Exh. 5388 - Edison) */}
          <div className="rounded-2xl border-2 border-teal-500/40 bg-teal-50/20 p-5 sm:p-6 flex flex-col justify-between shadow-xs">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-teal-200/60 mb-4">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-teal-500 shadow-xs"></span>
                  <span className="text-xs font-mono font-bold uppercase text-teal-800">
                    Public Representation
                  </span>
                </div>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-teal-100 text-teal-800 font-semibold">
                  Trial Exh. 5388
                </span>
              </div>

              {/* Photo Card */}
              <div className="rounded-2xl overflow-hidden border border-slate-200/80 bg-white shadow-inner mb-4 relative group">
                <img
                  src={edisonImg}
                  alt="Trial Exhibit 5388 - Photo of Edison Analyzer"
                  className="w-full h-64 object-contain bg-slate-900/5 p-2"
                />
                <div className="absolute top-3 left-3 bg-slate-900/80 text-white text-[10px] font-mono px-2 py-1 rounded">
                  Bates: US-REPORTS-0035936
                </div>
              </div>

              {/* Title & Description */}
              <h3 className="text-base font-bold text-slate-900 mb-2">
                The Proprietary "Edison 3.0" Analyzer
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed mb-4">
                A compact, touch-screen automated desktop device pitched as capable of performing hundreds of quantitative diagnostic tests from micro-tainer fingerstick blood samples without conventional venipuncture.
              </p>

              {/* Key Claims vs Facts */}
              <div className="space-y-2.5 text-xs">
                <div className="p-3 rounded-xl bg-white border border-teal-100 shadow-2xs">
                  <div className="font-semibold text-teal-900 mb-0.5">Public Pitch:</div>
                  <div className="text-slate-600">
                    Proprietary robotics and microfluidics replace room-sized clinical analyzers; deployed in Walgreens Wellness Centers.
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-white border border-teal-100 shadow-2xs">
                  <div className="font-semibold text-teal-900 mb-0.5">Courtroom Admission:</div>
                  <div className="text-slate-600">
                    At peak, only 12 out of over 200 reported assays could ever execute on the Edison. Clogs, thermal drift, and high CV variance plagued daily operation.
                  </div>
                </div>
              </div>
            </div>

            {/* Action Download / Open PDF */}
            <div className="mt-6 pt-4 border-t border-teal-200/50">
              <a
                href={edisonPdf}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-mono font-medium flex items-center justify-center gap-2 transition-colors shadow-xs"
              >
                <span>View Full Court Exhibit PDF (Exh. 5388)</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* Column 2: Private Reality (Trial Exh. 5389 - Siemens ADVIA) */}
          <div className="rounded-2xl border-2 border-rose-500/40 bg-rose-50/20 p-5 sm:p-6 flex flex-col justify-between shadow-xs">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-rose-200/60 mb-4">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shadow-xs"></span>
                  <span className="text-xs font-mono font-bold uppercase text-rose-800">
                    Private Reality
                  </span>
                </div>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-semibold">
                  Trial Exh. 5389
                </span>
              </div>

              {/* Photo Card */}
              <div className="rounded-2xl overflow-hidden border border-slate-200/80 bg-white shadow-inner mb-4 relative group">
                <img
                  src={adviaImg}
                  alt="Trial Exhibit 5389 - Photo of Siemens ADVIA 1800"
                  className="w-full h-64 object-contain bg-slate-900/5 p-2"
                />
                <div className="absolute top-3 left-3 bg-slate-900/80 text-white text-[10px] font-mono px-2 py-1 rounded">
                  Bates: US-REPORTS-0035935
                </div>
              </div>

              {/* Title & Description */}
              <h3 className="text-base font-bold text-slate-900 mb-2">
                The Secret Commercial Workhorse: Siemens ADVIA 1800
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed mb-4">
                Commercial industrial clinical chemistry analyzer manufactured by Siemens Healthineers. Secretly purchased by Theranos and housed behind keycard-locked doors in the "Normandy" lab.
              </p>

              {/* Key Claims vs Facts */}
              <div className="space-y-2.5 text-xs">
                <div className="p-3 rounded-xl bg-white border border-rose-100 shadow-2xs">
                  <div className="font-semibold text-rose-900 mb-0.5">The Secret Practice:</div>
                  <div className="text-slate-600">
                    Engineers physically modified sample racks and diluters to run tiny capillary fingerstick volumes through commercial Siemens machines.
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-white border border-rose-100 shadow-2xs">
                  <div className="font-semibold text-rose-900 mb-0.5">The Dilution Catastrophe:</div>
                  <div className="text-slate-600">
                    Diluting micro-samples with saline diluted target analyte concentrations far below standard detection limits, triggering repeated quality-control voids and inaccurate patient results.
                  </div>
                </div>
              </div>
            </div>

            {/* Action Download / Open PDF */}
            <div className="mt-6 pt-4 border-t border-rose-200/50">
              <a
                href={adviaPdf}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 px-4 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-mono font-medium flex items-center justify-center gap-2 transition-colors shadow-xs"
              >
                <span>View Full Court Exhibit PDF (Exh. 5389)</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

        </div>

        {/* Footer */}
        <div className="mt-8 p-4 rounded-2xl bg-slate-100 border border-slate-200/90 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-600 gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Corroborated by witness testimonies of Dr. Adam Rosendorff, Tyler Shultz, and Erika Cheung.</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-900 text-white font-medium hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Close Inspector
          </button>
        </div>
      </div>
    </div>
  );
};
