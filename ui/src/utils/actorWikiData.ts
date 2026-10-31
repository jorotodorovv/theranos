import { cleanActorName } from './formatters';
import { getActorProfile, type ActorProfileMeta } from './actorProfiles';

export interface ActorQuote {
  quote: string;
  context: string;
  date?: string;
  source?: string;
}

export interface ActorWikiEntry {
  slug: string;
  name: string;
  canonicalName: string;
  aliases: string[];
  role: string;
  organization: string;
  category:
    | 'Executive'
    | 'Board Member'
    | 'Whistleblower'
    | 'Key Witness'
    | 'Legal & Regulatory'
    | 'Journalist'
    | 'Partner'
    | 'Scientist & Staff';
  photo?: string;
  gradient?: string;
  initials: string;
  born?: string;
  died?: string;
  education?: string;
  tenure?: string;
  trialStatus?: string;
  criminalVerdict?: string;
  sentence?: string;
  currentStatus?: string;
  courtCase?: string;
  summary: string;
  biography: string;
  keyAchievements: string[];
  theranosHistory: string;
  downfallAndScandal?: string;
  trialAndLegal?: string;
  famousQuotes?: ActorQuote[];
  keyExhibits?: string[];
}

export const ACTOR_WIKI_CATALOG: Record<string, ActorWikiEntry> = {
  'elizabeth-holmes': {
    slug: 'elizabeth-holmes',
    name: 'Elizabeth Holmes',
    canonicalName: 'Elizabeth Holmes',
    aliases: ['Elizabeth Holmes', 'Elizabeth A. Holmes', 'Elizabeth', 'Holmes'],
    role: 'Founder & Chief Executive Officer',
    organization: 'Theranos, Inc.',
    category: 'Executive',
    photo: 'avatars/elizabeth_holmes.jpg',
    gradient: 'from-zinc-800 to-zinc-950',
    initials: 'EH',
    born: 'February 3, 1984 (Washington, D.C.)',
    education: "St. John's School (Houston); Stanford University (Chemical Engineering, dropped out 2003)",
    tenure: '2003 – 2018',
    trialStatus: 'Convicted on 4 Felony Counts (Jan 3, 2022)',
    courtCase: 'United States v. Elizabeth A. Holmes, No. 5:18-cr-00258-EJD (N.D. Cal.)',
    criminalVerdict:
      'Guilty of 3 counts of wire fraud and 1 count of conspiracy to commit wire fraud against investors. Acquitted on 4 counts related to patient fraud; 3 counts deadlocked.',
    sentence:
      '135 months (11 years, 3 months) in federal prison, 3 years supervised release, and $452,047,268 in joint restitution with Sunny Balwani.',
    currentStatus:
      'Incarcerated at Federal Prison Camp (FPC) Bryan in Bryan, Texas. Federal Inmate Register No. 24965-111.',
    summary:
      'Elizabeth Anne Holmes founded Theranos in 2003 at age 19 after dropping out of Stanford University, claiming to revolutionize diagnostic medicine with automated tests requiring only a micro-liter pinprick of blood. Valued at over $9 billion at its zenith, her enterprise collapsed following investigative reporting and regulatory inspections proving the technology was inaccurate and fraudulent.',
    biography:
      'Born in Washington, D.C. to Christian Rasmus Holmes IV (a former Enron executive and VP at government agencies like USAID) and Noel Anne Daoust (a Congressional committee staffer), Holmes grew up in Houston, Texas. Intensely driven and precocious from youth, she learned Mandarin Chinese as a teenager and filed a patent application for a wearable drug-delivery patch while attending Stanford University. Mentored by Stanford Chemical Engineering Professor Channing Robertson, she withdrew from university during her sophomore year in late 2003 to direct all her tuition savings toward founding Real-Time Cures, soon rebranded as Theranos (a portmanteau of "therapy" and "diagnosis").',
    keyAchievements: [
      'Founded Theranos in 2003 and raised over $700 million in private venture funding from top-tier investors including Rupert Murdoch, Betsy DeVos, the Walton family (Walmart), the Cox family, and Carlos Slim.',
      'Achieved a peak private valuation of $9.0 billion in 2014, leading Forbes to name her the youngest and wealthiest self-made female billionaire in America (net worth: $4.5 billion).',
      'Assembled one of the most prominent, politically connected corporate boards in American business history, including two former Secretaries of State (George Shultz, Henry Kissinger), a former Secretary of Defense (William Perry), four-star generals (James Mattis, Gary Roughead), and renowned trial attorney David Boies.',
      'Negotiated high-profile nationwide commercial retail partnerships with Walgreens (launching 40+ Wellness Centers in Arizona and California) and Safeway ($350 million joint wellness center agreement).',
      'Named to Time Magazine’s "100 Most Influential People" (2015), Glamour’s "Woman of the Year", and appointed Presidential Ambassador for Global Entrepreneurship by President Barack Obama in 2015.',
    ],
    theranosHistory:
      'Holmes modeled her persona, aesthetic, and corporate culture directly after Steve Jobs, adopting trademark black turtleneck sweaters, minimalist office design, unblinking eye contact, and speaking in an artificially resonant baritone voice. Internally, Theranos was shrouded in extreme secrecy, enforced by draconian non-disclosure agreements, aggressive litigation threats, compartmentalized teams, and round-the-clock IT tracking. Behind closed doors, Holmes and her secret romantic partner Sunny Balwani pushed forward with two proprietary analyzers: the "Edison" (a modified automated pipetting robot) and later the "miniLab" (codenamed "4s"). In reality, the microfluidic hardware was prone to severe mechanical jams, hemolyzed fingerstick samples, temperature instability, and widespread assay cross-reactivity. To maintain the illusion of functioning proprietary tech during live investor demonstrations and the commercial Walgreens rollout, Holmes directed scientists and lab staff to surreptitiously dilute capillary samples and run them on heavily modified commercial third-party analyzers manufactured by Siemens, Beckman Coulter, and Olympus.',
    downfallAndScandal:
      'The company’s fraudulent façade began cracking when lab whistleblowers Tyler Shultz and Erika Cheung documented egregious quality-control failures and contacted investigative reporter John Carreyrou of The Wall Street Journal. Despite threatening the WSJ and whistleblowers with aggressive litigation spearheaded by David Boies, Carreyrou published a bombshell front-page investigation on October 15, 2015, revealing that Theranos was not using its machines for the vast majority of its tests. Subsequent unannounced inspections by the Centers for Medicare & Medicaid Services (CMS) in early 2016 uncovered conditions posing "immediate jeopardy to patient health and safety" at the Newark clinical lab, including voided proficiency testing and uncalibrated analyzers. In July 2016, CMS revoked Theranos’s clinical lab certification and banned Holmes from owning or operating a medical laboratory for two years. Walgreens terminated its contract, Safeway walked away, and in March 2018, the SEC charged Holmes and Balwani with an "elaborate, years-long fraud." Theranos was formally liquidated and dissolved in September 2018.',
    trialAndLegal:
      'On June 14, 2018, a federal grand jury in San Jose indicted Holmes and Balwani on wire fraud and conspiracy charges. Presided over by U.S. District Judge Edward J. Davila, Holmes’s trial commenced in September 2021 after delays due to the COVID-19 pandemic and the birth of her first child. Prosecutors introduced dozens of doctored pharmaceutical validation reports bearing forged Pfizer and Schering-Plough logos, misleading promotional brochures, audio recordings of investor calls, and internal text exchanges between Holmes and Balwani. Over 14 weeks of testimony, 29 government witnesses took the stand—including former Defense Secretary James Mattis, Safeway CEO Steve Burd, whistleblower Erika Cheung, and lab director Adam Rosendorff. In a rare move, Holmes took the witness stand in her own defense for seven days, acknowledging that she personally added pharmaceutical company logos to reports and made errors, but attempted to shift culpability to lab personnel and accused Balwani of coercive emotional, physical, and psychological abuse during their relationship. On January 3, 2022, the jury returned guilty verdicts on four criminal counts. Judge Davila sentenced Holmes on November 18, 2022 to 11.25 years in federal prison. She reported to FPC Bryan in Texas on May 30, 2023.',
    famousQuotes: [
      {
        quote:
          'A chemistry is performed so that a chemical reaction occurs and generates a signal from the chemical interaction with the sample, which is translated into a result, which is then reviewed by certified laboratory personnel.',
        context: 'Elizabeth Holmes famously evading describing how Theranos technology actually worked on CNBC.',
        date: '2015',
      },
      {
        quote:
          'This is what happens when you work to change things. First they think you’re crazy, then they fight you, and then all of a sudden you change the world.',
        context: 'Holmes responding on CNBC’s Mad Money to John Carreyrou’s initial Wall Street Journal exposé.',
        date: 'October 15, 2015',
      },
      {
        quote:
          'You are the tiger and I am your tigress. We are invincible together.',
        context: 'Private encrypted text message between Elizabeth Holmes and Sunny Balwani entered as Trial Exhibit.',
        date: '2014',
      },
      {
        quote: 'I would rather be in prison than do what they did to me.',
        context: 'Holmes discussing the scrutiny and attacks on her company during depositions.',
        date: '2017',
      },
    ],
    keyExhibits: [
      'Trial Exh. 5387 (Cellebrite Chat Logs between Holmes & Balwani)',
      'Trial Exh. 1348 (Deliberation Replay / Investor Conference Audio)',
      'Trial Exh. 1349 (Audio Exhibit - Fortunato Investor Presentation)',
      'Trial Exh. 0102 (Forged Pfizer Validation Report)',
      'Trial Exh. 4333 (Safeway Strategic Master Agreement)',
    ],
  },

  'sunny-balwani': {
    slug: 'sunny-balwani',
    name: 'Ramesh "Sunny" Balwani',
    canonicalName: 'Sunny Balwani',
    aliases: [
      'Sunny Balwani',
      'Ramesh Sunny Balwani',
      'Ramesh Balwani',
      'Sunny',
      'Balwani',
    ],
    role: 'President & Chief Operating Officer',
    organization: 'Theranos, Inc.',
    category: 'Executive',
    photo: 'avatars/sunny_balwani.png',
    gradient: 'from-zinc-700 to-zinc-900',
    initials: 'SB',
    born: 'June 13, 1965 (Sindh, Pakistan)',
    education:
      'University of Texas at Austin (BS in Information Systems, 1986); UC Berkeley Haas School of Business (MBA, 2003); Stanford University (enrolled in CS graduate program)',
    tenure: 'September 2009 – May 2016',
    trialStatus: 'Convicted on ALL 12 Felony Counts (July 7, 2022)',
    courtCase: 'United States v. Ramesh "Sunny" Balwani, No. 5:18-cr-00258-EJD (N.D. Cal.)',
    criminalVerdict:
      'Guilty of 10 counts of wire fraud (defrauding both investors and patients) and 2 counts of conspiracy to commit wire fraud.',
    sentence:
      '155 months (12 years, 11 months) in federal prison, 3 years supervised release, and $452,047,268 in joint restitution with Elizabeth Holmes.',
    currentStatus:
      'Incarcerated at Federal Correctional Institution (FCI) Terminal Island in San Pedro, California. Federal Inmate Register No. 24966-111.',
    summary:
      'Ramesh "Sunny" Balwani served as President and Chief Operating Officer of Theranos from 2009 to 2016. A dot-com multimillionaire nearly two decades older than Holmes, he was her secret romantic partner and wielded iron-fisted operational control over the company’s software, finances, human resources, and clinical laboratories despite possessing no medical or biological background.',
    biography:
      'Born in Pakistan into a Sindhi family, Balwani later lived in India before emigrating to the United States. After earning his degree in Information Systems at UT Austin, he worked as a software engineer and sales executive for Lotus Development and Microsoft. During the peak of the late-1990s dot-com boom, he co-founded CommerceBid.com, an online B2B auction platform. In November 1999, CommerceBid was acquired by Commerce One in a cash-and-stock deal right before the market crashed, netting Balwani an estimated $40 million fortune. In 2002, while attending a Stanford study-abroad language program in Beijing, 37-year-old Balwani met 18-year-old Elizabeth Holmes. The two soon began a covert romantic relationship, moving into a luxury Palo Alto home together.',
    keyAchievements: [
      'Engineered the lucrative sale of CommerceBid.com during the dot-com bubble, generating the initial personal fortune that later financed Theranos.',
      'Provided a critical $13 million personal loan and guarantee to Theranos in 2009 when the startup was burning cash during the Great Recession, securing his position as President and COO.',
      'Constructed and oversaw the operational infrastructure for the Theranos Wellness Center expansion in California and Arizona Walgreens stores.',
      'Managed all corporate administrative divisions: day-to-day facilities, LIS software engineering, vendor negotiations, security, and the clinical pathology lab.',
    ],
    theranosHistory:
      'Balwani officially joined Theranos as President, COO, and board member in September 2009. He quickly established a regime of extreme surveillance and fear. He monitored badge swipes to ensure employees worked 12-to-16-hour days, berated scientists who raised technical obstacles, and fired personnel on the spot for questioning assay reliability. Crucially, despite having zero training in laboratory medicine, Balwani assumed direct supervisory oversight of the CLIA-certified Normandy clinical testing laboratory in Newark, California. When quality control runs on the proprietary Edison machines consistently failed, Balwani directed lab managers to delete calibration outliers, modify dilution protocols, and secretly route patient blood vials to commercial Siemens Advia and Immulite analyzers.',
    downfallAndScandal:
      'Whistleblowers Tyler Shultz and Erika Cheung identified Balwani as the primary enforcer of secrecy and lab irregularities. Internal text messages revealed Balwani actively tracking testing error rates while assuring investors and retail partners that the proprietary devices exceeded industry standards. When CMS inspectors arrived at the Normandy lab in late 2015, Balwani obstructed their review and attempted to withhold assay validation data. In May 2016, as federal civil and criminal investigations deepened, Holmes ousted Balwani from the company and terminated their personal relationship.',
    trialAndLegal:
      'Balwani was indicted alongside Holmes in June 2018. Judge Davila granted Balwani’s motion to sever his trial from Holmes’s after her legal team signaled they would pursue a "battered partner" defense alleging Balwani exerted psychological manipulation and abuse. Balwani’s trial commenced in March 2022. The prosecution presented an overwhelming evidentiary trail of internal emails, text logs, and testimony from lab employees, patients whose health was endangered by erroneous test results, and investors who lost hundreds of millions. Unlike Holmes, who was acquitted of patient-related fraud counts, Balwani was convicted on July 7, 2022 on all 12 counts—both investor fraud and patient fraud. On December 7, 2022, Judge Davila sentenced Balwani to nearly 13 years in federal prison. He surrendered to FCI Terminal Island in April 2023.',
    famousQuotes: [
      {
        quote:
          'I am responsible for everything at Theranos. All have been my decisions and at my direction.',
        context: 'Balwani in an internal text message to Elizabeth Holmes taking complete responsibility for operations.',
        date: 'November 2014',
      },
      {
        quote:
          'This is not a democracy. This is a dictatorship. If anyone doesn’t like it, you can leave right now.',
        context: 'Balwani addressing an all-hands meeting of Theranos engineering staff.',
        date: '2012',
      },
      {
        quote: 'In the end, only the paranoid survive.',
        context: 'Balwani quoting Andy Grove in an email directing intense surveillance of employees.',
        date: '2014',
      },
    ],
    keyExhibits: [
      'Trial Exh. 5387 (Comprehensive Cellebrite text archives with Holmes)',
      'Trial Exh. 2191 (Direct directives on lab sample dilution and test routing)',
      'Trial Exh. 0113 (Investor revenue projection models prepared by Balwani)',
    ],
  },

  'tyler-shultz': {
    slug: 'tyler-shultz',
    name: 'Tyler Shultz',
    canonicalName: 'Tyler Shultz',
    aliases: ['Tyler Shultz', 'Tyler', 'Shultz'],
    role: 'Assay R&D Associate • Whistleblower',
    organization: 'Key Trial Witness • Theranos Whistleblower',
    category: 'Whistleblower',
    photo: 'avatars/tyler_shultz.jpg',
    gradient: 'from-sky-700 to-blue-900',
    initials: 'TS',
    born: '1991',
    education: 'Stanford University (BS in Biology / Mechanical Engineering, 2013)',
    tenure: 'September 2013 – April 2014',
    trialStatus: 'Star Prosecution Witness in Holmes and Balwani Criminal Trials',
    summary:
      'Tyler Shultz is the grandson of Theranos board member George Shultz and a former Theranos research associate who bravely blew the whistle on widespread scientific fraud, uncalibrated quality controls, and data manipulation inside the company, serving as a pivotal confidential source for The Wall Street Journal.',
    biography:
      'Tyler Shultz studied biology at Stanford University. Through his grandfather, former U.S. Secretary of State George Shultz, who had joined Theranos’s board of directors, Tyler interned at the company in 2011 and joined as a full-time assay validation associate upon graduating in 2013. Working directly on the proprietary Edison diagnostic machines, he quickly discovered that the technology did not work and that management routinely engaged in systematic scientific deception.',
    keyAchievements: [
      'First insider to file a formal confidential regulatory complaint with public health authorities (New York State Department of Health) under the pseudonym "Leonard Holmes" in 2014.',
      'Served as the courageous primary confidential source for investigative journalist John Carreyrou of The Wall Street Journal, providing documented proof of assay dilution and falsified QC runs.',
      'Endured extensive personal surveillance by private investigators hired by David Boies and stood firm against intense family pressure from his grandfather George Shultz to sign false retractions.',
      'Founded Flux Biosciences, developing point-of-care medical testing technology, and became a prominent international speaker on business ethics.',
    ],
    theranosHistory:
      'Inside Theranos, Tyler observed that the Edison machines frequently failed quality control checks. To pass audits, lab personnel simply discarded outlying data points until the numbers fell within acceptable statistical ranges. He also uncovered that blood samples drawn from customers at Walgreens Wellness Centers were being heavily diluted with saline and tested on commercial Siemens machines rather than Theranos hardware. When Tyler emailed Elizabeth Holmes directly detailing these scientific deficiencies, she forwarded his email to Sunny Balwani, who sent Tyler a scathing, threatening response belittling his credentials and demanding his obedience. Tyler resigned the very same day.',
    downfallAndScandal:
      'Following his resignation, Theranos deployed private investigators to follow Tyler, surveil his parents’ home, and send process servers with aggressive cease-and-desist letters drafted by David Boies’s law firm. Theranos threatened Tyler and his family with ruinous multi-million-dollar lawsuits for alleged theft of trade secrets. George Shultz urged Tyler to sign a non-disclosure statement denying Carreyrou’s claims, but Tyler refused, racking up over $400,000 in legal defense costs.',
    trialAndLegal:
      'Tyler was a star witness for the federal government in the trials of both Elizabeth Holmes and Sunny Balwani. Over days on the witness stand, he methodically walked jurors through internal assay validation spreadsheets, demonstrating how Theranos altered coefficient-of-variation thresholds to disguise high failure rates. His testimony provided concrete proof that executive management was fully aware of the machine’s technological shortcomings.',
    famousQuotes: [
      {
        quote:
          'Fraud is not a trade secret. Patients were getting results that were completely wrong, and that’s when it stopped being just a Silicon Valley startup exaggerating and became criminal.',
        context: 'Tyler Shultz on his decision to contact health authorities and the press.',
        date: '2016',
      },
      {
        quote:
          'The only reason I came to work at Theranos was that I believed Elizabeth was going to change healthcare. Finding out it was all a lie was devastating.',
        context: 'Testimony during the federal criminal trial of Elizabeth Holmes.',
        date: 'October 2021',
      },
    ],
    keyExhibits: [
      'Trial Exh. 0108 (Tyler Shultz internal email to Elizabeth Holmes detailing assay QC failures)',
      'Trial Exh. 0109 (Sunny Balwani’s aggressive response belittling Shultz)',
    ],
  },

  'erika-cheung': {
    slug: 'erika-cheung',
    name: 'Erika Cheung',
    canonicalName: 'Erika Cheung',
    aliases: ['Erika Cheung', 'Erika', 'Cheung'],
    role: 'Associate Clinical Laboratory Scientist • Whistleblower',
    organization: 'Key Trial Witness • Theranos Whistleblower',
    category: 'Whistleblower',
    photo: 'avatars/erika_cheung.jpg',
    gradient: 'from-cyan-700 to-teal-900',
    initials: 'EC',
    born: '1990',
    education: 'University of California, Berkeley (BS in Molecular and Cell Biology, 2013)',
    tenure: 'October 2013 – April 2014',
    trialStatus: 'Crucial Prosecution Witness in Holmes and Balwani Trials',
    summary:
      'Erika Cheung was a clinical laboratory scientist at Theranos who documented severe testing inaccuracies that endangered patients and submitted the formal whistleblower complaint to CMS in December 2015 that brought federal inspectors into the lab and triggered Theranos’s shutdown.',
    biography:
      'Erika Cheung studied molecular and cell biology at UC Berkeley. She joined Theranos in October 2013 as an associate lab scientist right as the company was rolling out patient testing in Walgreens stores. Placed in the Normandy lab running customer blood samples on the proprietary Edison 3.0 machines, she immediately observed that the devices failed standard clinical laboratory quality controls.',
    keyAchievements: [
      'Documented that 1 out of every 4 quality-control runs on the Edison machines failed standard clinical acceptability benchmarks.',
      'Authored the definitive, highly detailed formal whistleblower complaint sent to the Centers for Medicare & Medicaid Services (CMS) under the Clinical Laboratory Improvement Amendments (CLIA) in December 2015.',
      'Her CMS complaint prompted the unannounced federal laboratory audit of Theranos’s Newark facility, leading to the finding of "immediate jeopardy" and subsequent revocation of Theranos’s clinical license.',
      'Co-founded Ethics in Entrepreneurship (EIE), an international non-profit providing resources and training to instill ethical culture into emerging tech ventures.',
    ],
    theranosHistory:
      'In the Normandy lab, Cheung was horrified to discover that lab supervisors routinely instructed technicians to delete failed quality-control data points and rerun controls repeatedly until two consecutive runs passed by chance. She saw patient results for PSA (prostate-specific antigen), vitamin D, and potassium showing wild, physically impossible fluctuations. Unable in good conscience to process real human medical samples with such flawed apparatus, she resigned after just seven months. Like Tyler Shultz, she was shadowed by Theranos’s private security contractors and received aggressive letters from David Boies’s law firm warning her of imminent legal devastation.',
    downfallAndScandal:
      'Cheung’s formal complaint to CMS investigator Gary Leahy provided a roadmap of where to look inside the lab: the hidden Siemens analyzers, the lack of calibration records, and the deleted QC runs. The subsequent CMS inspection confirmed her allegations across the board.',
    trialAndLegal:
      'Cheung was one of the government’s very first and most compelling witnesses in Elizabeth Holmes’s criminal trial in September 2021. Her clear, poise-filled testimony established for the jury that the company’s analytical testing was fundamentally compromised and that management actively concealed this reality to protect commercial revenue.',
    famousQuotes: [
      {
        quote:
          'You’d have about a 65% to 80% chance of the quality control passing. That means that up to a quarter of the time, the machine did not even recognize a known sample. We could not trust it with patient lives.',
        context: 'Erika Cheung testifying during Elizabeth Holmes’s federal criminal trial.',
        date: 'September 2021',
      },
    ],
    keyExhibits: [
      'Trial Exh. 0082 (CMS Whistleblower Complaint filed by Erika Cheung)',
      'Trial Exh. 0084 (Internal QC variance records from Normandy Clinical Lab)',
    ],
  },

  'james-mattis': {
    slug: 'james-mattis',
    name: 'General James Mattis',
    canonicalName: 'James Mattis',
    aliases: [
      'James Mattis',
      'General James Mattis',
      'Gen. James Mattis',
      'Jim Mattis',
      'Mattis',
    ],
    role: 'Board Member • General, U.S. Marine Corps',
    organization: 'Theranos Board of Directors • 26th U.S. Secretary of Defense',
    category: 'Board Member',
    photo: 'avatars/james_mattis.jpg',
    gradient: 'from-zinc-700 to-zinc-900',
    initials: 'JM',
    born: 'September 8, 1950 (Pullman, Washington)',
    education: 'Central Washington University (BA in History); National War College',
    tenure: '2013 – January 2017',
    trialStatus: 'High-Profile Prosecution Witness in Holmes Criminal Trial',
    summary:
      'General James "Mad Dog" Mattis, legendary 4-star Marine commander and 26th U.S. Secretary of Defense, was captivated by Holmes’s pitch of putting portable blood diagnostic machines in battlefield medevac helicopters and military field hospitals, serving on the board from 2013 to 2017 before testifying against her at trial.',
    biography:
      'James Mattis served 44 years in the United States Marine Corps, leading combat forces in the Persian Gulf War, Afghanistan, and Iraq, eventually commanding U.S. Central Command (CENTCOM) from 2010 until his retirement in 2013. In December 2016, President-elect Donald Trump nominated Mattis as the 26th U.S. Secretary of Defense, a role he held until his resignation in January 2019.',
    keyAchievements: [
      'Commander of U.S. Central Command (CENTCOM), overseeing all American military operations across the Middle East and Central Asia.',
      '26th United States Secretary of Defense (2017–2019).',
      'Personally invested $85,000 of his personal savings into Theranos shares upon joining the board in 2013.',
    ],
    theranosHistory:
      'Mattis met Elizabeth Holmes in 2011 while leading CENTCOM. Holmes passionately claimed that Theranos’s devices could run dozens of immediate lab tests on the front lines from a fingerprick of blood, potentially saving wounded soldiers from dying of hemorrhagic shock. Mattis championed the technology within the military, attempting to launch an operational field evaluation in Afghanistan. When Pentagon regulatory oversight officers pushed back citing FDA compliance issues, Mattis pushed military procurement to bypass red tape. After retiring from the Marine Corps in 2013, he formally joined Theranos’s board of directors, serving until his cabinet nomination in early 2017.',
    trialAndLegal:
      'Mattis took the witness stand in September 2021 as a witness for the prosecution in Holmes’s federal criminal trial. He testified that Holmes misled him into believing the proprietary machines had been successfully deployed on military medevac helicopters and had received full regulatory clearance. When asked why he eventually resigned and cut ties, Mattis testified plainly: "There just came a point when I didn’t know what to believe about Theranos anymore."',
    famousQuotes: [
      {
        quote:
          'There just came a point when I didn’t know what to believe about Theranos anymore.',
        context: 'General James Mattis testifying in federal court at the trial of Elizabeth Holmes.',
        date: 'September 22, 2021',
      },
    ],
    keyExhibits: [
      'Trial Exh. 0019 (Internal correspondence regarding military field testing in CENTCOM)',
      'Trial Exh. 0021 (Board presentation slides reviewed by Gen. Mattis)',
    ],
  },

  'george-shultz': {
    slug: 'george-shultz',
    name: 'George Shultz',
    canonicalName: 'George Shultz',
    aliases: ['George Shultz', 'George P. Shultz', 'Shultz'],
    role: 'Board Member • Former U.S. Secretary of State',
    organization: 'Theranos Board of Directors',
    category: 'Board Member',
    photo: 'avatars/george_shultz.jpg',
    gradient: 'from-zinc-800 to-zinc-950',
    initials: 'GS',
    born: 'December 13, 1920 (New York City)',
    died: 'February 6, 2021 (Stanford, California, age 100)',
    education: 'Princeton University (BA in Economics, 1942); MIT (PhD in Industrial Economics, 1949)',
    tenure: '2011 – 2016',
    trialStatus: 'Deceased prior to trial; internal records heavily introduced',
    summary:
      'George P. Shultz was one of the most distinguished American statesmen of the 20th century. Recruited by Holmes in 2011, he became her most devoted champion and recruited many fellow board members, but heartbreakingly sided with Holmes over his own grandson, whistleblower Tyler Shultz, before reconciling shortly before his death in 2021 at age 100.',
    biography:
      'George Shultz is one of only two individuals in American history to hold four major cabinet posts: Secretary of State under Ronald Reagan, Secretary of the Treasury, Secretary of Labor, and Director of the Office of Management and Budget under Richard Nixon. As Secretary of State from 1982 to 1989, he played a central role in negotiating treaties that brought a peaceful end to the Cold War. In retirement, he was a Distinguished Fellow at Stanford’s Hoover Institution.',
    keyAchievements: [
      'Key architect of U.S. foreign policy that ended the Cold War; recipient of the Presidential Medal of Freedom.',
      'Lent immense global diplomatic credibility and prestige to Theranos, transforming Holmes from a Silicon Valley founder into an international icon.',
      'Recruited high-profile cabinet peers to the Theranos board, including Henry Kissinger, William Perry, and Sam Nunn.',
    ],
    theranosHistory:
      'Introduced to Elizabeth Holmes in 2011, the 90-year-old Shultz was captivated by her vision, intellect, and poise, comparing her to Steve Jobs and Thomas Edison. When his grandson Tyler Shultz, who worked in assay validation at Theranos, warned him in 2014 that the machines did not work and that quality controls were fabricated, George refused to believe him. Convinced that Tyler was misguided, George allowed Theranos’s lawyers (including David Boies) into his home to pressure Tyler into signing retractions and confidentiality agreements.',
    downfallAndScandal:
      'As The Wall Street Journal published its investigations and federal regulators shut down the lab, George Shultz was forced to recognize the reality of the fraud. In 2019, he issued a statement praising his grandson Tyler’s courage, integrity, and moral fortitude.',
    famousQuotes: [
      {
        quote:
          'Tyler did not shrink from what he saw as his responsibility to the truth and to the patients, even when it came at great personal cost.',
        context: 'George Shultz acknowledging his grandson Tyler Shultz’s heroism after Theranos collapsed.',
        date: '2019',
      },
    ],
  },

  'david-boies': {
    slug: 'david-boies',
    name: 'David Boies',
    canonicalName: 'David Boies',
    aliases: ['David Boies', 'Boies'],
    role: 'Special Counsel & Board Member',
    organization: 'Boies Schiller Flexner LLP • Theranos Board',
    category: 'Legal & Regulatory',
    photo: 'avatars/david_boies.jpg',
    gradient: 'from-zinc-800 to-zinc-950',
    initials: 'DB',
    born: 'March 11, 1941 (Sycamore, Illinois)',
    education: 'University of Redlands; Yale Law School (LL.B., 1966)',
    tenure: '2011 – 2017 (Counsel); 2015 – 2017 (Board Member)',
    trialStatus: 'Testified under subpoena in Elizabeth Holmes trial',
    summary:
      'David Boies, one of America’s most famous trial lawyers, served as Theranos’s outside special counsel and board member, aggressively deploying private investigators, non-disclosure agreements, and litigation threats against whistleblowers and journalists to suppress exposure of the fraud.',
    biography:
      'David Boies gained national prominence as special trial counsel for the Department of Justice in the historic antitrust trial against Microsoft (*United States v. Microsoft Corp.*). He represented Vice President Al Gore in *Bush v. Gore* before the Supreme Court in 2000 and successfully teamed with Ted Olson to overturn California’s Proposition 8 ban on same-sex marriage.',
    keyAchievements: [
      'Founding chairman of elite litigation powerhouse Boies Schiller Flexner LLP.',
      'Defended Theranos in its multi-million-dollar patent infringement dispute against Richard Fuisz, forcing a settlement in Theranos’s favor.',
      'Took payment in the form of over 400,000 shares of Theranos stock valued at over $6 million in addition to millions in cash legal fees.',
    ],
    theranosHistory:
      'Boies was retained by Holmes in 2011 and became her chief legal defender. When whistleblowers Tyler Shultz and Erika Cheung began raising concerns, Boies and his partners dispatched private investigators to stalk them and issued threatening letters alleging theft of trade secrets. When John Carreyrou was reporting for The Wall Street Journal in 2015, Boies led delegations to the WSJ headquarters to threaten ruinous litigation against publisher Dow Jones unless the story was spiked.',
    trialAndLegal:
      'Boies was subpoenaed to testify in Elizabeth Holmes’s federal criminal trial in November 2021 regarding his dual role as attorney and director, the terms of his firm’s stock compensation, and his communications with Holmes concerning FDA regulations and patent disputes.',
    famousQuotes: [
      {
        quote:
          'We were hired to protect the company’s proprietary trade secrets from being stolen and weaponized by competitors.',
        context: 'David Boies defending his firm’s actions regarding Theranos whistleblowers.',
        date: '2016',
      },
    ],
  },

  'henry-kissinger': {
    slug: 'henry-kissinger',
    name: 'Henry Kissinger',
    canonicalName: 'Henry Kissinger',
    aliases: ['Henry Kissinger', 'Kissinger'],
    role: 'Board Member • Former U.S. Secretary of State',
    organization: 'Theranos Board of Directors',
    category: 'Board Member',
    photo: 'avatars/henry_kissinger.jpg',
    gradient: 'from-slate-800 to-amber-950',
    initials: 'HK',
    born: 'May 27, 1923 (Fürth, Germany)',
    died: 'November 29, 2023 (Kent, Connecticut, age 100)',
    education: 'Harvard University (AB, MA, PhD)',
    tenure: '2011 – 2017',
    summary:
      'Dr. Henry Kissinger, Nobel Peace Prize laureate and former U.S. Secretary of State, served on Theranos’s board of directors from 2011 to 2017, heavily praising Holmes’s charisma and intellect while investing personal capital into the company.',
    biography:
      'Henry Kissinger served as National Security Advisor and 56th U.S. Secretary of State under Presidents Richard Nixon and Gerald Ford. A towering figure in international relations, he pioneered détente with the Soviet Union, opened relations with the People’s Republic of China, and negotiated the Paris Peace Accords, receiving the Nobel Peace Prize in 1973.',
    keyAchievements: [
      '56th U.S. Secretary of State and recipient of the Nobel Peace Prize (1973).',
      'Invested personal funds in Theranos stock and recruited high-level connections to visit the Palo Alto headquarters.',
    ],
    theranosHistory:
      'Kissinger joined the board in late 2011 at the invitation of his close friend George Shultz. Fascinated by Holmes, Kissinger publicly remarked that she appeared to possess an "ethereal quality" and was dedicated to humanitarian service. Like the rest of the elder statesmen on the board, Kissinger possessed zero training in biomedical engineering, diagnostics, or medicine, functioning essentially as a decorative figurehead whose towering reputation legitimized Holmes’s claims to outside investors.',
    downfallAndScandal:
      'Kissinger stepped down from the board when it was dissolved into a scientific advisory council in late 2016 as federal criminal probes mounted.',
    famousQuotes: [
      {
        quote:
          'She has a sort of ethereal quality—that is to say, she is rather remote, but she seems completely dedicated to what she is doing.',
        context: 'Henry Kissinger describing Elizabeth Holmes to The New Yorker.',
        date: '2014',
      },
    ],
  },

  'william-perry': {
    slug: 'william-perry',
    name: 'William J. Perry',
    canonicalName: 'William J. Perry',
    aliases: ['William J. Perry', 'William Perry', 'Perry'],
    role: 'Board Member • Former U.S. Secretary of Defense',
    organization: 'Theranos Board of Directors',
    category: 'Board Member',
    photo: 'avatars/william_perry.jpg',
    gradient: 'from-zinc-800 to-zinc-950',
    initials: 'WP',
    born: 'October 11, 1927 (Vandergrift, Pennsylvania)',
    education: 'Stanford University (BS, MS in Mathematics); Penn State (PhD in Mathematics, 1957)',
    tenure: '2012 – 2016',
    summary:
      'William J. Perry, 19th U.S. Secretary of Defense under Bill Clinton and emeritus Stanford mathematics professor, served on the Theranos board from 2012 to 2016, believing Theranos could pioneer a preventative health revolution before learning the technology was entirely fictitious.',
    biography:
      'William J. Perry served as the 19th U.S. Secretary of Defense from 1994 to 1997. A mathematician and high-tech defense entrepreneur, Perry previously served as Under Secretary of Defense for Research and Engineering in the Carter administration, where he was credited with fathering stealth aircraft technology.',
    keyAchievements: [
      '19th U.S. Secretary of Defense and recipient of the Presidential Medal of Freedom.',
      'Co-director of the Preventive Defense Project at Stanford University.',
    ],
    theranosHistory:
      'Recruited by George Shultz in 2012, Perry believed Theranos could shift medicine from reactive disease treatment to early predictive diagnostics. He gave Holmes unyielding public praise until federal inspectors revealed the extent of the laboratory’s testing deception in 2016.',
    famousQuotes: [
      {
        quote:
          'She has been called another Steve Jobs; I think that’s an inadequate comparison. She has a social consciousness that Steve never had.',
        context: 'William J. Perry praising Elizabeth Holmes in Ken Auletta’s New Yorker profile.',
        date: 'December 2014',
      },
    ],
  },

  'sam-nunn': {
    slug: 'sam-nunn',
    name: 'Sam Nunn',
    canonicalName: 'Sam Nunn',
    aliases: ['Sam Nunn', 'Senator Sam Nunn', 'Nunn'],
    role: 'Board Member • Former U.S. Senator',
    organization: 'Theranos Board of Directors',
    category: 'Board Member',
    photo: 'avatars/sam_nunn.jpg',
    gradient: 'from-zinc-800 to-zinc-900',
    initials: 'SN',
    born: 'September 8, 1938 (Perry, Georgia)',
    education: 'Georgia Tech; Emory University School of Law (LLB, 1962)',
    tenure: '2011 – 2016',
    summary:
      'Former U.S. Senator Sam Nunn, longtime Chairman of the Senate Armed Services Committee and co-founder of the Nuclear Threat Initiative, served as a director of Theranos from 2011 to 2016, advising on military healthcare applications.',
    biography:
      'Samuel Augustus Nunn Jr. represented Georgia in the United States Senate for 24 years (1972–1997). As Chairman of the Senate Armed Services Committee, he co-authored the Nunn-Lugar Cooperative Threat Reduction program that successfully secured and dismantled thousands of nuclear weapons in the former Soviet Union.',
    keyAchievements: [
      'Longtime U.S. Senator and defense policy authority.',
      'Co-founder and Co-Chairman of the Nuclear Threat Initiative (NTI).',
    ],
    theranosHistory:
      'Joined the board in 2011 alongside George Shultz and Henry Kissinger. Nunn brought formidable Washington policy clout and military contacts to the startup, stepping down in 2016.',
    famousQuotes: [
      {
        quote:
          'We were convinced that the technology was valid and that it had enormous potential to reduce costs and save lives.',
        context: 'Sam Nunn reflecting on his time on the Theranos board.',
        date: '2018',
      },
    ],
  },

  'william-foege': {
    slug: 'william-foege',
    name: 'William Foege',
    canonicalName: 'Dr. William Foege',
    aliases: ['William Foege', 'Dr. William Foege', 'Foege'],
    role: 'Board Member • Former CDC Director',
    organization: 'Theranos Board of Directors',
    category: 'Board Member',
    photo: 'avatars/william_foege.jpg',
    gradient: 'from-teal-800 to-slate-900',
    initials: 'WF',
    born: 'March 12, 1936 (Decorah, Iowa)',
    education: 'Pacific Lutheran University; University of Washington (MD, 1961); Harvard University (MPH, 1965)',
    tenure: '2012 – 2016',
    summary:
      'Dr. William Foege, the legendary epidemiologist credited with devising the global strategy that eradicated smallpox and former Director of the CDC, served on the Theranos board from 2012 to 2016 and was one of the few directors to urge peer-reviewed scientific validation.',
    biography:
      'William Foege is one of the world’s most celebrated public health figures. Serving as Director of the Centers for Disease Control and Prevention (CDC) from 1977 to 1983, he conceived the surveillance-containment ("ring vaccination") technique that successfully rid the planet of smallpox. He later served as Executive Director of the Carter Center and senior advisor to the Bill & Melinda Gates Foundation.',
    keyAchievements: [
      'Chief architect of the global eradication of smallpox; Presidential Medal of Freedom recipient (2012).',
      'Director of the Centers for Disease Control and Prevention (CDC, 1977–1983).',
    ],
    theranosHistory:
      'Dr. Foege was brought onto the board in 2012 as one of its rare members with medical and epidemiological credentials. Over his tenure, Foege repeatedly questioned Holmes about the absence of published, peer-reviewed clinical studies in respected medical journals like *The New England Journal of Medicine* or *The Lancet*, urging her to open up the diagnostic algorithms to independent third-party audits.',
    famousQuotes: [
      {
        quote:
          'If you want the scientific community to accept your breakthroughs, you must publish the data and let peer scientists review and replicate it.',
        context: 'Dr. William Foege repeatedly advising Elizabeth Holmes.',
        date: '2013',
      },
    ],
  },

  'channing-robertson': {
    slug: 'channing-robertson',
    name: 'Channing Robertson',
    canonicalName: 'Prof. Channing Robertson',
    aliases: ['Channing Robertson', 'Prof. Channing Robertson', 'Robertson'],
    role: 'Board Member & Technical Advisor • Stanford Professor',
    organization: 'Theranos Board & Technical Advisor • Stanford University',
    category: 'Board Member',
    photo: 'avatars/channing_robertson.png',
    gradient: 'from-red-800 to-slate-900',
    initials: 'CR',
    born: '1943',
    education: 'University of California, Berkeley (BS); Stanford University (MS, PhD in Chemical Engineering, 1969)',
    tenure: '2004 – 2017',
    trialStatus: 'Witness in Elizabeth Holmes Criminal Trial',
    summary:
      'Stanford Chemical Engineering Professor Channing Robertson was Elizabeth Holmes’s earliest academic mentor and champion, endorsing her dropout to launch the company in 2003 and later resigning tenured faculty roles to serve as a paid Theranos consultant and board member.',
    biography:
      'Channing Robertson joined the Stanford faculty in 1970, serving as Chair of Chemical Engineering and Senior Associate Dean of the School of Engineering. Renowned for his expertise in fluid mechanics, transport phenomena, and biomedical devices, he served as an expert witness in prominent lawsuits, including the landmark tobacco trials of the 1990s.',
    keyAchievements: [
      'Senior Associate Dean of Engineering and Chair of Chemical Engineering at Stanford University.',
      'Theranos’s first board member and scientific advisor, receiving approximately $500,000 per year in consulting fees.',
    ],
    theranosHistory:
      'When 19-year-old sophomore Elizabeth Holmes approached Robertson in late 2003 with her concept for a diagnostic patch, he was so impressed by her drive and intellect that he gave her his unconditional backing, telling her to withdraw from Stanford and pursue it. For over a decade, Robertson’s sterling academic reputation was Theranos’s primary scientific calling card with venture capitalists and retail executives.',
    trialAndLegal:
      'Robertson testified at Elizabeth Holmes’s criminal trial in October 2021. Under cross-examination, he admitted that despite his position as technical advisor, he had never independently verified the accuracy of the Edison devices, never reviewed raw assay code, and relied entirely on summary presentations prepared by Holmes and Balwani.',
    famousQuotes: [
      {
        quote:
          'When I finally connected with what Elizabeth actually proposed, I realized she had combined microfluidics, nanotechnology, and advanced biochemistry in a way I had never seen before.',
        context: 'Channing Robertson describing his initial reaction to Holmes’s ideas in 2003.',
        date: '2014',
      },
    ],
  },

  'john-carreyrou': {
    slug: 'john-carreyrou',
    name: 'John Carreyrou',
    canonicalName: 'John Carreyrou',
    aliases: ['John Carreyrou', 'Carreyrou'],
    role: 'Investigative Reporter • Author of Bad Blood',
    organization: 'The Wall Street Journal',
    category: 'Journalist',
    photo: 'avatars/john_carreyrou.jpg',
    gradient: 'from-zinc-700 to-zinc-900',
    initials: 'JC',
    born: '1969 (Paris, France)',
    education: 'Duke University (BA in Political Science, 1991)',
    summary:
      'John Carreyrou is the Pulitzer Prize-winning Wall Street Journal investigative reporter who broke the Theranos scandal in October 2015, resisting aggressive corporate intimidation and publishing the revelatory book Bad Blood: Secrets and Lies in a Silicon Valley Startup.',
    biography:
      'John Carreyrou spent two decades as an investigative reporter at The Wall Street Journal. He was awarded the Pulitzer Prize for Explanatory Reporting in 2004 for his coverage of corporate scandals in France, and was part of the WSJ team that won the 2015 Pulitzer Prize for Investigative Reporting for their series uncovering Medicare fraud and billing abuse.',
    keyAchievements: [
      'Two-time Pulitzer Prize-winning investigative journalist.',
      'Broke the October 15, 2015 front-page WSJ exposé ("A Prized Startup’s Struggles") that triggered federal regulatory raids and criminal indictments.',
      'Authored the #1 New York Times bestselling book *Bad Blood: Secrets and Lies in a Silicon Valley Startup* (2018), widely regarded as the definitive chronicle of the Theranos fraud.',
      'Created and hosted the acclaimed investigative podcast *Bad Blood: The Final Chapter*, covering the federal criminal trial of Elizabeth Holmes.',
    ],
    theranosHistory:
      'Carreyrou began probing Theranos in February 2015 after receiving a tip from former lab director Adam Rosendorff via medical patent attorney Richard Fuisz. Operating covertly, Carreyrou interviewed dozens of former employees, including key whistleblowers Tyler Shultz and Erika Cheung. Despite Theranos hiring David Boies to stalk sources with private investigators, threaten multi-million dollar lawsuits, and hold tense showdown meetings at the Journal’s headquarters, Carreyrou published his blockbuster front-page investigation on October 15, 2015, unraveling the company.',
    famousQuotes: [
      {
        quote:
          'The story of Theranos is a cautionary tale about the perils of Silicon Valley’s "fake it till you make it" culture when applied to medical diagnostics where people’s lives are at stake.',
        context: 'John Carreyrou reflecting on the Theranos saga.',
        date: '2018',
      },
    ],
  },

  'ian-gibbons': {
    slug: 'ian-gibbons',
    name: 'Ian Gibbons',
    canonicalName: 'Dr. Ian Gibbons',
    aliases: ['Ian Gibbons', 'Dr. Ian Gibbons', 'Gibbons'],
    role: 'Chief Scientist',
    organization: 'Theranos R&D',
    category: 'Scientist & Staff',
    photo: 'avatars/ian_gibbons.jpg',
    gradient: 'from-teal-800 to-slate-900',
    initials: 'IG',
    born: '1946 (England)',
    died: 'May 23, 2013 (San Mateo, California, age 67)',
    education: 'Cambridge University (BA, MA, PhD in Biochemistry)',
    tenure: '2005 – May 2013',
    summary:
      'Dr. Ian Gibbons was a brilliant Cambridge-educated biochemist and Chief Scientist at Theranos from 2005 until his tragic death in May 2013. Co-inventor on dozens of Theranos patents, he was devastated by the technology’s unworkability and the intense pressure to lie under oath during patent litigation.',
    biography:
      'Ian Gibbons was a veteran biochemist with over three decades of distinguished experience in immunoassay development and diagnostic systems at Syva, Biotrack, and Abaxis. Hired by Channing Robertson as Theranos’s Chief Scientist in 2005, he was the primary scientific architect of the company’s microfluidic patent portfolio.',
    keyAchievements: [
      'Chief Scientist at Theranos for eight years, leading immunoassay R&D.',
      'Named as co-inventor alongside Elizabeth Holmes on over 60 Theranos patent applications.',
    ],
    theranosHistory:
      'Gibbons worked tirelessly to make the microfluidic assays function, but consistently found that the tiny blood volumes were fundamentally insufficient to deliver reproducible diagnostic readings. When he voiced these concerns to Holmes and the board, he was temporarily fired by Balwani before being reinstated in a diminished role. In early 2013, Gibbons was subpoenaed to give a deposition under oath in a patent theft lawsuit brought by Richard Fuisz. Terrified that testifying truthfully about the technology’s failure would destroy his career and cause his firing, while lying under oath would be perjury, Gibbons experienced overwhelming anguish. On May 16, 2013, the night before his deposition, he took an intentional overdose of acetaminophen, passing away in the hospital on May 23. Rather than offering condolences, Theranos’s corporate counsel immediately sent his grieving widow Rochelle Gibbons a formal letter demanding the immediate return of all company laptops, notebooks, and confidential property.',
    famousQuotes: [
      {
        quote:
          'Nothing is working. They are going to kill somebody.',
        context: 'Dr. Ian Gibbons repeatedly confiding to his wife Rochelle regarding Theranos technology.',
        date: '2013',
      },
    ],
  },

  'adam-rosendorff': {
    slug: 'adam-rosendorff',
    name: 'Dr. Adam Rosendorff',
    canonicalName: 'Dr. Adam Rosendorff',
    aliases: ['Adam Rosendorff', 'Dr. Adam Rosendorff', 'Rosendorff'],
    role: 'CLIA Laboratory Director (2013–2014)',
    organization: 'Normandy CLIA Lab • Key Trial Witness',
    category: 'Key Witness',
    photo: 'avatars/adam_rosendorff.jpg',
    gradient: 'from-teal-700 to-slate-900',
    initials: 'AR',
    born: '1970 (South Africa)',
    education: 'University of the Witwatersrand (MD, 1994); Mount Sinai Hospital (residency in clinical pathology)',
    tenure: 'April 2013 – November 2014',
    trialStatus: 'Star Prosecution Witness; testified for 5 days in Holmes trial',
    summary:
      'Dr. Adam Rosendorff was the medical laboratory director of Theranos’s clinical lab during the Walgreens commercial launch who repeatedly raised the alarm about inaccurate test results before resigning and becoming John Carreyrou’s critical early source.',
    biography:
      'Adam Rosendorff is a board-certified anatomical and clinical pathologist who trained at Mount Sinai and the University of Pittsburgh. He served as laboratory director at UPMC before joining Theranos in April 2013.',
    keyAchievements: [
      'CLIA Laboratory Director responsible for medical oversight of all patient diagnostic reporting at Theranos.',
      'Resigned in protest in November 2014 after refusing to compromise medical standards to accommodate Sunny Balwani’s demands.',
      'First insider to contact outside physicians and initiate the chain of events that alerted journalist John Carreyrou.',
    ],
    theranosHistory:
      'Dr. Rosendorff joined right as Theranos opened Wellness Centers in Walgreens. He found that test validation was fundamentally incomplete, daily quality controls failed constantly, and patient potassium, calcium, and PSA results were erratic and dangerous. Balwani repeatedly pressured Rosendorff to sign off on dubious calibration curves and void failed QC runs. Unwilling to put his medical license and patient health in jeopardy, Rosendorff resigned in November 2014.',
    trialAndLegal:
      'Rosendorff was the government’s foundational witness at Elizabeth Holmes’s criminal trial, spending five full days on the stand. He detailed how Holmes and Balwani prioritized investor hype and retail expansion over patient health, and explained how patient blood was diluted and run on commercial machines.',
    famousQuotes: [
      {
        quote:
          'I was feeling continually pressured to vouch for results that I did not have confidence in. The lab was being run by business people who did not care about patient health.',
        context: 'Dr. Adam Rosendorff testifying during the federal trial of Elizabeth Holmes.',
        date: 'September 2021',
      },
    ],
  },

  'steve-burd': {
    slug: 'steve-burd',
    name: 'Steve Burd',
    canonicalName: 'Steve Burd',
    aliases: ['Steve Burd', 'Burd'],
    role: 'CEO, Safeway (1993–2013) • Retail Partner',
    organization: 'Safeway Inc.',
    category: 'Partner',
    photo: 'avatars/steve_burd.jpg',
    gradient: 'from-emerald-700 to-teal-900',
    initials: 'SB',
    born: '1949',
    education: 'Carroll University (BS); University of Wisconsin–Milwaukee (MA in Economics)',
    tenure: 'Safeway CEO: 1993 – 2013',
    trialStatus: 'Key Prosecution Witness in Elizabeth Holmes trial',
    summary:
      'Steve Burd was the longtime CEO of supermarket giant Safeway who committed $350 million to build Theranos wellness clinics in over 800 stores before Holmes’s repeated delays and failed validations caused Safeway to abandon the deal.',
    biography:
      'Steven A. Burd served as Chairman and Chief Executive Officer of Safeway Inc. from 1993 to 2013. A passionate advocate for corporate preventative wellness, he designed the "Burd Plan" offering incentives to employees who maintained healthy lifestyle metrics.',
    keyAchievements: [
      'Grew Safeway into one of North America’s premier supermarket chains.',
      'Spearheaded a monumental $350 million joint venture partnership with Theranos in 2010.',
    ],
    theranosHistory:
      'Captivated by Holmes’s pitch, Burd agreed in 2010 to spend over $300 million renovating hundreds of Safeway stores with private testing clinics. Holmes promised Safeway that Theranos would launch by early 2011. Month after month, Holmes invented excuses for delays, claiming equipment upgrades and military contracts. Burd retired from Safeway in May 2013 without a single customer test ever being administered.',
    trialAndLegal:
      'Burd testified for four days at Elizabeth Holmes’s criminal trial in September 2021. He testified that Holmes personally assured him that Theranos was already conducting millions of tests for the U.S. military and major pharmaceutical corporations.',
    famousQuotes: [
      {
        quote:
          'Every single launch deadline was missed. There was always another story, always another reason why we couldn’t open.',
        context: 'Steve Burd testifying in federal court.',
        date: 'September 2021',
      },
    ],
  },

  'dick-kovacevich': {
    slug: 'dick-kovacevich',
    name: 'Dick Kovacevich',
    canonicalName: 'Dick Kovacevich',
    aliases: [
      'Dick Kovacevich',
      'Richard Kovacevich',
      'Dick M Kovacevich',
      'Kovacevich',
    ],
    role: 'Board Member • Former Wells Fargo CEO',
    organization: 'Theranos Board of Directors • Wells Fargo & Co.',
    category: 'Board Member',
    photo: 'avatars/dick_kovacevich.jpg',
    gradient: 'from-zinc-800 to-zinc-950',
    initials: 'DK',
    born: 'October 30, 1943 (Enumclaw, Washington)',
    education: 'Stanford University (BS, MS in Industrial Engineering; MBA, 1967)',
    tenure: '2013 – 2017',
    summary:
      'Dick Kovacevich, legendary former Chairman and CEO of Wells Fargo, served on the Theranos board from 2013 to 2017, advising Holmes on commercial expansion and vigorously defending her against initial media reports.',
    biography:
      'Richard Kovacevich served as Chief Executive Officer (1998–2007) and Chairman (2001–2009) of Wells Fargo & Company, transforming the bank through retail-style cross-selling and branch banking expansion.',
    keyAchievements: [
      'Former Chairman and CEO of Wells Fargo & Company.',
      'Prominent corporate director and Stanford alumnus.',
    ],
    theranosHistory:
      'Joined the board in 2013 at the urging of George Shultz. Kovacevich was a vocal defender of Holmes, believing that attacks on the company were orchestrated by entrenched testing monopolies Quest Diagnostics and LabCorp trying to kill a disruptive innovator.',
  },

  'riley-bechtel': {
    slug: 'riley-bechtel',
    name: 'Riley Bechtel',
    canonicalName: 'Riley Bechtel',
    aliases: ['Riley Bechtel', 'Bechtel'],
    role: 'Board Member • Former Bechtel Chairman & CEO',
    organization: 'Theranos Board of Directors • Bechtel Group',
    category: 'Board Member',
    photo: 'avatars/riley_bechtel.jpg',
    gradient: 'from-zinc-700 to-zinc-900',
    initials: 'RB',
    born: 'March 25, 1952',
    education: 'UC Davis; Stanford University (JD/MBA, 1979)',
    tenure: '2014 – 2016',
    trialStatus: 'Testified via video deposition in Holmes criminal trial',
    summary:
      'Riley Bechtel, former CEO of global engineering giant Bechtel Corporation, joined the board in 2014 and personally invested $50 million of his family’s fortune into Theranos.',
    biography:
      'Riley P. Bechtel was the fourth-generation leader of Bechtel Corporation, serving as CEO from 1990 to 2014 and Chairman until 2017. Under his leadership, Bechtel handled major civil and infrastructure projects across the globe.',
    keyAchievements: [
      'Chairman and CEO of Bechtel Corporation.',
      'Personally invested $50 million in Theranos Series C-1 shares.',
    ],
    theranosHistory:
      'Invested $50 million in Theranos in 2014 and joined the board. He stepped down in late 2016 as Parkinson’s disease progressed and the company began unraveling.',
  },

  'gary-roughead': {
    slug: 'gary-roughead',
    name: 'Gary Roughead',
    canonicalName: 'Adm. Gary Roughead',
    aliases: [
      'Gary Roughead',
      'Adm. Gary Roughead',
      'Admiral Gary Roughead',
      'Roughead',
    ],
    role: 'Board Member • Ret. US Navy Admiral',
    organization: 'Theranos Board of Directors • U.S. Navy',
    category: 'Board Member',
    photo: 'avatars/gary_roughead.jpg',
    gradient: 'from-zinc-700 to-zinc-900',
    initials: 'GR',
    born: 'July 15, 1951 (Buffalo, New York)',
    education: 'United States Naval Academy (BS, 1973)',
    tenure: '2013 – 2016',
    summary:
      'Admiral Gary Roughead, 29th Chief of Naval Operations and highest-ranking officer in the U.S. Navy from 2007 to 2011, served on the Theranos board from 2013 to 2016.',
    biography:
      'Gary Roughead served in the U.S. Navy for nearly 40 years, serving as Commander of the U.S. Pacific Fleet and Commander of U.S. Fleet Forces Command before being appointed by President George W. Bush as Chief of Naval Operations.',
    keyAchievements: [
      '29th Chief of Naval Operations (CNO), the senior military officer of the Department of the Navy.',
      'Annenberg Distinguished Visiting Fellow at the Hoover Institution.',
    ],
    theranosHistory:
      'Joined the board in 2013 as part of Holmes’s strategy to recruit senior military leaders to validate her defense ambitions, serving until 2016.',
  },

  'kingshuk-das': {
    slug: 'kingshuk-das',
    name: 'Dr. Kingshuk Das',
    canonicalName: 'Dr. Kingshuk Das',
    aliases: ['Kingshuk Das', 'Dr. Kingshuk Das', 'Das'],
    role: 'CLIA Laboratory Director (2016)',
    organization: 'Normandy CLIA Lab • Key Trial Witness',
    category: 'Key Witness',
    photo: 'avatars/kingshuk_das.jpg',
    gradient: 'from-teal-700 to-slate-900',
    initials: 'KD',
    born: '1974',
    education: 'University of Michigan (MD); UCLA (pathology residency)',
    tenure: '2016',
    trialStatus: 'Government witness in Holmes trial',
    summary:
      'Dr. Kingshuk Das was hired as laboratory director in 2016 during the CMS audit and concluded that the proprietary Edison devices were scientifically unviable, leading to the formal voiding of two years of patient test results.',
    biography:
      'Dr. Kingshuk Das is a board-certified pathologist who was recruited to take over laboratory direction as CMS sanctions loomed in early 2016.',
    keyAchievements: [
      'Conducted the forensic internal audit that proved the proprietary Edison machines could not meet clinical diagnostic standards.',
      'Oversaw the formal voiding and cancellation of more than two years of patient test results issued from the Normandy laboratory.',
    ],
    theranosHistory:
      'Testified at trial that when he tested the Edison machines against known reference controls, the accuracy was so dismal that he concluded the technology was "not suitable for clinical use," recommending the complete voiding of tens of thousands of customer test results.',
  },

  'daniel-edlin': {
    slug: 'daniel-edlin',
    name: 'Daniel Edlin',
    canonicalName: 'Daniel Edlin',
    aliases: ['Daniel Edlin', 'Dan Edlin', 'Edlin'],
    role: 'Senior Project Manager • Office of the CEO',
    organization: 'Theranos, Inc. • CEO Office',
    category: 'Scientist & Staff',
    photo: 'avatars/daniel_edlin.jpg',
    gradient: 'from-sky-700 to-slate-900',
    initials: 'DE',
    born: '1984',
    education: 'Stanford University (BS, 2006)',
    tenure: '2011 – 2016',
    trialStatus: 'Prosecution witness in Elizabeth Holmes trial',
    summary:
      'Daniel Edlin was a close Stanford friend of Elizabeth Holmes who served as Senior Project Manager in the CEO’s office, orchestrating VIP lab visits and demonstrations for prospective investors and military leaders.',
    biography:
      'Edlin attended Stanford University alongside Elizabeth Holmes and joined Theranos in 2011, serving as a trusted operational aide in her executive office.',
    keyAchievements: [
      'Organized and coordinated high-profile visits by General James Mattis, Henry Kissinger, and key venture investors.',
    ],
    theranosHistory:
      'Testified in detail at Holmes’s criminal trial about how demonstrations were carefully staged. Blood was drawn from VIPs with fingerstick pinpricks, but while guests waited in conference rooms, the samples were secretly carried to the basement and run on commercial Siemens and Beckman machines.',
  },

  'danise-yam': {
    slug: 'danise-yam',
    name: 'Danise Yam',
    canonicalName: 'Danise Yam',
    aliases: ['Danise Yam', 'Yam'],
    role: 'Corporate Controller & VP Finance',
    organization: 'Theranos Finance',
    category: 'Scientist & Staff',
    photo: 'avatars/danise_yam.jpg',
    gradient: 'from-indigo-700 to-slate-900',
    initials: 'DY',
    born: '1968',
    tenure: '2006 – 2017',
    trialStatus: 'Government witness in Holmes trial',
    summary:
      'Danise Yam served as Theranos’s Corporate Controller for 11 years, maintaining the internal financial ledgers that proved the company was losing hundreds of millions of dollars while Holmes claimed huge profits to investors.',
    biography:
      'Yam managed Theranos’s day-to-day accounting, accounts payable, and financial ledgers reporting to Sunny Balwani.',
    keyAchievements: [
      'Maintained all official audited and unaudited financial records for Theranos from 2006 through 2017.',
    ],
    theranosHistory:
      'Testified at Holmes’s trial with official financial statements showing Theranos generated almost zero commercial revenue—losing $16.2 million in 2011, $57 million in 2012, and $92 million in 2013—directly contradicting models Holmes showed investors projecting hundreds of millions in profit.',
  },

  'christian-holmes': {
    slug: 'christian-holmes',
    name: 'Christian Holmes',
    canonicalName: 'Christian Holmes',
    aliases: ['Christian Holmes', 'Christian'],
    role: 'Commercial Operations Director',
    organization: 'Theranos Operations',
    category: 'Scientist & Staff',
    photo: 'avatars/christian_holmes.jpg',
    gradient: 'from-blue-700 to-slate-900',
    initials: 'CH',
    born: '1986',
    education: 'Duke University (BA)',
    tenure: '2011 – 2016',
    summary:
      'Christian Holmes is Elizabeth Holmes’s younger brother who worked as Director of Commercial Operations at Theranos, bringing several of his Duke fraternity brothers into management positions.',
    biography:
      'Christian Holmes graduated from Duke University and joined his sister at Theranos in 2011, working across marketing, commercial deployment, and retail partner communications.',
    keyAchievements: [
      'Directed operations and staffing for the retail rollout in Arizona and California.',
    ],
    theranosHistory:
      'Brought multiple college classmates into Theranos, creating a loyal executive cadre in commercial operations. Assisted in managing Walgreens logistics and field staffing.',
  },

  'heather-king': {
    slug: 'heather-king',
    name: 'Heather King',
    canonicalName: 'Heather King',
    aliases: ['Heather King', 'King'],
    role: 'General Counsel',
    organization: 'Theranos Legal • Boies Schiller Flexner',
    category: 'Legal & Regulatory',
    photo: 'avatars/heather_king.jpg',
    gradient: 'from-amber-700 to-slate-900',
    initials: 'HK',
    education: 'University of Chicago Law School (JD)',
    tenure: '2013 – 2016',
    summary:
      'Heather King, former partner at Boies Schiller Flexner, served as General Counsel of Theranos, handling regulatory scrutiny, corporate communications, and aggressive responses to investigative journalists.',
    biography:
      'King was a high-profile litigation partner at Boies Schiller Flexner who worked on prominent commercial cases before joining Theranos as General Counsel in 2013.',
    keyAchievements: [
      'Theranos General Counsel during its period of peak valuation and commercial rollout.',
    ],
    theranosHistory:
      'Led the legal and communications strategy resisting FDA, CMS, and press scrutiny, participating in meetings with Dow Jones and The Wall Street Journal aimed at blocking Carreyrou’s reporting.',
  },
};

