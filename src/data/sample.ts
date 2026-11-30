import type { CaseDocument, CaseRecord, DocKind, Facts } from '@/types';
import { CASE_TYPE_META } from '@/data/policies';
import { addDays, addHours, daysAgo, stableHash } from '@/lib/utils';

function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 42);
}

function doc(
  caseRef: string,
  name: string,
  kind: DocKind,
  sizeKb: number,
  text: string,
  uploadedDaysAgo: number,
): CaseDocument {
  const pageCount = Math.max(1, Math.ceil(text.split(/\r?\n/).length / 28));
  return {
    id: `doc-${slug(caseRef)}-${slug(name)}`,
    name,
    kind,
    sizeKb,
    uploadedAt: daysAgo(uploadedDaysAgo, 3),
    text,
    pageCount,
    parseStatus: text.trim() ? 'parsed' : 'empty',
    checksum: stableHash(text).slice(0, 12),
  };
}

function base(
  partial: Pick<
    CaseRecord,
    | 'id'
    | 'ref'
    | 'title'
    | 'type'
    | 'department'
    | 'applicant'
    | 'description'
    | 'priority'
    | 'status'
    | 'jurisdiction'
    | 'channel'
    | 'tags'
    | 'declaredFacts'
    | 'documents'
    | 'policyCodes'
    | 'createdAt'
    | 'submittedAt'
    | 'dueAt'
  > &
    Partial<Pick<CaseRecord, 'slaHours' | 'processingHoursBaseline' | 'lastActivityAt'>>,
): CaseRecord {
  return {
    origin: 'sample',
    slaHours: 72,
    lastActivityAt: partial.submittedAt,
    ...partial,
  };
}

const meta = (type: CaseRecord['type']) => CASE_TYPE_META[type];

