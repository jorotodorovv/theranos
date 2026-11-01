import os, sys, json, hashlib
from pathlib import Path
import psycopg2

env_vars = {}
for line in Path('.env').read_text().splitlines():
    line = line.strip()
    if line and not line.startswith('#') and '=' in line:
        k, v = line.split('=', 1)
        env_vars[k.strip()] = v.strip().strip('"\'')

conn = psycopg2.connect(env_vars['POSTGRES_URL'])
cur = conn.cursor()

# Fetch all spreadsheet cards
cur.execute('''
    SELECT c.id, c.exhibit, c.start_time_utc, c.card_json, cd.detail_json, cs.search_text
    FROM cards c
    LEFT JOIN card_details cd ON cd.card_id = c.id
    LEFT JOIN card_search cs ON cs.card_id = c.id
    WHERE c.exhibit_type = 'spreadsheet'
    ORDER BY c.exhibit, c.id
''')
db_cards = cur.fetchall()
print(f"Loaded {len(db_cards)} spreadsheet cards from DB.")

def generate_summary(card_id, exhibit, card_json, current_quote, current_title):
    # 1. 07753 Attachment 1 (2 cards)
    if exhibit == '07753 Attachment 1':
        if 'Centocor' in current_title or '580,000' in current_quote:
            return "Transmitted via email from Controller Danise Yam to WilmerHale counsel Jeanne Gellman (11/3/2016) regarding pharmaceutical milestone deliverables. The attached schedule (07753 Attachment 1.xlsx) documents Centocor's $580,000 option for clinical trial cartridge production and supply, elected via purchase order dated June 19, 2009."
        elif 'Celgene' in current_title or 'November 2009' in current_quote:
            return "Transmitted via email from Controller Danise Yam to WilmerHale counsel Jeanne Gellman (11/3/2016) regarding pharmaceutical milestone deliverables. The attached schedule (07753 Attachment 1.xlsx) documents the Celgene Revlimid-CLL agreement ($106,500 total), noting model delivery and full customer acceptance completed in November 2009."

    # 2. 07753 Attachment 2 & Trial Exh. 7753 (8 cards each)
    if exhibit in ['07753 Attachment 2', 'Trial Exh. 7753']:
        base = "Transmitted via email from Danise Yam to WilmerHale counsel Jeanne Gellman (11/3/2016) regarding pharmaceutical milestone receipts. The attached ledger (07753 Attachment 2.xlsx) "
        if 'PF001' in current_quote or 'Pfizer' in current_title:
            return base + "confirms receipt of Pfizer's $5,396,356 initial milestone payment on May 17, 2007 (transaction AR070517000020, customer code PF001)."
        elif 'az001' in current_quote or 'AstraZeneca' in current_title:
            return base + "records milestone and expense payments from AstraZeneca UK Limited, including miscellaneous reimbursements of $3,296.98 on July 11, 2008 and $3,592.30 on August 29, 2008 (transaction AR080711000034, account az001)."
        elif 'CEL001' in current_quote or 'Celgene' in current_title:
            if 'model delivery' in current_title.lower() or 'November 2009' in current_quote:
                return "Transmitted via email from Danise Yam to WilmerHale counsel Jeanne Gellman (11/3/2016) regarding milestone deliverables. The attached schedule documents the Celgene Revlimid-CLL contract ($106,500), noting model delivery and acceptance in November 2009."
            return base + "records an ACH credit milestone payment of $704,294 from Celgene Corporation on October 14, 2008 (transaction AR081014000061, account CEL001)."
        elif 'GSK001' in current_quote or 'Smithkline' in current_title:
            return base + "records a milestone contract payment of $1,789,888 from GlaxoSmithKline / Smithkline Beecham on October 20, 2008 (transaction AR081020000067, account GSK001)."
        elif 'CNTO001' in current_quote or 'Centocor' in current_title:
            if 'option' in current_title.lower() or 'June 19 2009' in current_quote:
                return "Transmitted via email from Danise Yam to WilmerHale counsel Jeanne Gellman (11/3/2016) regarding milestone deliverables. The attached schedule documents Centocor's $580,000 option for cartridge production elected via purchase order dated June 19, 2009."
            return base + "records a contract payment of $1,782,475 from Centocor R&D on December 10, 2008 (transaction AR081210000102, account CNTO001)."
        elif 'MY001' in current_quote or 'Mayo Clinic' in current_title:
            return base + "records a contract milestone deposit of $2,869,041 from Mayo Clinic on February 3, 2009 (transaction AR090203000123, account MY001)."
        elif 'SP001' in current_quote or 'Schering' in current_title:
            return base + "records a contract milestone deposit of $4,542,811 from Schering-Plough on May 14, 2009 (transaction AR090514000141, account SP001)."
        elif 'aba001' in current_quote or 'American Burn' in current_title:
            return base + "records contract receipts from the American Burn Association totaling $288,000, including $250,000 in May 2010 and $38,000 on October 17, 2014 (transaction AR141017000002, account aba001)."

    # 3. Trial Exh. 0143 & Trial Exh. 0143 Attachment
    if exhibit == 'Trial Exh. 0143':
        return "Transmitted via email from Elizabeth Holmes to Pfizer executives Dr. Aidan Power and Craig Lipset (10/11/2008) re 'Follow up to our meeting'. Holmes transmits the Theranos Angiogenesis Study Report and clinical patient enrollment schedules, stating: 'In the interest of finishing as quickly as possible, we varied the enrollment schedules of some of our existing and new patients, as you will see in the attached.'"
    if exhibit == 'Trial Exh. 0143 Attachment':
        if 'Tennessee' in current_title or 'TNONC' in current_quote:
            return "Transmitted via email from Elizabeth Holmes to Pfizer executives Dr. Aidan Power and Craig Lipset (10/11/2008) with the Theranos Angiogenesis Study Report. The attached spreadsheet (Trial Exh. 0143 Attachment.xls, sheet 'TNONC_AnalyteData_02Oct08') compiles patient aggregate data and treatment readings for the oncology study conducted with Sarah Cannon Research Institute."
        elif 'Enrollment' in current_title or 'SCP001' in current_quote:
            return "Transmitted via email from Elizabeth Holmes to Pfizer executives Dr. Aidan Power and Craig Lipset (10/11/2008) with the Theranos Angiogenesis Study Report. The attached clinical study workbook tracks 18 oncology patients (SCP001-SCP018) across breast cancer, lung cancer, and adenocarcinoma, logging biomarker readings, blood pressure, and modified enrollment schedules."
        elif 'Monitoring' in current_title or 'timepoints' in current_quote:
            return "Transmitted via email from Elizabeth Holmes to Pfizer executives Dr. Aidan Power and Craig Lipset (10/11/2008) with the Theranos Angiogenesis Study Report. The attached spreadsheet details drug administration schedules and blood draw timepoints (including 10/16/2008 9:00 AM and 5:00 PM intervals) for patient pharmacokinetic monitoring."

    # 4. Trial Exh. 0256
    if exhibit == 'Trial Exh. 0256':
        return "Transmitted via email from Controller Danise Yam to Elizabeth Holmes (1/22/2010) re 'For Tina', transmitting 'Monthly Financial statement Dec 2009_USCIS.xls' and noting: 'This is the adjusted version.' The attached spreadsheet contains financial statements modified for submission to U.S. Citizenship and Immigration Services (USCIS), showing revised balance sheet items, cash reserves, and operating expenses adjusted at executive direction."

    # 5. Trial Exh. 0431
    if exhibit == 'Trial Exh. 0431':
        return "Transmitted via court exhibit email between Brianna B and Danise Yam discussing Sarah Cannon Research Institute patient monitoring data. The attached spreadsheet (Trial Exh. 0431 Attachment to Email.xls) contains sheet 'TNONC_AnalyteData_02Oct08', compiling clinical study analyte measurements, patient visit schedules, and treatment response data."

    # 6. Trial Exh. 0578 Email Attachment
    if exhibit == 'Trial Exh. 0578 Email Attachment':
        return "Transmitted via email from Danise Yam (4/5/2012) distributing Theranos year-end financial schedules. The attached workbook (Trial Exh. 0578 Email Attachment.xlsx) contains Consolidated Balance Sheets and Statements of Operations as of December 31, 2010, detailing $14.1M in cash and cash equivalents, marketable securities, and accounts receivable."

    # 7. Trial Exh. 0792 (2 cards)
    if exhibit == 'Trial Exh. 0792':
        if 'Assessment' in current_title or 'deferred' in current_quote:
            return "Transmitted via email from Danise Yam to Elizabeth Holmes (2/12/2013) analyzing Theranos financials. Yam notes that Theranos holds approximately $98 million in deferred revenue from commercial partners (Safeway and Walgreens) and outlines the accounting criteria and timeline required to begin recognizing portions of this deferred revenue into income."
        else:
            return "Transmitted via email from Danise Yam to Elizabeth Holmes (2/12/2013) with executive financial statements. The attached spreadsheet (Trial Exh. 0792 Page 0005 Attachment.xlsx) details Theranos Consolidated Statements of Operations for Year-to-Date January 31, 2013 and full year 2012, showing operating expenses, cost allocations, and deferred revenue balances."

    # 8. Trial Exh. 10491 (2 cards)
    if exhibit == 'Trial Exh. 10491':
        if 'B12' in current_quote or 'B12' in current_title:
            return "Transmitted via laboratory email tracking assay development status. The attached spreadsheet (Trial Exh. 10491 Attachment.xlsx, sheet 'B12') documents the 3-step sample treatment protocol required for Vitamin B12, noting the critical necessity of an automated releasing agent protocol to reduce manual technician handling."
        else:
            return "Transmitted via laboratory email tracking assay development milestones. The attached spreadsheet (Trial Exh. 10491 Attachment.xlsx, sheet 'Transferrin') records the selection of 3 additional antibody pairs for specificity testing, noting testing is stalled awaiting antibody shipments pending purchase order approvals."

    # 9. Trial Exh. 10497 (18 cards)
    if exhibit == 'Trial Exh. 10497':
        base = "Transmitted via email from Surekha Gangakhedkar to Elizabeth Holmes (3/23/2011) re 'Assay Timelines' attaching 'Assay progress.xlsx'. "
        if 'TSH Tray QC Failures' in current_title or 'Tray QC for tips' in current_quote:
            return base + "Sheet 'TSH' records critical quality failures: 'Tray QC for tips coated fails 3 successive runs - troubleshoot reagents', halting Edison assay screening."
        elif 'Troponin T' in current_title or ('CTnT' in card_id or 'Troponin' in current_quote):
            return base + "Sheet 'CTnT' records complete development blockage: 'No reagents in-house', preventing planned antibody screening curves for cardiac troponin."
        elif 'Cartridge Stability' in current_title or 'ACE-011' in current_quote:
            return base + "Sheet 'QC' documents the ACE-011 Cartridge Stability Study at Time Point = Week 24, evaluating antibody degradation and tip binding longevity."
        elif 'IL-10' in current_title or 'IL-10' in current_quote:
            return base + "Sheet 'IL-10' details microtiter plate screening steps: 19 antibody conjugations, coating 21 plates, and running 21 assay plates to identify viable antibody pairs."
        elif 'Ferritin' in current_title or 'Ferritin' in current_quote:
            return base + "Sheet 'Ferritin' details comparative testing: running 20 clinical patient blood samples on commercial Alpco ELISA Ferritin kits to establish baseline correlation."
        elif 'Total PSA' in current_title or 'PSA' in current_quote:
            return base + "Sheet 'PSA' summarizes antibody screening experiments and 4-point calibration curves evaluating sensitivity and dynamic range for prostate-specific antigen."
        elif 'TSH Edison Screening' in current_title or 'Screen best 4 pairs' in current_quote:
            return base + "Sheet 'TSH' details testing on Edison hardware: screening the top 4 antibody pairs for thyroid stimulating hormone alongside simultaneous cross-reactivity testing."
        elif 'TSH Literature' in current_title or 'Literature review' in current_quote:
            return base + "Sheet 'TSH' logs initial development: literature review and research on thyroid stimulating hormone physiological ranges, assay formats, and clinical disease markers."
        elif 'LH Assay Training Set' in current_title or 'LH' in current_title:
            return base + "Sheet 'LH' records clinical validation testing: running a training set of 30 clinical samples across the physiological range to evaluate assay correlation against reference lab methods."
        elif 'LH Assay Stability' in current_title or 'DAB stability' in current_quote:
            return base + "Sheet 'LH' records stability testing: evaluating DAB reagent stability with a 4-point standard curve at 4°C and room temperature over 24 weeks on microtiter plates."
        elif 'Vitamin D Research' in current_title or 'Vitamin D' in current_title:
            return base + "Sheet '25-OH-Vit D' records assay development roadblocks, noting lack of ordered reagents, chemistry planning for capture surfaces, and preliminary microtiter plate antibody screens."
        elif 'Thyroid Stim Hormone Reagents' in current_title or 'Reagents ordered' in current_quote:
            return base + "Sheet 'TSH' logs supply chain dependencies, recording initial ordering of specialized reagents for thyroid stimulating hormone development."
        elif 'Assay Reagents Transferred' in current_title or 'transferred on 2/10/11' in current_quote:
            return base + "Sheet 'Assay list' tracks laboratory logistics, documenting the transfer of validated assay reagents to the Edison development team on February 10, 2011."
        elif 'Assay Reagents Ordered' in current_title or 'most reagents ordered' in current_quote:
            return base + "Sheet 'Assay list' summarizes reagent procurement, noting most primary reagents ordered while multiple key assay components remain pending."
        elif 'Not In-House' in current_title or 'No reagents in-house' in current_quote:
            return base + "Sheet 'Assay list' highlights critical development roadblocks: key antibody pairs and reagents not in-house, delaying planned assay validation runs."
        else:
            return base + f"Attached workbook tracks assay milestones and development roadblocks across clinical chemistry and immunoassay panels: '{current_quote}'."

    # 10. Trial Exh. 10678
    if exhibit == 'Trial Exh. 10678':
        return "Transmitted via email regarding executive compensation and equity grants. The attached spreadsheet (Trial Exh. 10678 Attachment.xlsx) details Theranos employee salary structures, option grants, vesting schedules, and department headcount budget projections."

    # 11. Trial Exh. 10692
    if exhibit == 'Trial Exh. 10692':
        return "Transmitted via email from Danise Yam (7/19/2016) regarding capitalization and stock options. The attached spreadsheet (Trial Exh. 10692 Attachment.xlsx) details Theranos stock option ledger records, employee share exercises, and fully diluted equity ownership schedules."

    # 12. Trial Exh. 12052 (2 cards)
    if exhibit == 'Trial Exh. 12052':
        if 'Final' in current_title or 'Assump' in current_quote or 'Option pricing' in current_quote:
            return "Forensic financial valuation model for Theranos (Calendar Year 2008) produced in native Excel format (Trial Exh. 12052 Attachment1.xls). Sheet 'Assump' establishes baseline metrics including revenue drivers, cost of goods sold, operating expenses, and option pricing valuation parameters."
        else:
            return "Theranos financial forecast model (Trial Exh. 12052 Attachment1.xls) produced in native format. Sheet 'IS' models projected monthly statements of income, gross profit margins, and revenue growth scenarios across pharmaceutical and clinical trial service agreements for 2007-2008."

    # 13. Trial Exh. 13720A
    if exhibit == 'Trial Exh. 13720A':
        return "Financial projection and partnership model produced in native Excel format (Trial Exh. 13720A Spreadsheet.xlsx) provided to investor Partner Fund Management (PFM). Sheets 'Macro Assumptions' and 'Proforma IncomeStmt' model Walgreens nationwide rollout across 8,800 pharmacies, device installation costs of $70,000/unit in 2014 ($50,000 in 2015), and aggressive multi-year revenue projections."

    # 14. Trial Exh. 13768 (6 cards)
    if exhibit == 'Trial Exh. 13768':
        base = "Transmitted via email between laboratory scientists (Surekha Gangakhedkar, Daniel Young, Sharada Sivaraman) discussing internal assay calibration runs and quality control failures. "
        if 'Vitamin D' in current_title or 'Vitamin D' in current_quote:
            return base + "The attached spreadsheet (Trial Exh. 13768 Attachment.xlsx, sheet 'Vitamin D') documents calibration curves and modulation, noting: 'The CVs and modulation are much better than the last calibration in 6-29-13'."
        elif 'tPSA' in current_title or 'PSA' in current_title:
            return base + "The attached spreadsheet (Trial Exh. 13768 Attachment.xlsx, sheet 'tPSA') details male health calibration curves on 7/9/2013, requiring re-runs of calibrators 1 and 6 due to poor curve fit compared to historical April 2013 benchmarks."
        elif 'TSH' in current_title or 'TSH' in current_title:
            return base + "The attached spreadsheet (Trial Exh. 13768 Attachment.xlsx, sheet 'TSH') records calibration runs from 7/10/2013, noting that calibration required repeated re-runs of calibrators 2 and 4 to achieve acceptable curve fitting."
        else:
            return base + f"The attached spreadsheet tracks calibration parameters, coefficient of variation (CV) metrics, and required calibrator re-runs: '{current_quote}'."

    # 15. Trial Exh. 13769
    if exhibit == 'Trial Exh. 13769':
        return "Transmitted via extensive laboratory email thread from Surekha Gangakhedkar detailing assay development milestones and technical hurdles. The attached spreadsheet (Trial Exh. 13769 Attachment.xls) tracks chemistry development protocols, antibody pairings, and Edison platform validation runs across the clinical test menu."

    # 16. Trial Exh. 13905
    if exhibit == 'Trial Exh. 13905':
        return "Transmitted via email discussing laboratory assay validation runs. The attached spreadsheet (Trial Exh. 13905 Attachment.xlsx) contains 11 worksheets of validation data, comparing Theranos Edison platform readings against predicate laboratory analyzers across clinical chemistry panels."

    # 17. Trial Exh. 1548
    if exhibit == 'Trial Exh. 1548':
        return "Transmitted via email coordinating retail site rollouts for Walgreens Wellness Centers. The attached spreadsheet (Trial Exh. 1548 Attachment.xlsx) tracks laboratory instrument serial numbers, site installation schedules, and hardware deployment milestones."

    # 18. Trial Exh. 1556
    if exhibit == 'Trial Exh. 1556':
        return "Transmitted via email discussing laboratory proficiency testing. The attached spreadsheet (Trial Exh. 1556 Attachment.xlsx) compiles quality control metrics, daily run standard deviations, and sample rerun frequencies across commercial test offerings."

    # 19. Trial Exh. 1617
    if exhibit == 'Trial Exh. 1617':
        return "Transmitted via email tracking cartridge manufacturing inventory. The attached spreadsheet (Trial Exh. 1617 Attachment.xlsx) details consumable cartridge component stockpiles, reagent tip counts, and supply depletion rates for clinical operations."

    # 20. Trial Exh. 1901
    if exhibit == 'Trial Exh. 1901':
        return "Transmitted via email from Danise Yam to Mark K (8/18/2014) transmitting financial audit workpapers. The attached workbook (Trial Exh. 1901 Attachment to Email.xlsx) contains 8 worksheets detailing Theranos general ledger accounts, trial balances, and operating expense reconciliations."

    # 21. Trial Exh. 4093 (3 cards)
    if exhibit == 'Trial Exh. 4093':
        base = "Forensic financial model (Trial Exh. 4093 Spreadsheet.xlsx) prepared for investor Partner Fund Management (PFM) for its $75M investment at an implied $20.3B valuation. "
        if 'Projections' in current_title or 'hundreds of millions' in current_quote:
            return base + "Sheet 'PFM Rev Model-Bottoms Up' represents that Walgreens invested hundreds of millions of dollars in Theranos infrastructure and would invest hundreds of millions more in 2014-2015."
        elif 'Safeway' in current_title or 'Safeway' in current_quote:
            return base + "Sheet 'PFM Rev Model-Bottoms Up' asserts that Safeway had already built out Theranos Wellness Centers at over 960+ Safeway pharmacies nationwide with an investment of approximately $400 million."
        elif 'Patent' in current_title or 'Intellectual Property' in current_title:
            return base + "Model notes assert that Theranos holds hundreds of patents on file with key patents issued, and represents that none of Theranos' patents have ever been rejected or challenged."

    # 22. Trial Exh. 4176 (2 cards)
    if exhibit == 'Trial Exh. 4176':
        if 'Statements' in current_title or 'Operations' in current_title or '3-Ops' in current_quote:
            return "Audited financial statements for Theranos, Inc. and Subsidiary produced in native Excel format (Trial Exh. 4176 / 4176 Spreadsheet TB 123113.xlsx). Sheet '3-Ops' reveals actual revenue was $0 in 2012 and $0 in 2013 ($518K in 2011, $1.4M in 2010), while 2013 operating expenses totaled $92.0M ($66.7M R&D, $25.3M G&A), contradicting hundreds of millions in projected revenues represented to investors."
        else:
            return "Audited year-end general ledger trial balance produced in native format (Trial Exh. 4176 / 4176 Spreadsheet TB 123113.xlsx). Sheet 'TB consol' details account-level trial balances as of December 31, 2013 (generated August 8, 2014), recording accumulated deficit, cash disbursements, and zero operational commercial revenues."

    # 23. Trial Exh. 5106 (4 cards)
    if exhibit == 'Trial Exh. 5106':
        base = "Transmitted via email distributing partner contract milestone schedules and revenue models. "
        return base + f"The attached spreadsheet (Trial Exh. 5106 Email Attachment (excel).xlsx) models revenue recognition schedules and milestone payment milestones across commercial contracts: '{current_quote}'."

    # 24. Trial Exh. 5127
    if exhibit == 'Trial Exh. 5127':
        return "Transmitted via email from finance management discussing capitalization structure. The attached spreadsheet (Trial Exh. 5127 Native.xlsx) provides the comprehensive Theranos cap table across 2 worksheets, detailing common stock, Series A through C-1 preferred shares, option pools, and investor ownership stakes."

    # 25. Trial Exh. 5172 (3 cards)
    if exhibit == 'Trial Exh. 5172':
        base = "Theranos treasury cash ledger (Trial Exh. 5172 Theranos Cash Balance.xlsx) produced in native format. "
        if '2015' in current_title or '123115' in current_quote:
            return base + "Sheet 'Actual bank balance @ 123115' documents company-wide cash of $433,681,605.49 across 4 institutions: Fidelity ($232.3M), Morgan Stanley ($188.0M), Wells Fargo ($12.8M), and Comerica ($634K)."
        elif 'Burn Rate' in current_title or '061316' in current_quote:
            return base + "Sheet 'Actual balance @ 061316' records total cash dropping to $337,677,717.72 by June 13, 2016 (Fidelity $173.3M, Morgan Stanley $158.5M, Wells Fargo $5.3M, Comerica $476K), revealing a staggering net cash burn of $96,003,887.77 in just 5.5 months."
        else:
            return base + "Sheet 'Summary' reconciles weekly cash movements, showing that between December 31, 2015 and June 13, 2016, liquid reserves depleted by $96,003,887.77, leaving $337.68M remaining as regulatory scrutiny and lab sanctions escalated."

    # 26. Trial Exh. 5206 & 5206 Attachment (1 card each)
    if exhibit in ['Trial Exh. 5206', 'Trial Exh. 5206 Attachment']:
        return "Transmitted via email from Danise Yam to Elizabeth Holmes (4/7/2015) transmitting the master monthly financial forecast. The attached workbook (Trial Exh. 5206 Email Attachment.xlsm) contains 97 worksheets modeling company-wide departmental expenditures, headcounts, lab operational costs, and multi-year revenue projections."

    # 27. Trial Exh. 5219 (16 cards)
    if exhibit == 'Trial Exh. 5219':
        base = "Transmitted via email from Danise Yam to KPMG auditor Ksenia Lyubochkina (8/29/2015) re Question Log. "
        if 'Restricted Cash' in current_title or 'JLR07083100003' in current_quote:
            return base + "The attached journal entry schedule (JLR07083100003) records $5.0M restricted cash held at Morgan Stanley under letter of credit for facility leases."
        elif 'AstraZeneca' in current_quote or '6 patients' in current_quote:
            return base + "The attached accounting schedule explains: 'The contract originally called for 25 patients. However, this number was subsequently reduced to 6 patients at the request of customer. So, revenue is recognized over 6 patient ratably as each one is completed.'"
        elif 'Celgene' in current_quote or 'analysis on all samples' in current_quote:
            return base + "The attached revenue schedule clarifies that for Celgene Revlimid-CLL, revenue was recognized in full upon completion of sample analysis and submission of the final study report."
        elif 'Centocor' in current_quote or 'SOW2' in current_quote or '36 months' in current_quote:
            return base + "The attached schedule documents Centocor SOW2 model completion in September 2009, with revenue amortized ratably over a 36-month period."
        elif 'Credit Card' in current_title or 'CC Allocation' in current_quote or 'Sunny B' in current_quote:
            return base + "The attached journal vouchers document corporate credit card expense allocations across executive officers Elizabeth Holmes, Sunny Balwani, and Marc Thibonnier."
        elif 'Report Sent to Customer' in current_title or 'Report was sent' in current_quote:
            return base + f"The attached revenue recognition tracking schedule records client deliverable transmission dates and revenue recognition milestones: '{current_quote}'."
        elif 'Dosage Model Development' in current_title or 'Dosage model' in current_quote:
            return base + "The attached schedule records completion of the pharmaceutical dosage model in October 2009 for milestone revenue recognition."
        elif 'Historical Journal Entry' in current_title:
            return base + f"The attached general ledger schedule details historical journal entries and reversing accruals for audit verification: '{current_quote}'."
        else:
            return base + f"The attached audit workpaper clarifies pharmaceutical revenue recognition and ledger entries: '{current_quote}'."

    # 28. Trial Exh. 5338
    if exhibit == 'Trial Exh. 5338':
        return "Transmitted via email regarding laboratory assay validation protocols. The attached spreadsheet (Trial Exh. 5338 Email Attachment (Excel).xlsx) contains 7 worksheets detailing Theranos 3.0 free T4 (fT4) validation experiments, calibrator lot numbers, and required reagent formulations."

    # 29. Trial Exh. 7202 (3 cards)
    if exhibit == 'Trial Exh. 7202':
        base = "Transmitted via email from assay development team documenting technical hurdles. "
        if 'cTnT' in current_quote or 'Troponin' in current_title:
            return base + "The attached spreadsheet (Trial Exh. 7202 Attachment.xlsx) notes for cardiac Troponin T (cTnT): 'Re-screening to finalize antibody pair that will respond to clinicals, response seen with calibrators but no response to clinical samples.'"
        elif 'HbA1c' in current_quote or 'HbA1c' in current_title:
            return base + "The attached spreadsheet (Trial Exh. 7202 Attachment.xlsx) details failure of the HbA1c diabetes assay due to reagent formulation mismatches, excessive background signal, poor sensitivity, and lack of clinical correlation."
        else:
            return base + "The attached spreadsheet (Trial Exh. 7202 Attachment.xlsx) details extensive sample extraction buffer optimizations, noting that despite good calibrator responses in depleted serum, multiple assays showed poor clinical correlation in patient blood."

    # 30. Trial Exh. 7222
    if exhibit == 'Trial Exh. 7222':
        return "Transmitted via email from Daniel Young distributing master assay development timelines. The attached spreadsheet (Trial Exh. 7222 Attachment.xlsx) tracks completion status across blood, plasma, urine, and fecal matrix tests, documenting recurring development delays and milestone slippages."

    # 31. Trial Exh. 7230
    if exhibit == 'Trial Exh. 7230':
        return "Transmitted via email from Daniel Young to Elizabeth Holmes and Sunny Balwani (2/16/2012) re 'Follow up on data for CMS'. Young notes: 'The updates to the CMS CPT list are attached. The compiled list actually also includes CPTs that came from customer requests.' The attached spreadsheet (Trial Exh. 07230 Attachment.xlsx) catalogues the comprehensive menu of CPT codes and laboratory panels submitted for CMS regulatory compliance."

    # 32. Trial Exh. 7272
    if exhibit == 'Trial Exh. 7272':
        return "Transmitted via email from Tim Kemp to Sunny Balwani, Daniel Young, and Elizabeth Holmes (1/21/2013) re 'Possible minilab clusters in 3200'. Kemp analyzes Minilab electrical and thermal loads, concluding that clustering devices in building 3200 requires massive HVAC remediation due to severe heat dissipation and power consumption."

    # 33. Trial Exh. 7297 (3 cards)
    if exhibit == 'Trial Exh. 7297':
        base = "Transmitted via email from Surekha Gangakhedkar to Elizabeth Holmes (6/28/2013) re 'ELISA update'. "
        if 'BNP' in current_title or 'BNP' in current_quote:
            return base + "Attached workbook (Trial Exh. 7297 Attachment.xlsx) sheet 'Progress' notes that BNP (B-type natriuretic peptide) was moved to a higher development priority on 6/17/2012 for cardiovascular panel testing."
        elif 'Ehrlichia' in current_title or 'Ehrlichia' in current_quote:
            return base + "Attached workbook sheet 'Progress' documents scientific warnings regarding Ehrlichia testing, noting an email sent to Daniel Young warning that ELISA has low clinical utility and that the CDC recommends IFA, Cytometry, or PCR instead."
        else:
            return base + "Attached workbook sheet 'Progress' records development assignment dates (including 8/29/2012) and milestones across ELISA antibody conjugation and binder validation queues."

    # 34. Trial Exh. 7314
    if exhibit == 'Trial Exh. 7314':
        return "Transmitted via email from Daniel Young to Elizabeth Holmes and Sunny Balwani (8/19/2013) re 'test launch list' for the Walgreens rollout. The attached spreadsheet (Trial Exh. 7314 Attachment.xlsx, sheet 'Sheet1') maps the launch test menu across platforms, revealing that only a small minority of tests ran on proprietary Edison devices while the overwhelming majority were assigned to commercial third-party instruments (Advia SMS, Siemens, and M1000)."

    # 35. Trial Exh. 7315
    if exhibit == 'Trial Exh. 7315':
        return "Transmitted via laboratory email thread managing the assay development pipeline. The attached spreadsheet (Trial Exh. 7315 Attachment.xlsx) catalogues 85 assays under active development across respiratory, STD, hospital-acquired infection (HAI), and tropical disease panels, tracking assigned Theranos IDs and projected completion milestones."

    # 36. Trial Exh. 7338 (2 cards)
    if exhibit == 'Trial Exh. 7338':
        base = "Transmitted via email from Max Fosque to Daniel Young and Nicholas Menchel (10/21/2013) re 'Clia testing'. "
        if 'Manual' in current_title or 'manually entered' in current_quote:
            return base + "The attached log (Trial Exh. 7338 Attachment.xlsx) contains the critical admission regarding patient test reports: 'A1c and Lipid panel; the data for Lipid panel is not available in LIS and it was manually entered by Max; copy of report in J-drive.'"
        else:
            return base + "The attached lab error log (Trial Exh. 7338 Attachment.xlsx, sheet 'WAGFS') records clinical reporting failures for Walgreens patients: 'No MCH, MCHC, A1C; Matt confirmed on abnormals, no MCH, MCHC, and A1C, patient is a repeat.'"

    # Default fallback
    return f"Admitted spreadsheet exhibit ({exhibit}) with forensic data: '{current_quote}'."