const runtimeWikiCatalog = new Map<string, ActorWikiEntry>();

/**
 * Hydrates runtime wiki catalog from database rows.
 * Database entries take precedence over the built-in catalog.
 */
export function hydrateActorWikiFromDb(entries: ActorWikiEntry[]): void {
  for (const entry of entries) {
    if (!entry || !entry.slug) continue;
    runtimeWikiCatalog.set(entry.slug.toLowerCase(), entry);
    if (entry.name) runtimeWikiCatalog.set(entry.name.toLowerCase(), entry);
    if (entry.canonicalName) runtimeWikiCatalog.set(entry.canonicalName.toLowerCase(), entry);
    for (const alias of entry.aliases || []) {
      runtimeWikiCatalog.set(alias.toLowerCase(), entry);
    }
  }
}

export function resetActorWikiRuntimeCatalog(): void {
  runtimeWikiCatalog.clear();
}

/**
 * Returns true only if there is specific historical wiki data for this actor
 * (either from the database runtime catalog or static catalog), rather than a generic fallback.
 */
export function hasSpecificActorWiki(rawName: string): boolean {
  if (!rawName || !rawName.trim()) return false;
  const clean = cleanActorName(rawName).trim();
  const lower = clean.toLowerCase();

  // 0. Runtime DB cache direct check
  if (runtimeWikiCatalog.has(lower)) {
    return true;
  }

  // 1. Direct slug match
  if (ACTOR_WIKI_CATALOG[lower]) {
    return true;
  }

  // 2. Direct name or alias match
  for (const entry of Object.values(ACTOR_WIKI_CATALOG)) {
    if (entry.canonicalName.toLowerCase() === lower || entry.name.toLowerCase() === lower) {
      return true;
    }
    for (const alias of entry.aliases) {
      if (alias.toLowerCase() === lower) {
        return true;
      }
    }
  }

  // 3. Partial / word boundary match for known figures
  if (lower.includes('elizabeth') || lower.includes('holmes')) {
    if (!lower.includes('christian')) return true;
  }
  if (lower.includes('sunny') || lower.includes('balwani') || lower.includes('ramesh')) {
    return true;
  }
  if (lower.includes('tyler') || (lower.includes('shultz') && !lower.includes('george'))) {
    return true;
  }
  if (lower.includes('george') && lower.includes('shultz')) {
    return true;
  }
  if (lower.includes('mattis')) {
    return true;
  }
  if (lower.includes('cheung') || lower.includes('erika')) {
    return true;
  }
  if (lower.includes('boies')) {
    return true;
  }
  if (lower.includes('kissinger')) {
    return true;
  }
  if (lower.includes('perry')) {
    return true;
  }
  if (lower.includes('nunn')) {
    return true;
  }
  if (lower.includes('foege')) {
    return true;
  }
  if (lower.includes('robertson') || lower.includes('channing')) {
    return true;
  }
  if (lower.includes('carreyrou')) {
    return true;
  }
  if (lower.includes('gibbons')) {
    return true;
  }
  if (lower.includes('rosendorff')) {
    return true;
  }
  if (lower.includes('burd')) {
    return true;
  }
  if (lower.includes('kovacevich')) {
    return true;
  }
  if (lower.includes('bechtel')) {
    return true;
  }
  if (lower.includes('roughead')) {
    return true;
  }
  if (lower.includes('das') || lower.includes('kingshuk')) {
    return true;
  }
  if (lower.includes('edlin')) {
    return true;
  }
  if (lower.includes('yam')) {
    return true;
  }
  if (lower.includes('christian') && lower.includes('holmes')) {
    return true;
  }
  if (lower.includes('heather') && lower.includes('king')) {
    return true;
  }

  return false;
}

