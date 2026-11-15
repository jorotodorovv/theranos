import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  X,
  BookOpen,
  Award,
  Scale,
  FileText,
  Quote,
  Building2,
  GraduationCap,
  Calendar,
  AlertCircle,
  ExternalLink,
  ShieldCheck,
  User,
  Gavel,
  History,
  Info,
} from 'lucide-react';
import { getActorWikiData, hydrateActorWikiFromDb, type ActorWikiEntry } from '../utils/actorWikiData';
import type { TimelineApiResponse } from '../utils/timelineApi';
import { resolveBlobUrl } from '../utils/blob';

interface ActorWikiPageProps {
  actorName: string;
  onClose: () => void;
  className?: string;
}

export const ActorWikiPage: React.FC<ActorWikiPageProps> = ({
  actorName,
  onClose,
  className = '',
}) => {
  const [activeSection, setActiveSection] = useState<string>('overview');
  const [imgError, setImgError] = useState<boolean>(false);
  const [dbEntry, setDbEntry] = useState<ActorWikiEntry | null>(null);

  // Fetch authoritative actor dossier from DB endpoint /api/timeline?actorWiki=...
  useEffect(() => {
    let cancelled = false;
    async function loadFromDb() {
      try {
        const res = await fetch(`/api/timeline?actorWiki=${encodeURIComponent(actorName)}`);
        if (!res.ok) return;
        const data = (await res.json()) as TimelineApiResponse;
        if (!cancelled && data?.actorDossier) {
          setDbEntry(data.actorDossier);
          hydrateActorWikiFromDb([data.actorDossier]);
        }
      } catch {
        // Gracefully fall back to local/hydrated memory catalog
      }
    }
    loadFromDb();
    return () => {
      cancelled = true;
    };
  }, [actorName]);

  const entry: ActorWikiEntry = useMemo(
    () => dbEntry || getActorWikiData(actorName),
    [actorName, dbEntry]
  );

  // Prevent background scroll and pause Lenis while actor wiki is open
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const lenis = (window as unknown as { __lenis?: { stop: () => void; start: () => void } }).__lenis;
    lenis?.stop();
    const originalBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = originalBodyOverflow;
      lenis?.start();
    };
  }, []);

  // Close with Escape key (stop propagation so drawer stays intact)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Reset image error state when actor changes
  useEffect(() => {
    setImgError(false);
  }, [entry.slug, entry.photo]);

  const resolvedPhoto = useMemo(() => {
    if (!entry.photo) return undefined;
    return resolveBlobUrl(entry.photo);
  }, [entry.photo]);

  const hasPhoto = Boolean(resolvedPhoto) && !imgError;

  const scrollToSection = (sectionId: string) => {
    setActiveSection(sectionId);
    const element = document.getElementById(sectionId);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const categoryColor: Record<string, string> = {
    Executive: 'bg-rose-100 text-rose-800 dark:bg-rose-400/10 dark:text-rose-300 border-rose-200 dark:border-rose-400/25',
    'Board Member': 'bg-indigo-100 text-indigo-800 dark:bg-indigo-400/10 dark:text-indigo-300 border-indigo-200 dark:border-indigo-400/25',
    Whistleblower: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-300 border-emerald-200 dark:border-emerald-400/25',
    'Key Witness': 'bg-amber-100 text-amber-800 dark:bg-amber-400/10 dark:text-amber-300 border-amber-200 dark:border-amber-400/25',
    'Legal & Regulatory': 'bg-purple-100 text-purple-800 dark:bg-purple-400/10 dark:text-purple-300 border-purple-200 dark:border-purple-400/25',
    Journalist: 'bg-sky-100 text-sky-800 dark:bg-sky-400/10 dark:text-sky-300 border-sky-200 dark:border-sky-400/25',
    Partner: 'bg-teal-100 text-teal-800 dark:bg-teal-400/10 dark:text-teal-300 border-teal-200 dark:border-teal-400/25',
    'Scientist & Staff': 'bg-slate-100 text-slate-800 dark:bg-white/[0.06] dark:text-zinc-200 border-slate-200 dark:border-white/[0.1]',
  };

  const badgeClass =
    categoryColor[entry.category] ||
    'bg-slate-100 text-slate-800 dark:bg-white/[0.06] dark:text-zinc-200 border-slate-200 dark:border-white/[0.1]';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Historical Dossier & Wiki: ${entry.name}`}
      data-testid="actor-wiki-page"
      data-lenis-prevent
      tabIndex={-1}
      className={`fixed inset-0 z-[60] bg-white dark:bg-[#09090c] overflow-y-auto overscroll-contain touch-pan-y antialiased select-text ${className}`}
    >
      {/* Top Sticky Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-[#09090c]/88 backdrop-blur-md border-b border-slate-200/90 dark:border-white/[0.08] px-4 sm:px-6 py-3 transition-colors">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              data-testid="actor-wiki-back-button"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.11] text-slate-700 dark:text-zinc-200 hover:text-slate-900 dark:hover:text-white border border-transparent dark:border-white/[0.09] text-xs font-medium transition-colors cursor-pointer shrink-0"
              title="Return to Exhibit Details"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Exhibit Details</span>
            </button>

            <span className="hidden md:inline-block text-slate-300 dark:text-zinc-700">|</span>

            <div className="hidden sm:flex items-center gap-2 text-xs mono text-slate-500 dark:text-zinc-400 truncate">
              <span>THERANOS ARCHIVE WIKI</span>
              <span>/</span>
              <span className="font-semibold text-slate-800 dark:text-zinc-200 truncate">
                {entry.name}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`text-[10px] mono font-semibold uppercase px-2.5 py-0.5 rounded-full border ${badgeClass}`}
            >
              {entry.category}
            </span>
            <button
              type="button"
              onClick={onClose}
              data-testid="actor-wiki-close-button"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
              aria-label="Close Actor Wiki"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
        {/* Hero Title Section */}
        <div className="border-b border-slate-200 dark:border-white/[0.08] pb-6 mb-8">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className="text-xs mono uppercase tracking-wider text-slate-400 dark:text-zinc-500 font-semibold">
              HISTORICAL ACTOR DOSSIER
            </span>
            {entry.courtCase && (
              <span className="text-[11px] mono text-slate-500 dark:text-zinc-400 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.05] border border-slate-200 dark:border-white/[0.09]">
                U.S. DISTRICT COURT (N.D. CAL.)
              </span>
            )}
          </div>
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-serif font-bold text-slate-900 dark:text-zinc-100 tracking-tight leading-tight">
            {entry.name}
          </h1>
          <p className="text-base sm:text-lg text-slate-600 dark:text-zinc-400 font-sans mt-1">
            {entry.role} &bull; {entry.organization}
          </p>
        </div>

        {/* Quick Section Navigation (Desktop & Tablet) */}
        <nav
          aria-label="Wiki sections"
          className="mb-8 flex items-center gap-1.5 overflow-x-auto pb-2 scrollbar-none text-xs mono"
        >
          {[
            { id: 'overview', label: 'Overview' },
            { id: 'biography', label: 'Biography' },
            { id: 'achievements', label: 'Key Achievements' },
            { id: 'history', label: 'Role at Theranos' },
            { id: 'downfall', label: 'Downfall & Collapse' },
            { id: 'trial', label: 'Trial & Verdict' },
            ...(entry.famousQuotes && entry.famousQuotes.length > 0 ? [{ id: 'quotes', label: 'Quotes' }] : []),
            ...(entry.keyExhibits && entry.keyExhibits.length > 0 ? [{ id: 'exhibits', label: 'Exhibits' }] : []),
          ].map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => scrollToSection(sec.id)}
              className={`px-3 py-1.5 rounded-full border whitespace-nowrap transition-colors cursor-pointer ${
                activeSection === sec.id
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-white/[0.14] dark:text-white dark:border-white/[0.22] font-semibold'
                  : 'bg-white dark:bg-white/[0.04] text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/[0.18] dark:hover:text-zinc-200'
              }`}
            >
              {sec.label}
            </button>
          ))}
        </nav>

        {/* Two-Column Grid: Left Article Body / Right Wikipedia Infobox */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* LEFT ARTICLE BODY (8 Columns) */}
          <article className="lg:col-span-8 space-y-10 order-2 lg:order-1 text-slate-800 dark:text-zinc-200">
            {/* 1. Overview / Lead Section */}
            <section id="overview" className="space-y-4 scroll-mt-20">
              <p className="text-base sm:text-lg leading-relaxed text-slate-700 dark:text-zinc-300 font-serif border-l-4 border-slate-300 dark:border-zinc-700 pl-4 py-0.5">
                {entry.summary}
              </p>
            </section>

            {/* 2. Biography & Early Life */}
            <section id="biography" className="space-y-3 pt-4 border-t border-slate-100 dark:border-white/[0.07] scroll-mt-20">
              <h2 className="text-xl sm:text-2xl font-serif font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <span>Biography &amp; Background</span>
              </h2>
              <div className="text-sm sm:text-base leading-relaxed space-y-3 text-slate-700 dark:text-zinc-300">
                <p>{entry.biography}</p>
              </div>
            </section>

            {/* 3. Key Achievements & Honors */}
            {entry.keyAchievements && entry.keyAchievements.length > 0 && (
              <section id="achievements" className="space-y-3 pt-4 border-t border-slate-100 dark:border-white/[0.07] scroll-mt-20">
                <h2 className="text-xl sm:text-2xl font-serif font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                  <Award className="w-5 h-5 text-amber-500 dark:text-amber-400" />
                  <span>Key Achievements &amp; Highlights</span>
                </h2>
                <ul className="space-y-2.5">
                  {entry.keyAchievements.map((item, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08] text-sm sm:text-[15px] leading-snug"
                    >
                      <span className="w-2 h-2 rounded-full bg-indigo-500 dark:bg-indigo-400 shrink-0 mt-1.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* 4. Role & History at Theranos */}
            <section id="history" className="space-y-3 pt-4 border-t border-slate-100 dark:border-white/[0.07] scroll-mt-20">
              <h2 className="text-xl sm:text-2xl font-serif font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                <Building2 className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                <span>Role at Theranos &amp; Internal History</span>
              </h2>
              <div className="text-sm sm:text-base leading-relaxed space-y-3 text-slate-700 dark:text-zinc-300">
                <p>{entry.theranosHistory}</p>
              </div>
            </section>

            {entry.downfallAndScandal && (
              <section id="downfall" className="space-y-3 pt-4 border-t border-slate-100 dark:border-white/[0.07] scroll-mt-20">
                <h2 className="text-xl sm:text-2xl font-serif font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                  <AlertCircle className="w-5 h-5 text-rose-500 dark:text-rose-400" />
                  <span>The Downfall &amp; Regulatory Investigations</span>
                </h2>
                <div className="text-sm sm:text-base leading-relaxed space-y-3 text-slate-700 dark:text-zinc-300">
                  <p>{entry.downfallAndScandal}</p>
                </div>
              </section>
            )}

            {/* 6. Trial Proceedings & Legal Convictions */}
            {(entry.courtCase || entry.trialStatus || entry.criminalVerdict || entry.sentence || entry.trialAndLegal) && (
              <section id="trial" className="space-y-3 pt-4 border-t border-slate-100 dark:border-white/[0.07] scroll-mt-20">
                <h2 className="text-xl sm:text-2xl font-serif font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                  <Scale className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                  <span>Federal Criminal Trial, Verdict &amp; Legal Outcome</span>
                </h2>
                {(entry.courtCase || entry.trialStatus || entry.criminalVerdict || entry.sentence || entry.currentStatus) && (
                  <div className="p-4 rounded-xl bg-purple-50/60 dark:bg-purple-400/[0.07] border border-purple-200/80 dark:border-purple-400/20 space-y-2 text-xs sm:text-sm">
                    {entry.courtCase && (
                      <div className="font-semibold text-purple-900 dark:text-purple-300 mono text-xs">
                        {entry.courtCase}
                      </div>
                    )}
                    {entry.trialStatus && (
                      <div className="text-slate-800 dark:text-zinc-200">
                        <strong className="text-purple-900 dark:text-purple-300">Status:</strong> {entry.trialStatus}
                      </div>
                    )}
                    {entry.criminalVerdict && (
                      <div className="text-slate-800 dark:text-zinc-200">
                        <strong className="text-purple-900 dark:text-purple-300">Verdict:</strong> {entry.criminalVerdict}
                      </div>
                    )}
                    {entry.sentence && (
                      <div className="text-slate-800 dark:text-zinc-200">
                        <strong className="text-purple-900 dark:text-purple-300">Sentence:</strong> {entry.sentence}
                      </div>
                    )}
                    {entry.currentStatus && (
                      <div className="text-slate-800 dark:text-zinc-200 pt-1 border-t border-purple-200/60 dark:border-purple-400/15">
                        <strong className="text-purple-900 dark:text-purple-300">Incarceration / Location:</strong> {entry.currentStatus}
                      </div>
                    )}
                  </div>
                )}
                {entry.trialAndLegal && (
                  <div className="text-sm sm:text-base leading-relaxed space-y-3 text-slate-700 dark:text-zinc-300">
                    <p>{entry.trialAndLegal}</p>
                  </div>
                )}
              </section>
            )}

            {/* 7. Famous Quotes & Courtroom Statements */}
            {entry.famousQuotes && entry.famousQuotes.length > 0 && (
              <section id="quotes" className="space-y-4 pt-4 border-t border-slate-100 dark:border-white/[0.07] scroll-mt-20">
                <h2 className="text-xl sm:text-2xl font-serif font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                  <Quote className="w-5 h-5 text-indigo-500 dark:text-indigo-400" />
                  <span>Notable Quotes &amp; Courtroom Transcripts</span>
                </h2>
                <div className="space-y-3">
                  {entry.famousQuotes.map((q, idx) => (
                    <blockquote
                      key={idx}
                      className="p-4 rounded-xl bg-white dark:bg-[#13151b]/90 border border-slate-200/90 dark:border-white/[0.08] shadow-xs border-l-4 border-l-indigo-500 dark:border-l-indigo-400 space-y-2"
                    >
                      <p className="text-sm sm:text-[15px] italic text-slate-800 dark:text-zinc-200 font-serif leading-relaxed">
                        &ldquo;{q.quote}&rdquo;
                      </p>
                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400 font-sans">
                        <span>{q.context}</span>
                        {q.date && <span className="mono text-[11px]">{q.date}</span>}
                      </div>
                    </blockquote>
                  ))}
                </div>
              </section>
            )}

            {/* 8. Key Trial Exhibits in Archive */}
            {entry.keyExhibits && entry.keyExhibits.length > 0 && (
              <section id="exhibits" className="space-y-3 pt-4 border-t border-slate-100 dark:border-white/[0.07] scroll-mt-20">
                <h2 className="text-xl sm:text-2xl font-serif font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                  <FileText className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  <span>Key Admitted Exhibits in Archive</span>
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {entry.keyExhibits.map((exh, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-2 p-3 rounded-lg bg-slate-50 dark:bg-[#13151b]/90 border border-slate-200 dark:border-white/[0.08] text-xs mono text-slate-700 dark:text-zinc-300"
                    >
                      <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span className="truncate">{exh}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </article>

          {/* RIGHT COLUMN: WIKIPEDIA-STYLE INFOBOX CARD (4 Columns) */}
          <aside className="lg:col-span-4 order-1 lg:order-2">
            <div className="sticky top-20 rounded-2xl bg-slate-50 dark:bg-[#13151b]/95 border border-slate-200 dark:border-white/[0.08] p-4 sm:p-5 shadow-sm space-y-4">
              {/* Infobox Header */}
              <div className="text-center pb-3 border-b border-slate-200 dark:border-white/[0.08]">
                <h3 className="font-serif font-bold text-lg sm:text-xl text-slate-900 dark:text-zinc-100">
                  {entry.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  {entry.role}
                </p>
              </div>

              {/* Portrait Photo with Fallback to Initials */}
              <div className="relative aspect-square rounded-xl overflow-hidden bg-white dark:bg-[#09090c] border border-slate-200 dark:border-white/[0.09] flex items-center justify-center shadow-inner">
                {hasPhoto ? (
                  <img
                    src={resolvedPhoto}
                    alt={entry.name}
                    onError={() => setImgError(true)}
                    className="w-full h-full object-cover object-center"
                    loading="eager"
                  />
                ) : (
                  <div
                    className={`w-full h-full flex flex-col items-center justify-center bg-gradient-to-br ${
                      entry.gradient || 'from-zinc-700 to-zinc-900'
                    }`}
                  >
                    <span className="font-serif font-bold text-4xl text-white tracking-wider">
                      {entry.initials}
                    </span>
                    <span className="text-[11px] mono text-white/70 uppercase tracking-widest mt-1">
                      {entry.category}
                    </span>
                  </div>
                )}
              </div>

              {/* Quick Facts Dossier Table */}
              <div className="text-xs divide-y divide-slate-200/80 dark:divide-white/[0.07]">
                <div className="py-2 flex justify-between gap-2">
                  <span className="font-semibold text-slate-500 dark:text-zinc-400 shrink-0">
                    Category:
                  </span>
                  <span className="font-medium text-slate-900 dark:text-zinc-100 text-right">
                    {entry.category}
                  </span>
                </div>

                <div className="py-2 flex justify-between gap-2">
                  <span className="font-semibold text-slate-500 dark:text-zinc-400 shrink-0">
                    Organization:
                  </span>
                  <span className="font-medium text-slate-900 dark:text-zinc-100 text-right">
                    {entry.organization}
                  </span>
                </div>

                {entry.born && (
                  <div className="py-2 flex justify-between gap-2">
                    <span className="font-semibold text-slate-500 dark:text-zinc-400 shrink-0">
                      Born:
                    </span>
                    <span className="font-medium text-slate-900 dark:text-zinc-100 text-right">
                      {entry.born}
                    </span>
                  </div>
                )}

                {entry.died && (
                  <div className="py-2 flex justify-between gap-2">
                    <span className="font-semibold text-slate-500 dark:text-zinc-400 shrink-0">
                      Died:
                    </span>
                    <span className="font-medium text-slate-900 dark:text-zinc-100 text-right">
                      {entry.died}
                    </span>
                  </div>
                )}

                {entry.education && (
                  <div className="py-2 flex justify-between gap-2">
                    <span className="font-semibold text-slate-500 dark:text-zinc-400 shrink-0">
                      Education:
                    </span>
                    <span className="font-medium text-slate-900 dark:text-zinc-100 text-right">
                      {entry.education}
                    </span>
                  </div>
                )}

                {entry.tenure && (
                  <div className="py-2 flex justify-between gap-2">
                    <span className="font-semibold text-slate-500 dark:text-zinc-400 shrink-0">
                      Theranos Tenure:
                    </span>
                    <span className="font-medium text-slate-900 dark:text-zinc-100 text-right mono">
                      {entry.tenure}
                    </span>
                  </div>
                )}

                {entry.trialStatus && (
                  <div className="py-2 flex justify-between gap-2">
                    <span className="font-semibold text-slate-500 dark:text-zinc-400 shrink-0">
                      Trial Status:
                    </span>
                    <span className="font-semibold text-purple-700 dark:text-purple-400 text-right">
                      {entry.trialStatus}
                    </span>
                  </div>
                )}

                {entry.sentence && (
                  <div className="py-2 flex justify-between gap-2">
                    <span className="font-semibold text-slate-500 dark:text-zinc-400 shrink-0">
                      Sentence:
                    </span>
                    <span className="font-medium text-slate-900 dark:text-zinc-100 text-right">
                      {entry.sentence}
                    </span>
                  </div>
                )}

                {entry.currentStatus && (
                  <div className="py-2 flex justify-between gap-2">
                    <span className="font-semibold text-slate-500 dark:text-zinc-400 shrink-0">
                      Current Status:
                    </span>
                    <span className="font-medium text-slate-900 dark:text-zinc-100 text-right">
                      {entry.currentStatus}
                    </span>
                  </div>
                )}
              </div>

              {/* Bottom Return Button */}
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-white/[0.11] dark:hover:bg-white/[0.18] dark:border dark:border-white/[0.16] dark:text-zinc-100 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Return to Exhibit Details</span>
              </button>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
};
