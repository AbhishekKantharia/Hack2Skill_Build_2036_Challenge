import type { CaseType } from '@/types';
import { makeDocument } from '@/lib/documents';
import { stableHash } from '@/lib/utils';

function today(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

/**
 * Realistic, clearly labelled demo document text. Every line uses the same
 * "Label: Value" convention that the deterministic extractor reads, so a user
 * can create a case and see grounded evidence without needing a sample API.
 */
export function exampleDocument(type: CaseType, applicantName: string): ReturnType<typeof makeDocument> {
  const name = applicantName.trim() || 'Example Applicant';
  const issued = today(-40);
  const packs: Record<CaseType, { file: string; text: string }> = {
    permit: {
      file: 'trade-licence-application.pdf',
      text: `APPLICATION FOR TRADE LICENCE
Form TL-1 · Municipal Licensing Authority
Applicant Name: ${name}
Premises Address: 21, Market Road, Bengaluru 560001
GST Address: 21, Market Road, Bengaluru 560001
Zoning Class: Commercial
Premises Area (sqft): 780
Annual Turnover (INR): 5,400,000
Fee Paid: Yes
Ownership Proof: Yes
Identity Verified: Yes
ID Valid: Yes
Signature Present: Yes
Name Match: Yes
Address Match: Yes
Fire NOC Expiry: ${today(320)}
Sanitation Cert Expiry: ${today(180)}
Declaration Date: ${issued}`,
    },
    benefits: {
      file: 'benefit-application.pdf',
      text: `APPLICATION FOR DISABILITY PENSION
Scheme: State Disability Pension
Applicant Name: ${name}
Annual Income (INR): 152,000
Disability Percentage: 55
Residency Years: 9
Bank Verified: Yes
Aadhaar Verified: Yes
Benefit Already Active: No
Name Match: Yes
Address Match: Yes
ID Valid: Yes
Signature Present: Yes
Income Certificate Issued: ${issued}`,
    },
    grievance: {
      file: 'grievance-closure-note.pdf',
      text: `PUBLIC GRIEVANCE CLOSURE NOTE
Grievance No: GRV/NEW/2026
Applicant Name: ${name}
Premises Address: 8th Cross, Ward 4, Bengaluru 560002
Jurisdiction Match: Yes
Safety Risk: No
Field Verification Done: Yes
Resolution Evidence: Yes
Ward Engineer Note: Defect rectified and verified on site.
Citizen Acknowledgement: Received`,
    },
    compliance: {
      file: 'effluent-monitoring-report.pdf',
      text: `EFFLUENT ANALYSIS REPORT
Laboratory: EnviroTest Labs (NABL accredited)
Applicant Name: ${name}
Premises Address: Plot 14, Industrial Estate, Bengaluru 560058
Consent Expiry: ${today(240)}
BOD (mg/L): 22
COD (mg/L): 140
Monitoring Date: ${today(-12)}
Lab Accredited: Yes
ETP Operational: Yes
Sample Collected By: Board Inspector`,
    },
    verification: {
      file: 'contractor-registration-pack.pdf',
      text: `CONTRACTOR REGISTRATION — VERIFICATION PACK
Applicant Name: ${name}
Registered Address: Plot 7, Industrial Estate, Bengaluru 560058
GST Valid: Yes
PAN Valid: Yes
EPF Registered: Yes
Blacklisted: No
Bid Security Paid: Yes
Average Annual Turnover (INR Cr): 3.4
Name Match: Yes
Address Match: Yes
ID Valid: Yes
Signature Present: Yes`,
    },
  };
  const pack = packs[type];
  return makeDocument({
    name: pack.file,
    kind: 'pdf',
    sizeKb: 180,
    text: pack.text,
    pageCount: 2,
    note: `Demo pack generated locally for testing. Checksum ${stableHash(pack.text).slice(0, 8)}.`,
  });
}

export const EXAMPLE_PACK_LABEL: Record<CaseType, string> = {
  permit: 'Trade licence pack',
  benefits: 'Pension application pack',
  grievance: 'Grievance closure note',
  compliance: 'Effluent monitoring report',
  verification: 'Contractor verification pack',
};
