export interface EraInfo {
  year: number;
  name: string;
  milestone: string;
  color: string;
  dotColor: string;
  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
  summary: string;
  recordCount?: number;
}

export const ERA_MILESTONES: Record<number, string> = {
  2000: 'Early Historical & Pre-Trial Records',
  2001: 'Early Historical & Pre-Trial Records',
  2002: 'Early Historical & Pre-Trial Records',
  2003: 'Company Founding & Stanford Roots',
  2004: 'Early Seed Funding & IP',
  2005: 'Early IP & Prototyping',
  2006: 'Early Patents & Prototyping',
  2007: 'Initial Investor Demonstrations',
  2008: 'Pharma Validations (GSK/Pfizer)',
  2009: 'Pharma Validations (Pfizer/Schering-Plough)',
  2010: 'Edison Early Development',
  2011: 'Safeway Partnership Deck',
  2012: 'Retail Expansion & Device Delays',
  2013: 'Walgreens Store Rollout',
  2014: 'Tyler Shultz Revolt / Normandy Crisis',
  2015: 'FDA Audits / WSJ Front Page',
  2016: 'CMS Sanctions & Voided Tests',
};

export const ERA_DETAILS: Record<number, EraInfo> = {
  2006: {
    year: 2006,
    name: '2006 Era',
    milestone: 'Early Patents & Prototyping',
    color: '#0d9488',
    dotColor: 'bg-teal-600 shadow-[0_0_10px_rgba(13,148,136,0.9)] ring-teal-300',
    badgeBg: 'bg-teal-50/90',
    badgeBorder: 'border-teal-200',
    badgeText: 'text-teal-800',
    summary: 'Early Theranos patent filings, microfluidic cartridge concepts, and seed stage development.',
  },
  2007: {
    year: 2007,
    name: '2007 Era',
    milestone: 'Initial Investor Demonstrations',
    color: '#14b8a6',
    dotColor: 'bg-teal-500 shadow-[0_0_10px_rgba(20,184,166,0.9)] ring-teal-300',
    badgeBg: 'bg-teal-50/90',
    badgeBorder: 'border-teal-200',
    badgeText: 'text-teal-800',
    summary: 'Early venture presentations to investors, prototype testing, and initial pharma discussions.',
  },
  2008: {
    year: 2008,
    name: '2008 Era',
    milestone: 'Pharma Validations (GSK/Pfizer)',
    color: '#10b981',
    dotColor: 'bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.9)] ring-emerald-300',
    badgeBg: 'bg-emerald-50/90',
    badgeBorder: 'border-emerald-200',
    badgeText: 'text-emerald-800',
    summary: 'Initial device prototypes and purported validations with pharmaceutical companies.',
  },
  2009: {
    year: 2009,
    name: '2009 Era',
    milestone: 'Pharma Validations (Pfizer/Schering-Plough)',
    color: '#10b981',
    dotColor: 'bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.9)] ring-emerald-300',
    badgeBg: 'bg-emerald-50/90',
    badgeBorder: 'border-emerald-200',
    badgeText: 'text-emerald-800',
    summary: 'Continuation of pharmaceutical validation claims and fundraising pitches.',
  },
  2010: {
    year: 2010,
    name: '2010 Era',
    milestone: 'Edison Early Development',
    color: '#06b6d4',
    dotColor: 'bg-cyan-500 shadow-[0_0_10px_rgba(6,182,212,0.9)] ring-cyan-300',
    badgeBg: 'bg-cyan-50/90',
    badgeBorder: 'border-cyan-200',
    badgeText: 'text-cyan-800',
    summary: 'Miniaturization efforts, Edison 1.0 & 3.0 engineering and cartridge development.',
  },
  2011: {
    year: 2011,
    name: '2011 Era',
    milestone: 'Safeway Partnership Deck',
    color: '#3b82f6',
    dotColor: 'bg-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.9)] ring-blue-300',
    badgeBg: 'bg-blue-50/90',
    badgeBorder: 'border-blue-200',
    badgeText: 'text-blue-800',
    summary: 'Commercial partnership commitments with Safeway CEO Steve Burd.',
  },
  2012: {
    year: 2012,
    name: '2012 Era',
    milestone: 'Retail Expansion & Device Delays',
    color: '#6366f1',
    dotColor: 'bg-indigo-500 shadow-[0_0_10px_rgba(99,102,241,0.9)] ring-indigo-300',
    badgeBg: 'bg-indigo-50/90',
    badgeBorder: 'border-indigo-200',
    badgeText: 'text-indigo-800',
    summary: 'Repeated launch postponements and growing friction with Safeway leadership.',
  },
  2013: {
    year: 2013,
    name: '2013 Era',
    milestone: 'Walgreens Store Rollout',
    color: '#f59e0b',
    dotColor: 'bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.9)] ring-amber-300',
    badgeBg: 'bg-amber-50/90',
    badgeBorder: 'border-amber-200',
    badgeText: 'text-amber-800',
    summary: 'Commercial rollout to Walgreens Wellness Centers in Arizona and public launch.',
  },
  2014: {
    year: 2014,
    name: '2014 Era',
    milestone: 'Tyler Shultz Revolt / Normandy Crisis',
    color: '#f97316',
    dotColor: 'bg-orange-500 shadow-[0_0_10px_rgba(249,115,22,0.9)] ring-orange-300',
    badgeBg: 'bg-orange-50/90',
    badgeBorder: 'border-orange-200',
    badgeText: 'text-orange-800',
    summary: 'Internal whistleblowing, NY State DOH formal complaint, Normandy lab crisis.',
  },
  2015: {
    year: 2015,
    name: '2015 Era',
    milestone: 'FDA Audits / WSJ Front Page',
    color: '#ef4444',
    dotColor: 'bg-rose-500 shadow-[0_0_10px_rgba(239,68,68,0.9)] ring-rose-300',
    badgeBg: 'bg-rose-50/90',
    badgeBorder: 'border-rose-200',
    badgeText: 'text-rose-800',
    summary: 'Surprise FDA Form 483 inspections and John Carreyrou Wall Street Journal exposé.',
  },
  2016: {
    year: 2016,
    name: '2016 Era',
    milestone: 'CMS Sanctions & Voided Tests',
    color: '#dc2626',
    dotColor: 'bg-red-600 shadow-[0_0_10px_rgba(220,38,38,0.9)] ring-red-300',
    badgeBg: 'bg-red-50/90',
    badgeBorder: 'border-red-200',
    badgeText: 'text-red-800',
    summary: 'CMS revokes lab CLIA license, sanctions Holmes, voiding of two years of test results.',
  },
};

export function getEraForYear(year: number): EraInfo {
  if (year in ERA_DETAILS) {
    return ERA_DETAILS[year];
  }
  if (year < 2006) {
    const base = ERA_DETAILS[2006];
    return {
      ...base,
      year,
      name: `${year} Era`,
      milestone: ERA_MILESTONES[year] || 'Early Historical Records',
      summary: 'Early historical records, patent filings, and pre-operational documentation.',
    };
  }
  return ERA_DETAILS[2016];
}

export function hydrateErasFromDb(eras: EraInfo[] | undefined): void {
  if (!eras || eras.length === 0) return;
  for (const era of eras) {
    if (typeof era.year === 'number') {
      ERA_DETAILS[era.year] = era;
      if (era.milestone) {
        ERA_MILESTONES[era.year] = era.milestone;
      }
    }
  }
}