export const SAMPLE_CASES: CaseRecord[] = [
  // ── Flagship pending case ─────────────────────────────────────────────────
  base({
    id: 'case-0142',
    ref: 'AG-2026-0142',
    title: 'Trade licence renewal — Sundara Foods Pvt Ltd',
    type: 'permit',
    department: meta('permit').department,
    applicant: {
      name: 'Sundara Foods Pvt Ltd',
      entityType: 'company',
      contact: 'compliance@sundarafoods.example.in',
      location: 'Indiranagar, Bengaluru',
    },
    description:
      'Renewal of a food-service trade licence for a 1,450 sq ft restaurant. The applicant has submitted fire safety, sanitation, GST and audited turnover records. Prior licence expired on 31 Oct 2026.',
    priority: 'high',
    status: 'awaiting_review',
    createdAt: daysAgo(4, 6),
    submittedAt: daysAgo(3, 20),
    dueAt: addDays(2),
    jurisdiction: 'BBMP East Zone · Ward 80',
    channel: 'Online single-window portal',
    tags: [
      { label: 'Fire clearance', tone: 'amber' },
      { label: 'Address mismatch', tone: 'rose' },
      { label: 'Renewal', tone: 'blue' },
    ],
    policyCodes: ['AG-PER-004', 'AG-DOC-003'],
    declaredFacts: {
      applicant_name: 'Sundara Foods Pvt Ltd',
      premises_address: 'No. 42, 3rd Cross, Indiranagar, Bengaluru 560038',
      gst_address: 'No. 42, 3rd Cross, Indiranagar, Bengaluru 560038',
      zoning_class: 'Commercial',
      premises_area_sqft: 1450,
      annual_turnover: 12400000,
      fee_paid: true,
      ownership_proof: true,
      identity_verified: true,
      signature_present: true,
      name_match: true,
      address_match: true,
      id_valid: true,
    },
    documents: [
      doc(
        'AG-2026-0142',
        'trade-licence-application.pdf',
        'pdf',
        284,
        `APPLICATION FOR RENEWAL OF TRADE LICENCE
Form TL-7 · Municipal Licensing Authority
Application No: TL/2026/0142
Applicant Name: Sundara Foods Pvt Ltd
Premises Address: No. 42, 3rd Cross, Indiranagar, Bengaluru 560038
GST Address: No. 42, 3rd Cross, Indiranagar, Bengaluru 560038
Zoning Class: Commercial
Premises Area (sqft): 1450
Annual Turnover (INR): 12,400,000
Fee Paid: Yes
Ownership Proof: Yes
Identity Verified: Yes
ID Valid: Yes
Signature Present: Yes
Name Match: Yes
Address Match: Yes
Declaration Date: 2026-11-18`,
        3,
      ),
      doc(
        'AG-2026-0142',
        'fire-safety-noc.pdf',
        'pdf',
        162,
        `FIRE SAFETY NO OBJECTION CERTIFICATE
Issuing Authority: Karnataka State Fire and Emergency Services
Certificate No: FSE/2024/8871
Applicant Name: Sundara Foods Pvt Ltd
Premises Address: No. 42, 3rd Cross, Indiranagar, Bengaluru 560038
Fire NOC Expiry: 2025-11-30
Occupancy Type: Restaurant, ground floor
Inspection Note: Annual renewal inspection pending since December 2025.`,
        3,
      ),
      doc(
        'AG-2026-0142',
        'gst-registration-certificate.pdf',
        'pdf',
        121,
        `GOODS AND SERVICES TAX REGISTRATION CERTIFICATE
GSTIN: 29AABCS1429P1ZK
Legal Name: Sundara Foods Private Limited
GST Address: No. 47, 80 Feet Road, Koramangala, Bengaluru 560034
Registration Date: 2019-04-01
GST Status: Active
GST Valid: Yes
Name Match: Yes
Address Match: No`,
        2,
      ),
      doc(
        'AG-2026-0142',
        'sanitation-certificate.pdf',
        'pdf',
        98,
        `MUNICIPAL HEALTH SANITATION CERTIFICATE
Certificate No: BBMP/SAN/2026/3391
Applicant Name: Sundara Foods Pvt Ltd
Premises Address: No. 42, 3rd Cross, Indiranagar, Bengaluru 560038
Sanitation Cert Expiry: 2027-03-31
Inspection Result: Satisfactory
Inspected By: Health Inspector, Ward 80`,
        2,
      ),
      doc(
        'AG-2026-0142',
        'audited-accounts-fy26.pdf',
        'pdf',
        318,
        `AUDITED STATEMENT OF ACCOUNTS — EXTRACT
Financial Year: 2025-26
Legal Name: Sundara Foods Pvt Ltd
Annual Turnover (INR): 9,800,000
Auditor: Rao & Associates, Chartered Accountants
Audit Opinion: Unqualified
Signed By: K. Rao, Chartered Accountant`,
        2,
      ),
    ],
  }),

  // ── Approved benefits case ────────────────────────────────────────────────
  base({
    id: 'case-0141',
    ref: 'AG-2026-0141',
    title: 'Disability pension eligibility — Meera Krishnan',
    type: 'benefits',
    department: meta('benefits').department,
    applicant: {
      name: 'Meera Krishnan',
      entityType: 'individual',
      contact: 'meera.k@example.in',
      location: 'Mysuru, Karnataka',
    },
    description:
      'First-time application for State disability pension. Applicant submits a 60% benchmark disability certificate, household income certificate and Aadhaar-seeded bank verification.',
    priority: 'medium',
    status: 'approved',
    createdAt: daysAgo(3, 4),
    submittedAt: daysAgo(2, 22),
    dueAt: addDays(4),
    jurisdiction: 'Mysuru Urban · South Taluk',
    channel: 'Benefit portal',
    tags: [
      { label: 'Income verified', tone: 'emerald' },
      { label: 'No duplicate', tone: 'blue' },
    ],
    policyCodes: ['AG-BEN-012', 'AG-DOC-003'],
    declaredFacts: {
      applicant_name: 'Meera Krishnan',
      premises_address: '14, Lake View Colony, Mysuru 570001',
      annual_income: 168000,
      disability_percentage: 60,
      residency_years: 8,
      bank_verified: true,
      aadhaar_verified: true,
      benefit_already_active: false,
      name_match: true,
      address_match: true,
      id_valid: true,
      signature_present: true,
    },
    documents: [
      doc(
        'AG-2026-0141',
        'pension-application-form.pdf',
        'pdf',
        144,
        `APPLICATION FOR DISABILITY PENSION
Scheme: State Disability Pension (SDP-2026)
Applicant Name: Meera Krishnan
Premises Address: 14, Lake View Colony, Mysuru 570001
Annual Income (INR): 168,000
Disability Percentage: 60
Residency Years: 8
Bank Verified: Yes
Aadhaar Verified: Yes
Benefit Already Active: No
Name Match: Yes
Address Match: Yes
ID Valid: Yes
Signature Present: Yes`,
        2,
      ),
      doc(
        'AG-2026-0141',
        'income-certificate.pdf',
        'pdf',
        66,
        `INCOME CERTIFICATE
Issued By: Tahsildar, Mysuru South
Applicant Name: Meera Krishnan
Premises Address: 14, Lake View Colony, Mysuru 570001
Annual Income (INR): 168,000
Certificate Valid Till: 2027-03-31`,
        2,
      ),
      doc(
        'AG-2026-0141',
        'disability-certificate.pdf',
        'pdf',
        92,
        `DISABILITY CERTIFICATE
Issuing Hospital: Mysuru District Hospital
Applicant Name: Meera Krishnan
Disability Percentage: 60
Certificate Type: Benchmark disability
Valid Till: 2029-08-14`,
        2,
      ),
      doc(
        'AG-2026-0141',
        'bank-verification-slip.pdf',
        'pdf',
        41,
        `AADHAAR SEEDED BANK ACCOUNT VERIFICATION
Applicant Name: Meera Krishnan
Bank Verified: Yes
Account Status: Active
Benefit Already Active: No
Verified By: Direct Benefit Transfer Cell`,
        1,
      ),
    ],
    processingHoursBaseline: 21.4,
  }),

  // ── Escalated compliance case ─────────────────────────────────────────────
  base({
    id: 'case-0139',
    ref: 'AG-2026-0139',
    title: 'Industrial effluent compliance — Nova Polymers',
    type: 'compliance',
    department: meta('compliance').department,
    applicant: {
      name: 'Nova Polymers Pvt Ltd',
      entityType: 'company',
      contact: 'ehs@novapolymers.example.in',
      location: 'Peenya Industrial Area, Bengaluru',
    },
    description:
      'Routine effluent monitoring review for a polymer manufacturing unit. Two monitoring reports conflict and the consent to operate lapsed on 31 Aug 2026. Unit continues operation.',
    priority: 'critical',
    status: 'escalated',
    createdAt: daysAgo(5, 2),
    submittedAt: daysAgo(4, 20),
    dueAt: addDays(1),
    jurisdiction: 'SPCB Bengaluru Urban · Peenya cluster',
    channel: 'Inspector upload',
    tags: [
      { label: 'BOD/COD exceedance', tone: 'rose' },
      { label: 'Consent expired', tone: 'amber' },
      { label: 'Contradiction', tone: 'violet' },
    ],
    policyCodes: ['AG-ENV-009'],
    declaredFacts: {
      applicant_name: 'Nova Polymers Pvt Ltd',
      premises_address: 'Plot 118, Peenya Industrial Area, Bengaluru 560058',
      consent_expiry: '2026-08-31',
      etp_operational: true,
      bod: 42,
      cod: 290,
      monitoring_date: '2026-11-05',
      lab_accredited: true,
    },
    documents: [
      doc(
        'AG-2026-0139',
        'consent-to-operate.pdf',
        'pdf',
        204,
        `CONSENT TO OPERATE — RENEWAL RECORD
Issuing Authority: State Pollution Control Board
Applicant Name: Nova Polymers Pvt Ltd
Premises Address: Plot 118, Peenya Industrial Area, Bengaluru 560058
Consent Expiry: 2026-08-31
Category: Red (large)
ETP Operational: Yes
Renewal Application: Not received as on inspection date`,
        4,
      ),
      doc(
        'AG-2026-0139',
        'accredited-lab-report-nov.pdf',
        'pdf',
        176,
        `EFFLUENT ANALYSIS REPORT
Laboratory: EnviroTest Labs (NABL accredited)
Sample Source: Final treated outlet
Applicant Name: Nova Polymers Pvt Ltd
BOD (mg/L): 42
COD (mg/L): 290
Monitoring Date: 2026-11-05
Lab Accredited: Yes
Sample Collected By: SPCB Inspector`,
        3,
      ),
      doc(
        'AG-2026-0139',
        'unit-monitoring-summary-sep.pdf',
        'pdf',
        132,
        `UNIT SELF-MONITORING SUMMARY
Prepared By: Nova Polymers EHS Team
Applicant Name: Nova Polymers Pvt Ltd
BOD (mg/L): 26
COD (mg/L): 190
Monitoring Date: 2026-09-18
Lab Accredited: Yes
Note: Internal composite sample, not collected by the Board.`,
        3,
      ),
    ],
    processingHoursBaseline: 8.2,
  }),

  // ── Pending grievance ─────────────────────────────────────────────────────
  base({
    id: 'case-0137',
    ref: 'AG-2026-0137',
    title: 'Streetlight outage — Ward 12, 4th Main Road',
    type: 'grievance',
    department: meta('grievance').department,
    applicant: {
      name: 'Ward 12 Residents Association',
      entityType: 'trust',
      contact: 'ward12.ra@example.in',
      location: 'Ward 12, Bengaluru',
    },
    description:
      'Four consecutive streetlights have been out for eleven days on a school route. Ward engineer attended the site and replaced all four poles. Citizen acknowledgement is attached.',
    priority: 'low',
    status: 'awaiting_review',
    createdAt: daysAgo(8, 3),
    submittedAt: daysAgo(7, 22),
    dueAt: addDays(6),
    jurisdiction: 'BBMP South Zone · Ward 12',
    channel: 'Citizen grievance portal',
    tags: [
      { label: 'Field verified', tone: 'emerald' },
      { label: 'SLA on track', tone: 'blue' },
    ],
    policyCodes: ['AG-GRV-002'],
    declaredFacts: {
      applicant_name: 'Ward 12 Residents Association',
      premises_address: '12th Main Road, Ward 12, Bengaluru 560078',
      jurisdiction_match: true,
      safety_risk: false,
      field_verification_done: true,
      resolution_evidence: true,
    },
    documents: [
      doc(
        'AG-2026-0137',
        'grievance-acknowledgement.pdf',
        'pdf',
        88,
        `PUBLIC GRIEVANCE ACKNOWLEDGEMENT
Grievance No: GRV/W12/2026/0137
Applicant Name: Ward 12 Residents Association
Premises Address: 12th Main Road, Ward 12, Bengaluru 560078
Jurisdiction Match: Yes
Safety Risk: No
Field Verification Done: Yes
Resolution Evidence: Yes
Ward Engineer Note: All four poles replaced and energised on 24 Nov 2026.
Citizen Acknowledgement: Received on 25 Nov 2026`,
        6,
      ),
    ],
  }),

  // ── Pending verification case ────────────────────────────────────────────
  base({
    id: 'case-0135',
    ref: 'AG-2026-0135',
    title: 'Contractor empanelment — Deccan Infra Works',
    type: 'verification',
    department: meta('verification').department,
    applicant: {
      name: 'Deccan Infra Works',
      entityType: 'company',
      contact: 'accounts@deccaninfra.example.in',
      location: 'Peenya, Bengaluru',
    },
    description:
      'Application for empanelment as a public works contractor. GST and PAN verified, but EPF registration and bid security are outstanding. Debarment register query has not returned a result.',
    priority: 'high',
    status: 'awaiting_review',
    createdAt: daysAgo(6, 5),
    submittedAt: daysAgo(4, 2),
    dueAt: addDays(1),
    jurisdiction: 'State Procurement Board · Zone 3',
    channel: 'Procurement portal',
    tags: [
      { label: 'Registry gap', tone: 'amber' },
      { label: 'Turnover shortfall', tone: 'rose' },
      { label: 'EPF pending', tone: 'amber' },
    ],
    policyCodes: ['AG-PROC-001', 'AG-DOC-003'],
    declaredFacts: {
      applicant_name: 'Deccan Infra Works',
      registered_address: 'Plot 9, Peenya Industrial Area, Bengaluru 560058',
      gst_valid: true,
      pan_valid: true,
      epf_registered: false,
      bid_security_paid: false,
      turnover_crore: 1.2,
      name_match: true,
      address_match: true,
      id_valid: true,
      signature_present: true,
    },
    documents: [
      doc(
        'AG-2026-0135',
        'contractor-empanelment-application.pdf',
        'pdf',
        192,
        `APPLICATION FOR CONTRACTOR EMPANELMENT
Form PB-3 · State Procurement Board
Applicant Name: Deccan Infra Works
Registered Address: Plot 9, Peenya Industrial Area, Bengaluru 560058
GSTIN: 29AACFD7781Q1Z4
GST Valid: Yes
PAN Valid: Yes
EPF Registered: No
Bid Security Paid: No
Name Match: Yes
Address Match: Yes
ID Valid: Yes
Signature Present: Yes
Declaration: Details are true to the best of my knowledge.`,
        4,
      ),
      doc(
        'AG-2026-0135',
        'audited-accounts-three-year.pdf',
        'pdf',
        344,
        `AUDITED FINANCIAL SUMMARY — THREE YEARS
Legal Name: Deccan Infra Works
Average Annual Turnover (INR Cr): 1.2
FY 2024-25: 1.4 Cr
FY 2023-24: 1.1 Cr
FY 2022-23: 1.1 Cr
Auditor: S. Ramesh & Co.
Audit Opinion: Qualified (related-party receivables)`,
        4,
      ),
      doc(
        'AG-2026-0135',
        'gst-registration-certificate.pdf',
        'pdf',
        112,
        `GOODS AND SERVICES TAX REGISTRATION CERTIFICATE
GSTIN: 29AACFD7781Q1Z4
Legal Name: Deccan Infra Works
Registered Address: Plot 9, Peenya Industrial Area, Bengaluru 560058
GST Status: Active
GST Valid: Yes
Name Match: Yes
Address Match: Yes`,
        4,
      ),
    ],
  }),

  // ── Approved building plan ────────────────────────────────────────────────
  base({
    id: 'case-0133',
    ref: 'AG-2026-0133',
    title: 'Building plan sanction — Plot 22, Jayanagar',
    type: 'permit',
    department: 'City Planning & Development Authority',
    applicant: {
      name: 'R. Venkatesh',
      entityType: 'individual',
      contact: 'r.venkatesh@example.in',
      location: 'Jayanagar, Bengaluru',
    },
    description:
      'Sanction for a residential building with a 0.3 m front setback deviation. Structural certificate from a registered engineer and ownership documents are on file.',
    priority: 'low',
    status: 'approved',
    createdAt: daysAgo(6, 1),
    submittedAt: daysAgo(5, 20),
    dueAt: addDays(3),
    jurisdiction: 'BDA South · Jayanagar',
    channel: 'Planning portal',
    tags: [
      { label: 'Setback regularised', tone: 'emerald' },
      { label: 'Structural certified', tone: 'blue' },
    ],
    policyCodes: ['AG-BLD-006'],
    declaredFacts: {
      applicant_name: 'R. Venkatesh',
      premises_address: 'Plot 22, 4th Block, Jayanagar, Bengaluru 560011',
      zoning_class: 'Residential',
      setback_deviation: 0.3,
      structural_certificate: true,
      ownership_proof: true,
      fee_paid: true,
      plan_approval_ref: 'BPA/2026/881',
    },
    documents: [
      doc(
        'AG-2026-0133',
        'building-plan-application.pdf',
        'pdf',
        412,
        `APPLICATION FOR BUILDING PLAN SANCTION
Applicant Name: R. Venkatesh
Premises Address: Plot 22, 4th Block, Jayanagar, Bengaluru 560011
Zoning Class: Residential
Setback Deviation (m): 0.3
Structural Certificate: Yes
Ownership Proof: Yes
Scrutiny Fee Paid: Yes
Plan Approval Ref: BPA/2026/881
Plot Area (sqft): 2400
Proposed Built-up Area (sqft): 3100`,
        5,
      ),
      doc(
        'AG-2026-0133',
        'structural-safety-certificate.pdf',
        'pdf',
        156,
        `STRUCTURAL SAFETY CERTIFICATE
Issued By: S. Iyer, Registered Structural Engineer (Reg. SE-4412)
Applicant Name: R. Venkatesh
Premises Address: Plot 22, 4th Block, Jayanagar, Bengaluru 560011
Structural Certificate: Yes
Design Standard: IS 456:2000
Valid Till: 2028-12-31`,
        5,
      ),
      doc(
        'AG-2026-0133',
        'sale-deed-extract.pdf',
        'pdf',
        230,
        `SALE DEED — CERTIFIED EXTRACT
Buyer Name: R. Venkatesh
Premises Address: Plot 22, 4th Block, Jayanagar, Bengaluru 560011
Ownership Proof: Yes
Registration No: BLR-South/2018/44219
Registered On: 2018-06-12`,
        5,
      ),
    ],
    processingHoursBaseline: 33.2,
  }),

  // ── Rejected duplicate benefit ────────────────────────────────────────────
  base({
    id: 'case-0131',
    ref: 'AG-2026-0131',
    title: 'Duplicate disability pension claim — Arjun Nair',
    type: 'benefits',
    department: meta('benefits').department,
    applicant: {
      name: 'Arjun Nair',
      entityType: 'individual',
      contact: 'arjun.nair@example.in',
      location: 'Hubballi, Karnataka',
    },
    description:
      'Second disability pension application filed at a different taluk office. Integrated benefits registry shows an active pension from the same scheme since March 2024.',
    priority: 'medium',
    status: 'rejected',
    createdAt: daysAgo(4, 6),
    submittedAt: daysAgo(3, 18),
    dueAt: addDays(2),
    jurisdiction: 'Dharwad Urban · Hubballi',
    channel: 'Benefit portal',
    tags: [
      { label: 'Duplicate benefit', tone: 'rose' },
      { label: 'Registry match', tone: 'violet' },
    ],
    policyCodes: ['AG-BEN-012'],
    declaredFacts: {
      applicant_name: 'Arjun Nair',
      annual_income: 190000,
      disability_percentage: 55,
      residency_years: 7,
      bank_verified: true,
      aadhaar_verified: true,
      benefit_already_active: true,
    },
    documents: [
      doc(
        'AG-2026-0131',
        'pension-application-hubballi.pdf',
        'pdf',
        128,
        `APPLICATION FOR DISABILITY PENSION
Scheme: State Disability Pension (SDP-2026)
Applicant Name: Arjun Nair
Annual Income (INR): 190,000
Disability Percentage: 55
Residency Years: 7
Bank Verified: Yes
Aadhaar Verified: Yes
Benefit Already Active: Yes
Office: Dharwad Urban Taluk`,
        3,
      ),
      doc(
        'AG-2026-0131',
        'integrated-benefits-registry-extract.pdf',
        'pdf',
        74,
        `INTEGRATED BENEFITS REGISTRY — EXTRACT
Applicant Name: Arjun Nair
Benefit Already Active: Yes
Active Scheme: State Disability Pension (SDP)
Sanction Reference: PY/2024/8841
Sanctioned On: 2024-03-18
Disbursing Office: Dharwad Rural Taluk`,
        3,
      ),
    ],
    processingHoursBaseline: 11.3,
  }),

  // ── Queued for a live run ─────────────────────────────────────────────────
  base({
    id: 'case-0145',
    ref: 'AG-2026-0145',
    title: 'Food handler licence — Anand Sweets',
    type: 'permit',
    department: meta('permit').department,
    applicant: {
      name: 'Anand Sweets',
      entityType: 'company',
      contact: 'anand.sweets@example.in',
      location: 'Gandhi Bazaar, Bengaluru',
    },
    description:
      'New food-handler trade licence for a 620 sq ft sweet shop. Fire NOC, sanitation certificate, ownership and fee evidence have been uploaded.',
    priority: 'medium',
    status: 'queued',
    createdAt: daysAgo(1, 4),
    submittedAt: daysAgo(0, 22),
    dueAt: addDays(3),
    jurisdiction: 'BBMP West Zone · Ward 54',
    channel: 'Online single-window portal',
    tags: [{ label: 'Queued', tone: 'slate' }],
    policyCodes: ['AG-PER-004', 'AG-DOC-003'],
    declaredFacts: {
      applicant_name: 'Anand Sweets',
      premises_address: 'Shop 4, Gandhi Bazaar Main Road, Bengaluru 560004',
      gst_address: 'Shop 4, Gandhi Bazaar Main Road, Bengaluru 560004',
      zoning_class: 'Commercial',
      premises_area_sqft: 620,
      annual_turnover: 4600000,
      fee_paid: true,
      ownership_proof: true,
      identity_verified: true,
      signature_present: true,
      name_match: true,
      address_match: true,
      id_valid: true,
      gst_valid: true,
      pan_valid: true,
    },
    documents: [
      doc(
        'AG-2026-0145',
        'trade-licence-application.pdf',
        'pdf',
        201,
        `APPLICATION FOR NEW TRADE LICENCE
Form TL-1 · Municipal Licensing Authority
Application No: TL/2026/0145
Applicant Name: Anand Sweets
Premises Address: Shop 4, Gandhi Bazaar Main Road, Bengaluru 560004
GST Address: Shop 4, Gandhi Bazaar Main Road, Bengaluru 560004
Zoning Class: Commercial
Premises Area (sqft): 620
Annual Turnover (INR): 4,600,000
Fee Paid: Yes
Ownership Proof: Yes
Identity Verified: Yes
ID Valid: Yes
Signature Present: Yes
Name Match: Yes
Address Match: Yes`,
        0,
      ),
      doc(
        'AG-2026-0145',
        'fire-safety-noc.pdf',
        'pdf',
        142,
        `FIRE SAFETY NO OBJECTION CERTIFICATE
Issuing Authority: Karnataka State Fire and Emergency Services
Certificate No: FSE/2026/9042
Applicant Name: Anand Sweets
Premises Address: Shop 4, Gandhi Bazaar Main Road, Bengaluru 560004
Fire NOC Expiry: 2027-06-30
Occupancy Type: Sweet shop, ground floor`,
        0,
      ),
      doc(
        'AG-2026-0145',
        'sanitation-certificate.pdf',
        'pdf',
        81,
        `MUNICIPAL HEALTH SANITATION CERTIFICATE
Certificate No: BBMP/SAN/2026/3520
Applicant Name: Anand Sweets
Premises Address: Shop 4, Gandhi Bazaar Main Road, Bengaluru 560004
Sanitation Cert Expiry: 2026-12-31
Inspection Result: Satisfactory`,
        0,
      ),
    ],
  }),

  // ── Queued safety grievance ──────────────────────────────────────────────
  base({
    id: 'case-0144',
    ref: 'AG-2026-0144',
    title: 'Open pothole near school — Ward 7',
    type: 'grievance',
    department: meta('grievance').department,
    applicant: {
      name: 'Citizen report · K. Sharma',
      entityType: 'individual',
      contact: 'k.sharma@example.in',
      location: 'Ward 7, Bengaluru',
    },
    description:
      'Large pothole adjacent to a school gate, reported as a safety hazard. No field verification or resolution evidence is attached to the intake record.',
    priority: 'high',
    status: 'queued',
    createdAt: daysAgo(0, 8),
    submittedAt: daysAgo(0, 7),
    dueAt: addDays(3),
    jurisdiction: 'BBMP South Zone · Ward 7',
    channel: 'Citizen mobile app',
    tags: [{ label: 'Safety flagged', tone: 'rose' }],
    policyCodes: ['AG-GRV-002'],
    declaredFacts: {
      applicant_name: 'K. Sharma',
      premises_address: '3rd Cross, near St. Mary School, Ward 7, Bengaluru 560041',
      jurisdiction_match: true,
      safety_risk: true,
    },
    documents: [
      doc(
        'AG-2026-0144',
        'grievance-photo-submission.pdf',
        'pdf',
        412,
        `CITIZEN GRIEVANCE — PHOTO SUBMISSION
Grievance No: GRV/W7/2026/0144
Applicant Name: K. Sharma
Premises Address: 3rd Cross, near St. Mary School, Ward 7, Bengaluru 560041
Jurisdiction Match: Yes
Safety Risk: Yes
Description: Pothole approximately 3 feet wide at the school gate. Children and two-wheelers are swerving into traffic.
Attached Evidence: Photograph (1), GPS coordinates (1)`,
        0,
      ),
    ],
  }),
];

