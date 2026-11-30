import type {
  CaseDocument,
  CaseRecord,
  Contradiction,
  FactProvenance,
  FactValue,
  Facts,
} from '@/types';
import { businessDaysBetween, stableHash } from '@/lib/utils';

/**
 * Deterministic field extraction for demo documents.
 *
 * The extractor reads explicit "Label: Value" pairs from parsed documents.
 * It never invents a field or a quote. Unlabelled prose is not turned into
 * structured facts; unreadable/scanned documents are reported as gaps instead.
 */

export const ALIASES: Record<string, string> = {
  'applicant name': 'applicant_name',
  'name of applicant': 'applicant_name',
  'legal name': 'applicant_name',
  'registered name': 'applicant_name',
  'full name': 'applicant_name',

  'premises address': 'premises_address',
  'address of premises': 'premises_address',
  'site address': 'premises_address',
  address: 'premises_address',
  'gst address': 'gst_address',
  'registered address': 'registered_address',
  'business address': 'registered_address',

  'zoning class': 'zoning_class',
  'land use': 'zoning_class',
  'land use classification': 'zoning_class',
  'zone classification': 'zoning_class',
  'premises area': 'premises_area_sqft',
  'premises area sqft': 'premises_area_sqft',
  'area sq ft': 'premises_area_sqft',
  'operational area sqft': 'premises_area_sqft',

  'annual turnover': 'annual_turnover',
  'annual turnover inr': 'annual_turnover',
  'declared turnover': 'annual_turnover',
  'average annual turnover inr cr': 'turnover_crore',
  'average annual turnover crore': 'turnover_crore',
  'average turnover crore': 'turnover_crore',
  'turnover crore': 'turnover_crore',
  'annual income': 'annual_income',
  'annual income inr': 'annual_income',
  'household income': 'annual_income',
  'household income inr': 'annual_income',
  'monthly income': 'monthly_income',
  'disability percentage': 'disability_percentage',
  'disability percent': 'disability_percentage',
  'certified disability': 'disability_percentage',
  'residency years': 'residency_years',
  'years of residence': 'residency_years',
  'years resident': 'residency_years',

  'fire noc expiry': 'fire_noc_expiry',
  'fire safety noc expiry': 'fire_noc_expiry',
  'noc valid till': 'fire_noc_expiry',
  'noc expiry': 'fire_noc_expiry',
  'sanitation cert expiry': 'sanitation_cert_expiry',
  'sanitation certificate expiry': 'sanitation_cert_expiry',
  'consent expiry': 'consent_expiry',
  'consent to operate expiry': 'consent_expiry',
  'identity doc expiry': 'identity_doc_expiry',

  'fee paid': 'fee_paid',
  'licence fee paid': 'fee_paid',
  'license fee paid': 'fee_paid',
  'scrutiny fee paid': 'fee_paid',
  'ownership proof': 'ownership_proof',
  'proof of ownership': 'ownership_proof',
  'identity verified': 'identity_verified',
  'signature present': 'signature_present',
  'name match': 'name_match',
  'address match': 'address_match',
  'id valid': 'id_valid',

  gstin: 'gstin',
  'gst valid': 'gst_valid',
  'gst status': 'gst_status',
  'pan valid': 'pan_valid',
  'epf registered': 'epf_registered',
  blacklisted: 'blacklisted',
  debarred: 'blacklisted',
  'bid security paid': 'bid_security_paid',

  'bod mg l': 'bod',
  bod: 'bod',
  'bod mg/l': 'bod',
  'cod mg l': 'cod',
  cod: 'cod',
  'cod mg/l': 'cod',
  'etp operational': 'etp_operational',
  'monitoring date': 'monitoring_date',
  'sample date': 'monitoring_date',
  'lab accredited': 'lab_accredited',
  'accredited lab': 'lab_accredited',
  'laboratory accredited': 'lab_accredited',

  'jurisdiction match': 'jurisdiction_match',
  'field verification done': 'field_verification_done',
  'field verification': 'field_verification_done',
  'safety risk': 'safety_risk',
  'sla days elapsed': 'sla_days_elapsed',
  'resolution evidence': 'resolution_evidence',
  'benefit already active': 'benefit_already_active',
  'duplicate benefit': 'benefit_already_active',
  'bank verified': 'bank_verified',
  'bank account verified': 'bank_verified',
  'aadhaar verified': 'aadhaar_verified',
  'identity verified aadhaar': 'aadhaar_verified',
  'setback deviation': 'setback_deviation',
  'setback deviation m': 'setback_deviation',
  'structural certificate': 'structural_certificate',
  'structural safety certificate': 'structural_certificate',
  'plan approval ref': 'plan_approval_ref',
};