# Test generation on all cards
updated_cards = []
for cid, exh, ts, cjson_raw, djson_raw, stext in db_cards:
    cjson = json.loads(cjson_raw)
    current_quote = cjson.get('anchor_quote') or ''
    current_title = cjson.get('title') or ''
    new_quote = generate_summary(cid, exh, cjson, current_quote, current_title)
    updated_cards.append({
        'id': cid,
        'exhibit': exh,
        'title': current_title,
        'old_quote': current_quote,
        'new_quote': new_quote
    })

print(f"\nGenerated summaries for {len(updated_cards)} cards.")
for c in updated_cards[:10]:
    print(f"\n--- [{c['exhibit']}] {c['title']} ---")
    print(f"OLD: {c['old_quote']}")
    print(f"NEW: {c['new_quote']}")

print("\n--- Applying updates to Neon PostgreSQL Database ---")
try:
    cur.execute("BEGIN;")
    updated_count = 0
    
    for cid, exh, ts, cjson_raw, djson_raw, stext in db_cards:
        cjson = json.loads(cjson_raw)
        current_quote = cjson.get('anchor_quote') or ''
        current_title = cjson.get('title') or ''
        new_quote = generate_summary(cid, exh, cjson, current_quote, current_title)
        
        # 1. Update card_json
        cjson['anchor_quote'] = new_quote
        if 'messages' in cjson and isinstance(cjson['messages'], list) and len(cjson['messages']) > 0:
            cjson['messages'][0]['text'] = new_quote
        new_cjson_str = json.dumps(cjson)
        
        # 2. Update card_details
        djson = json.loads(djson_raw) if djson_raw else {}
        djson['summary'] = new_quote
        djson['text'] = new_quote
        djson['body'] = new_quote
        new_djson_str = json.dumps(djson)
        
        # 3. Update card_search
        search_text = stext or ''
        if new_quote.lower() not in search_text.lower():
            search_text = f"{search_text}\n{new_quote}"
        
        # 4. Compute hash
        hash_payload = f"{new_cjson_str}\n{new_djson_str}\n{search_text}\n{exh}\nspreadsheet"
        new_hash = hashlib.sha1(hash_payload.encode('utf-8')).hexdigest()
        
        # Execute updates
        cur.execute('''
            UPDATE cards
            SET card_json = %s, hash = %s
            WHERE id = %s
        ''', (new_cjson_str, new_hash, cid))
        
        cur.execute('''
            INSERT INTO card_details (card_id, detail_json)
            VALUES (%s, %s)
            ON CONFLICT (card_id) DO UPDATE SET detail_json = EXCLUDED.detail_json
        ''', (cid, new_djson_str))
        
        cur.execute('''
            INSERT INTO card_search (card_id, search_text)
            VALUES (%s, %s)
            ON CONFLICT (card_id) DO UPDATE SET search_text = EXCLUDED.search_text
        ''', (cid, search_text))
        
        updated_count += 1

    conn.commit()
    print(f"✓ Successfully committed updates for {updated_count} spreadsheet cards in Neon database!")

except Exception as e:
    conn.rollback()
    print(f"Error updating database: {e}")
    sys.exit(1)
finally:
    cur.close()
    conn.close()