export const SAMPLE_DECISION_META: Record<
  string,
  {
    action: 'approve' | 'edit' | 'escalate';
    finalDecision: 'approve' | 'approve_with_conditions' | 'request_information' | 'escalate' | 'reject';
    reasoning: string;
    editedSummary?: string;
    editedConditions?: string[];
    escalatedTo?: string;
    decidedHoursAfterSubmission: number;
    agreedWithAi: boolean;
  }
> = {
  'case-0141': {
    action: 'approve',
    finalDecision: 'approve',
    reasoning:
      'Income, disability and residency evidence verified against the original certificates. Integrated registry shows no duplicate benefit. Approved as recommended.',
    decidedHoursAfterSubmission: 19.4,
    agreedWithAi: true,
  },
  'case-0139': {
    action: 'escalate',
    finalDecision: 'escalate',
    reasoning:
      'Consent has lapsed and two monitoring reports conflict. Used the higher outlet concentrations under §4.2. Escalating for a show-cause notice and possible closure direction.',
    escalatedTo: 'SPCB Enforcement Committee · Chairperson',
    decidedHoursAfterSubmission: 6.2,
    agreedWithAi: true,
  },
  'case-0133': {
    action: 'edit',
    finalDecision: 'approve_with_conditions',
    reasoning:
      'Sanction approved, but added a written condition requiring the setback to be maintained during construction. The AI recommendation omitted the standard site condition.',
    editedSummary:
      'Approve the building plan subject to maintenance of the sanctioned 3.0 m front setback and submission of a completion certificate.',
    editedConditions: [
      'Maintain the sanctioned 3.0 m front setback throughout construction (AG-BLD-006 §3.4).',
      'Submit a completion certificate from the registered structural engineer before occupancy.',
    ],
    decidedHoursAfterSubmission: 31.1,
    agreedWithAi: false,
  },
  'case-0131': {
    action: 'approve',
    finalDecision: 'reject',
    reasoning:
      'Registry reference PY/2024/8841 confirms an active pension under the same scheme. Duplicate sanction is barred by §5.4. Application rejected and applicant informed of appeal rights.',
    decidedHoursAfterSubmission: 9.3,
    agreedWithAi: true,
  },
};