export const LABELS: Record<string, string> = {
  applicant_name: 'Applicant / legal name',
  premises_address: 'Premises address',
  gst_address: 'GST address',
  registered_address: 'Registered address',
  annual_income: 'Annual household income',
  annual_turnover: 'Annual turnover',
  turnover_crore: 'Average annual turnover',
  bod: 'BOD at outlet',
  cod: 'COD at outlet',
  disability_percentage: 'Certified disability',
  fire_noc_expiry: 'Fire NOC expiry',
  sanitation_cert_expiry: 'Sanitation certificate expiry',
  consent_expiry: 'Consent to operate expiry',
  zoning_class: 'Zoning classification',
  name_match: 'Name match',
  address_match: 'Address match',
  field_verification_done: 'Field verification',
  safety_risk: 'Safety risk',
  blacklisted: 'Debarment status',
  epf_registered: 'EPF registration',
  fee_paid: 'Fee payment',
  benefit_already_active: 'Duplicate benefit status',
};

export const DATE_KEYS = new Set([
  'fire_noc_expiry',
  'sanitation_cert_expiry',
  'consent_expiry',
  'monitoring_date',
  'identity_doc_expiry',
  'declaration_date',
]);

export const BOOLEAN_KEYS = new Set([
  'fee_paid',
  'ownership_proof',
  'identity_verified',
  'signature_present',
  'name_match',
  'address_match',
  'id_valid',
  'gst_valid',
  'pan_valid',
  'epf_registered',
  'blacklisted',
  'bid_security_paid',
  'etp_operational',
  'lab_accredited',
  'jurisdiction_match',
  'field_verification_done',
  'safety_risk',
  'resolution_evidence',
  'benefit_already_active',
  'bank_verified',
  'aadhaar_verified',
  'structural_certificate',
]);

export const NUMERIC_KEYS = new Set([
  'premises_area_sqft',
  'annual_turnover',
  'turnover_crore',
  'annual_income',
  'monthly_income',
  'disability_percentage',
  'residency_years',
  'bod',
  'cod',
  'sla_days_elapsed',
  'setback_deviation',
]);

export const CONTRADICTION_KEYS = new Set([
  'applicant_name',
  'premises_address',
  'gst_address',
  'registered_address',
  'annual_income',
  'annual_turnover',
  'turnover_crore',
  'bod',
  'cod',
  'disability_percentage',
  'fire_noc_expiry',
  'consent_expiry',
]);

export const CONSERVATIVE_HIGH = new Set(['annual_income', 'bod', 'cod', 'monthly_income']);
export const CONSERVATIVE_LOW = new Set(['turnover_crore', 'annual_turnover', 'disability_percentage', 'residency_years']);

/** Keys need the higher / lower value used for a conservative determination. */
export const KEY_LABEL = (key: string): string =>
  LABELS[key] ?? key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