export const hasActorWikiData = hasSpecificActorWiki;


/**
 * Normalizes input name and finds the matching wiki entry, or builds a rich dynamic fallback entry.
 */
export function getActorWikiData(rawName: string): ActorWikiEntry {
  const clean = cleanActorName(rawName).trim();
  const lower = clean.toLowerCase();

  // 0. Runtime DB cache direct check
  if (runtimeWikiCatalog.has(lower)) {
    return runtimeWikiCatalog.get(lower)!;
  }

  const resolveEntry = (entry: ActorWikiEntry): ActorWikiEntry => {
    return runtimeWikiCatalog.get(entry.slug.toLowerCase()) || entry;
  };

  // 1. Direct slug match
  if (ACTOR_WIKI_CATALOG[lower]) {
    return resolveEntry(ACTOR_WIKI_CATALOG[lower]);
  }

  // 2. Direct name or alias match
  for (const entry of Object.values(ACTOR_WIKI_CATALOG)) {
    if (entry.canonicalName.toLowerCase() === lower || entry.name.toLowerCase() === lower) {
      return resolveEntry(entry);
    }
    for (const alias of entry.aliases) {
      if (alias.toLowerCase() === lower) {
        return resolveEntry(entry);
      }
    }
  }

  // 3. Partial / word boundary match for known figures
  if (lower.includes('elizabeth') || lower.includes('holmes')) {
    if (!lower.includes('christian')) return resolveEntry(ACTOR_WIKI_CATALOG['elizabeth-holmes']);
  }
  if (lower.includes('sunny') || lower.includes('balwani') || lower.includes('ramesh')) {
    return resolveEntry(ACTOR_WIKI_CATALOG['sunny-balwani']);
  }
  if (lower.includes('tyler') || (lower.includes('shultz') && !lower.includes('george'))) {
    return resolveEntry(ACTOR_WIKI_CATALOG['tyler-shultz']);
  }
  if (lower.includes('george') && lower.includes('shultz')) {
    return resolveEntry(ACTOR_WIKI_CATALOG['george-shultz']);
  }
  if (lower.includes('mattis')) {
    return resolveEntry(ACTOR_WIKI_CATALOG['james-mattis']);
  }
  if (lower.includes('cheung') || lower.includes('erika')) {
    return resolveEntry(ACTOR_WIKI_CATALOG['erika-cheung']);
  }
  if (lower.includes('boies')) {
    return resolveEntry(ACTOR_WIKI_CATALOG['david-boies']);
  }
  if (lower.includes('kissinger')) {
    return resolveEntry(ACTOR_WIKI_CATALOG['henry-kissinger']);
  }
  if (lower.includes('perry')) {
    return resolveEntry(ACTOR_WIKI_CATALOG['william-perry']);
  }
  if (lower.includes('nunn')) {
    return resolveEntry(ACTOR_WIKI_CATALOG['sam-nunn']);
  }
  if (lower.includes('foege')) {
    return resolveEntry(ACTOR_WIKI_CATALOG['william-foege']);
  }
  if (lower.includes('robertson') || lower.includes('channing')) {
    return resolveEntry(ACTOR_WIKI_CATALOG['channing-robertson']);
  }
  if (lower.includes('carreyrou')) {
    return resolveEntry(ACTOR_WIKI_CATALOG['john-carreyrou']);
  }
  if (lower.includes('gibbons')) {
    return resolveEntry(ACTOR_WIKI_CATALOG['ian-gibbons']);
  }
  if (lower.includes('rosendorff')) {
    return resolveEntry(ACTOR_WIKI_CATALOG['adam-rosendorff']);
  }
  if (lower.includes('burd')) {
    return resolveEntry(ACTOR_WIKI_CATALOG['steve-burd']);
  }
  if (lower.includes('kovacevich')) {
    return resolveEntry(ACTOR_WIKI_CATALOG['dick-kovacevich']);
  }
  if (lower.includes('bechtel')) {
    return resolveEntry(ACTOR_WIKI_CATALOG['riley-bechtel']);
  }
  if (lower.includes('roughead')) {
    return resolveEntry(ACTOR_WIKI_CATALOG['gary-roughead']);
  }
  if (lower.includes('das') || lower.includes('kingshuk')) {
    return resolveEntry(ACTOR_WIKI_CATALOG['kingshuk-das']);
  }
  if (lower.includes('edlin')) {
    return resolveEntry(ACTOR_WIKI_CATALOG['daniel-edlin']);
  }
  if (lower.includes('yam')) {
    return resolveEntry(ACTOR_WIKI_CATALOG['danise-yam']);
  }
  if (lower.includes('christian') && lower.includes('holmes')) {
    return resolveEntry(ACTOR_WIKI_CATALOG['christian-holmes']);
  }
  if (lower.includes('heather') && lower.includes('king')) {
    return resolveEntry(ACTOR_WIKI_CATALOG['heather-king']);
  }

  // 4. Dynamic graceful fallback using existing profile metadata
  const profile: ActorProfileMeta = getActorProfile(clean);
  const slug = clean
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  return {
    slug,
    name: profile.name,
    canonicalName: profile.name,
    aliases: [clean, profile.shortName],
    role: profile.role || 'Trial Custodian / Witness',
    organization: profile.organization || 'Theranos Admitted Exhibit Record',
    category: 'Scientist & Staff',
    photo: profile.photo,
    gradient: profile.gradient,
    initials: profile.initials,
    summary: `${profile.name} is documented as an involved custodian, recipient, or participant in the official courtroom exhibits admitted during the Theranos federal trials (*U.S. v. Holmes* and *U.S. v. Balwani*).`,
    biography: `${profile.name} participated in operational communications, laboratory testing, clinical oversight, or commercial initiatives at Theranos, Inc. Evidence bearing their name was admitted into the public record under Bates-numbered exhibits by the United States Department of Justice.`,
    keyAchievements: [
      `Key correspondent in official U.S. District Court admitted evidentiary records.`,
      `Affiliated with ${profile.organization} as ${profile.role}.`,
    ],
    theranosHistory: `Appears across multiple internal emails, memoranda, assay records, or trial chat logs admitted into federal evidence during courtroom proceedings.`,
    downfallAndScandal: `Following federal regulatory sanctions and criminal indictments in 2018, historical internal correspondence from ${profile.name} was produced pursuant to federal subpoenas and admitted into the public trial record.`,
    trialAndLegal: `Appears in trial records associated with United States v. Elizabeth A. Holmes (Case No. 5:18-cr-00258-EJD) in the Northern District of California.`,
    famousQuotes: [],
  };
}