export const OFFICERS = {
  primary: {
    id: 'OFF-1042',
    name: 'Ananya Rao',
    title: 'Senior Reviewing Officer',
    department: 'Digital Governance Cell',
    email: 'ananya.rao@agentgrid.demo',
    role: 'reviewing_officer' as const,
  },
};

export function defaultFactsForType(type: CaseRecord['type']): Facts {
  switch (type) {
    case 'permit':
      return {
        applicant_name: '',
        premises_address: '',
        zoning_class: '',
        premises_area_sqft: 0,
        fire_noc_expiry: '',
        sanitation_cert_expiry: '',
        fee_paid: false,
        ownership_proof: false,
        identity_verified: false,
        name_match: false,
        address_match: false,
        id_valid: false,
        signature_present: false,
      };
    case 'benefits':
      return {
        applicant_name: '',
        annual_income: 0,
        disability_percentage: 0,
        residency_years: 0,
        bank_verified: false,
        aadhaar_verified: false,
        benefit_already_active: false,
      };
    case 'grievance':
      return {
        applicant_name: '',
        premises_address: '',
        jurisdiction_match: false,
        safety_risk: false,
        field_verification_done: false,
        resolution_evidence: false,
      };
    case 'compliance':
      return {
        applicant_name: '',
        premises_address: '',
        consent_expiry: '',
        bod: 0,
        cod: 0,
        monitoring_date: '',
        etp_operational: false,
        lab_accredited: false,
      };
    case 'verification':
      return {
        applicant_name: '',
        registered_address: '',
        gst_valid: false,
        pan_valid: false,
        epf_registered: false,
        blacklisted: false,
        turnover_crore: 0,
        bid_security_paid: false,
      };
  }
}

export const RECENT_LOOKUPS = addHours(0, new Date());