function normalizeLabel(label: string): string {
  return label
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z0-9% /]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseDate(raw: string): string | null {
  const value = raw.trim();
  let m = value.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = value.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/);
  if (m) {
    const day = m[1].padStart(2, '0');
    const month = m[2].padStart(2, '0');
    return `${m[3]}-${month}-${day}`;
  }
  m = value.match(/\b(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})\b/);
  if (m) {
    const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
    const idx = months.findIndex((x) => m![2].toLowerCase().startsWith(x));
    if (idx >= 0) return `${m[3]}-${String(idx + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  m = value.match(/\b([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})\b/);
  if (m) {
    const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
    const idx = months.findIndex((x) => m![1].toLowerCase().startsWith(x));
    if (idx >= 0) return `${m[3]}-${String(idx + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  }
  return null;
}

function parseValue(key: string, raw: string): FactValue {
  const cleaned = raw.replace(/^["']|["']$/g, '').trim();
  if (DATE_KEYS.has(key)) {
    const d = parseDate(cleaned);
    if (d) return d;
  }
  if (BOOLEAN_KEYS.has(key)) {
    const v = cleaned.toLowerCase();
    if (/^(yes|y|true|valid|active|verified|present|paid|clear)$/.test(v)) return true;
    if (/^(no record|not found|none)$/.test(v)) return false;
    if (/^(no|n|false|invalid|expired|absent|unpaid|missing|not verified|pending)$/.test(v)) return false;
    return cleaned;
  }
  if (NUMERIC_KEYS.has(key)) {
    const numMatch = cleaned.replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
    if (numMatch) return Number(numMatch[0]);
  }
  return cleaned;
}

function canonicalToken(t: string): string {
  const map: Record<string, string> = {
    pvt: 'private',
    ltd: 'limited',
    llp: 'limitedliabilitypartnership',
    no: 'number',
    '#': 'number',
    rd: 'road',
    st: 'street',
    m: 'metre',
    mtr: 'metre',
  };
  return map[t] ?? t;
}

function tokens(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map(canonicalToken)
    .filter((t) => t.length > 1 && !['the', 'and', 'of', 'at', 'in'].includes(t));
}

function overlap(a: string, b: string): number {
  const ta = new Set(tokens(a));
  const tb = new Set(tokens(b));
  if (!ta.size || !tb.size) return 0;
  let shared = 0;
  ta.forEach((t) => {
    if (tb.has(t)) shared += 1;
  });
  return shared / Math.max(ta.size, tb.size);
}

function valuesEquivalent(key: string, a: FactValue, b: FactValue): boolean {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) < 0.001;
  if (typeof a === 'boolean' || typeof b === 'boolean') {
    return String(a).toLowerCase() === String(b).toLowerCase();
  }
  const sa = String(a).trim();
  const sb = String(b).trim();
  if (key === 'applicant_name') return overlap(sa, sb) >= 0.6;
  if (key.includes('address')) return overlap(sa, sb) >= 0.5;
  if (DATE_KEYS.has(key)) return sa === sb;
  if (NUMERIC_KEYS.has(key)) {
    const na = Number(String(sa).replace(/,/g, '').match(/-?\d+(?:\.\d+)?/)?.[0] ?? NaN);
    const nb = Number(String(sb).replace(/,/g, '').match(/-?\d+(?:\.\d+)?/)?.[0] ?? NaN);
    if (!Number.isNaN(na) && !Number.isNaN(nb)) return Math.abs(na - nb) < 0.001;
  }
  return sa.toLowerCase() === sb.toLowerCase() || overlap(sa, sb) >= 0.9;
}

interface Occurrence {
  key: string;
  value: FactValue;
  raw: string;
  source: 'declared' | 'document' | 'system';
  documentId: string | null;
  documentName: string;
  quote: string | null;
  location: string;
  order: number;
}

export interface ExtractionResult {
  facts: Facts;
  provenance: Record<string, FactProvenance>;
  occurrences: Occurrence[];
  contradictions: Contradiction[];
  extractedFields: number;
  parsedDocs: number;
  unreadableDocs: number;
}

function documentPages(doc: CaseDocument): string[] {
  if (doc.pagesText?.length) return doc.pagesText;
  return [doc.text];
}

export function extractCaseFacts(c: CaseRecord): ExtractionResult {
  const occurrences: Occurrence[] = [];
  let order = 0;

  Object.entries(c.declaredFacts).forEach(([key, value]) => {
    if (value === null || value === '') return;
    occurrences.push({
      key,
      value,
      raw: String(value),
      source: 'declared',
      documentId: null,
      documentName: 'Applicant declaration (intake form)',
      quote: null,
      location: 'Intake form',
      order: order++,
    });
  });

  let parsedDocs = 0;
  let unreadableDocs = 0;
  c.documents.forEach((doc) => {
    if (doc.parseStatus !== 'parsed' || !doc.text.trim()) {
      unreadableDocs += 1;
      return;
    }
    parsedDocs += 1;
    const seenInDoc = new Set<string>();
    documentPages(doc).forEach((pageText, pageIdx) => {
      pageText.split(/\r?\n/).forEach((line) => {
        const m = line.match(/^\s*(?:[-•*]\s*)?([A-Za-z][A-Za-z0-9 ()/%.#&_-]{1,60}?)\s*:\s*(.+?)\s*$/);
        if (!m) return;
        const label = normalizeLabel(m[1]);
        const key = ALIASES[label];
        if (!key) return;
        const rawValue = m[2].trim();
        if (!rawValue) return;
        if (seenInDoc.has(key)) return;
        seenInDoc.add(key);
        const value = parseValue(key, rawValue);
        occurrences.push({
          key,
          value,
          raw: rawValue,
          source: 'document',
          documentId: doc.id,
          documentName: doc.name,
          quote: line.trim(),
          location: doc.pageCount > 1 ? `p. ${pageIdx + 1}` : 'p. 1',
          order: order++,
        });
      });
    });
  });

  // Derived system facts — computed, never invented.
  if (c.type === 'grievance' && !occurrences.some((o) => o.key === 'sla_days_elapsed')) {
    const elapsed = businessDaysBetween(c.submittedAt, new Date().toISOString());
    occurrences.push({
      key: 'sla_days_elapsed',
      value: elapsed,
      raw: String(elapsed),
      source: 'system',
      documentId: null,
      documentName: 'SLA clock (system calculation)',
      quote: null,
      location: 'System',
      order: order++,
    });
  }
  if (!occurrences.some((o) => o.key === 'turnover_crore')) {
    const turnover = occurrences.find((o) => o.key === 'annual_turnover');
    if (turnover && typeof turnover.value === 'number') {
      occurrences.push({
        key: 'turnover_crore',
        value: Math.round((turnover.value / 1e7) * 100) / 100,
        raw: `${(turnover.value / 1e7).toFixed(2)} Cr`,
        source: 'system',
        documentId: null,
        documentName: 'Derived from declared annual turnover',
        quote: turnover.quote,
        location: turnover.location,
        order: order++,
      });
    }
  }

  // Group and select a primary value with conservative handling.
  const byKey = new Map<string, Occurrence[]>();
  occurrences.forEach((o) => {
    const arr = byKey.get(o.key) ?? [];
    arr.push(o);
    byKey.set(o.key, arr);
  });

  const facts: Facts = {};
  const provenance: Record<string, FactProvenance> = {};
  const contradictions: Contradiction[] = [];

  byKey.forEach((items, key) => {
    const docItems = items.filter((i) => i.source === 'document');
    let selected: Occurrence;

    if (CONSERVATIVE_HIGH.has(key)) {
      const numeric = items.filter((i) => typeof i.value === 'number') as Array<Occurrence & { value: number }>;
      selected = numeric.length ? numeric.reduce((a, b) => (b.value > a.value ? b : a)) : items[items.length - 1];
    } else if (CONSERVATIVE_LOW.has(key)) {
      const numeric = items.filter((i) => typeof i.value === 'number') as Array<Occurrence & { value: number }>;
      selected = numeric.length ? numeric.reduce((a, b) => (b.value < a.value ? b : a)) : items[items.length - 1];
    } else {
      selected = docItems[0] ?? items[0];
    }

    facts[key] = selected.value;
    provenance[key] = {
      key,
      value: selected.value,
      raw: selected.raw,
      source: selected.source,
      documentId: selected.documentId,
      documentName: selected.documentName,
      quote: selected.quote,
      location: selected.location,
    };

    if (!CONTRADICTION_KEYS.has(key)) return;
    const distinct: Occurrence[] = [];
    items.forEach((item) => {
      if (!distinct.some((d) => valuesEquivalent(key, d.value, item.value))) distinct.push(item);
    });
    if (distinct.length < 2) return;

    // Pair the first occurrence against each conflicting value.
    const base = distinct[0];
    distinct.slice(1).forEach((other, idx) => {
      const label = KEY_LABEL(key);
      const a = String(base.value);
      const b = String(other.value);
      contradictions.push({
        id: `con_${stableHash(`${c.id}|${key}|${a}|${b}|${idx}`)}`,
        field: key,
        label,
        detail:
          key === 'bod' || key === 'cod'
            ? `Two monitoring records report different ${label} values. Under AG-ENV-009 §4.2 the higher concentration is used until a fresh sample is analysed.`
            : key.includes('address')
              ? 'The addresses on two submitted records point to different localities. The evidence must be reconciled before an unconditional decision.'
              : key === 'applicant_name'
                ? 'The applicant name differs across submitted records after normalisation, which is a material identity discrepancy under AG-DOC-003 §3.1.'
                : 'Two submitted records report different values for this field. The discrepancy is recorded and the conservative value is used for the determination.',
        severity: [
          'applicant_name',
          'premises_address',
          'gst_address',
          'annual_income',
          'annual_turnover',
          'bod',
          'cod',
          'consent_expiry',
        ].includes(key)
          ? 'material'
          : 'minor',
        sources: [base, other].map((occ) => ({
          documentId: occ.documentId,
          name: occ.documentName,
          quote: occ.quote,
          location: occ.location,
        })),
        valueA: a,
        valueB: b,
      });
    });
  });

  return {
    facts,
    provenance,
    occurrences,
    contradictions,
    extractedFields: Object.keys(facts).length,
    parsedDocs,
    unreadableDocs,
  };
}

export function confidenceBand(confidence: number): { label: string; tone: 'high' | 'medium' | 'low' } {
  if (confidence >= 0.8) return { label: 'High confidence', tone: 'high' };
  if (confidence >= 0.6) return { label: 'Moderate confidence', tone: 'medium' };
  return { label: 'Low confidence', tone: 'low' };
}
