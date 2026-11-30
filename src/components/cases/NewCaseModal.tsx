import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  FilePlus2,
  FileText,
  FlaskConical,
  Loader2,
  Paperclip,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { CaseDocument, CaseType, Facts, Priority } from '@/types';
import { CASE_TYPE_META, POLICIES } from '@/data/policies';
import { exampleDocument, EXAMPLE_PACK_LABEL } from '@/data/exampleDocs';
import { useAppStore } from '@/store/useAppStore';
import { parseFile } from '@/lib/documents';
import { cn, formatDate } from '@/lib/utils';
import {
  Badge,
  Button,
  Field,
  Input,
  Modal,
  Select,
  Textarea,
} from '@/components/ui/core';

interface FactField {
  key: string;
  label: string;
  kind: 'text' | 'number' | 'date' | 'boolean' | 'select';
  options?: string[];
  placeholder?: string;
}

const FACT_FIELDS: Record<CaseType, FactField[]> = {
  permit: [
    { key: 'premises_address', label: 'Premises address', kind: 'text', placeholder: 'Building, street, city, PIN' },
    { key: 'zoning_class', label: 'Zoning classification', kind: 'select', options: ['Commercial', 'Residential', 'Mixed use'] },
    { key: 'premises_area_sqft', label: 'Premises area (sq ft)', kind: 'number', placeholder: 'e.g. 450' },
    { key: 'fire_noc_expiry', label: 'Fire NOC expiry', kind: 'date' },
    { key: 'sanitation_cert_expiry', label: 'Sanitation certificate expiry', kind: 'date' },
    { key: 'fee_paid', label: 'Licence fee paid', kind: 'boolean' },
    { key: 'ownership_proof', label: 'Ownership / lease proof', kind: 'boolean' },
    { key: 'identity_verified', label: 'Signatory identity verified', kind: 'boolean' },
  ],
  benefits: [
    { key: 'annual_income', label: 'Annual household income (INR)', kind: 'number', placeholder: 'e.g. 160000' },
    { key: 'disability_percentage', label: 'Certified disability (%)', kind: 'number', placeholder: 'e.g. 55' },
    { key: 'residency_years', label: 'Years ordinarily resident', kind: 'number', placeholder: 'e.g. 8' },
    { key: 'bank_verified', label: 'Aadhaar-seeded bank verified', kind: 'boolean' },
    { key: 'aadhaar_verified', label: 'Identity verified', kind: 'boolean' },
    { key: 'benefit_already_active', label: 'Same benefit already active', kind: 'boolean' },
  ],
  grievance: [
    { key: 'premises_address', label: 'Grievance location', kind: 'text', placeholder: 'Street, ward, city' },
    { key: 'jurisdiction_match', label: 'Within ward jurisdiction', kind: 'boolean' },
    { key: 'safety_risk', label: 'Immediate safety risk', kind: 'boolean' },
    { key: 'field_verification_done', label: 'Ward engineer verification', kind: 'boolean' },
    { key: 'resolution_evidence', label: 'Closure evidence attached', kind: 'boolean' },
  ],
  compliance: [
    { key: 'premises_address', label: 'Unit address', kind: 'text', placeholder: 'Plot, industrial area, city' },
    { key: 'consent_expiry', label: 'Consent to operate expiry', kind: 'date' },
    { key: 'bod', label: 'BOD at outlet (mg/L)', kind: 'number', placeholder: 'e.g. 22' },
    { key: 'cod', label: 'COD at outlet (mg/L)', kind: 'number', placeholder: 'e.g. 140' },
    { key: 'monitoring_date', label: 'Monitoring date', kind: 'date' },
    { key: 'etp_operational', label: 'ETP operational', kind: 'boolean' },
    { key: 'lab_accredited', label: 'Laboratory accredited', kind: 'boolean' },
  ],
  verification: [
    { key: 'registered_address', label: 'Registered address', kind: 'text', placeholder: 'Plot, area, city, PIN' },
    { key: 'gst_valid', label: 'GST valid', kind: 'boolean' },
    { key: 'pan_valid', label: 'PAN valid', kind: 'boolean' },
    { key: 'epf_registered', label: 'EPF registered', kind: 'boolean' },
    { key: 'turnover_crore', label: 'Average annual turnover (INR Cr)', kind: 'number', placeholder: 'e.g. 3.4' },
    { key: 'bid_security_paid', label: 'Bid security paid', kind: 'boolean' },
    { key: 'blacklisted', label: 'Active debarment entry', kind: 'boolean' },
  ],
};

const PRIORITIES: Array<{ value: Priority; label: string }> = [
  { value: 'low', label: 'Low — routine' },
  { value: 'medium', label: 'Medium — standard SLA' },
  { value: 'high', label: 'High — 48h SLA' },
  { value: 'critical', label: 'Critical — 24h SLA' },
];

export function NewCaseModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const createCase = useAppStore((s) => s.createCase);
  const startInvestigation = useAppStore((s) => s.startInvestigation);
  const addToast = useAppStore((s) => s.addToast);
  const fileInput = useRef<HTMLInputElement>(null);

  const [type, setType] = useState<CaseType>('permit');
  const [title, setTitle] = useState('');
  const [applicantName, setApplicantName] = useState('');
  const [entityType, setEntityType] = useState<'individual' | 'company' | 'trust' | 'government'>('company');
  const [contact, setContact] = useState('');
  const [location, setLocation] = useState('');
  const [jurisdiction, setJurisdiction] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [facts, setFacts] = useState<Facts>({});
  const [documents, setDocuments] = useState<CaseDocument[]>([]);
  const [policyCodes, setPolicyCodes] = useState<string[]>(CASE_TYPE_META.permit.defaultPolicies);
  const [parsing, setParsing] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [dragging, setDragging] = useState(false);

  const meta = CASE_TYPE_META[type];
  const availablePolicies = useMemo(() => POLICIES.filter((p) => p.caseTypes.includes(type)), [type]);
  const fields = FACT_FIELDS[type];

  const reset = () => {
    setType('permit');
    setTitle('');
    setApplicantName('');
    setEntityType('company');
    setContact('');
    setLocation('');
    setJurisdiction('');
    setDescription('');
    setPriority('medium');
    setFacts({});
    setDocuments([]);
    setPolicyCodes(CASE_TYPE_META.permit.defaultPolicies);
    setErrors({});
  };

  const changeType = (next: CaseType) => {
    setType(next);
    setPolicyCodes(CASE_TYPE_META[next].defaultPolicies);
    setFacts({});
    setErrors({});
  };

  const setFact = (key: string, value: string | number | boolean | undefined) => {
    setFacts((prev) => {
      const next = { ...prev };
      if (value === undefined || value === '') delete next[key];
      else next[key] = value;
      return next;
    });
  };

  const setBooleanFact = (key: string, value: boolean | undefined) => setFact(key, value);

  const addFiles = async (files: File[]) => {
    if (!files.length) return;
    setParsing(true);
    try {
      const parsed = await Promise.all(files.map((file) => parseFile(file)));
      setDocuments((prev) => [...prev, ...parsed]);
      const unreadable = parsed.filter((doc) => doc.parseStatus !== 'parsed').length;
      addToast({
        tone: unreadable ? 'warning' : 'success',
        title: `${parsed.length} document${parsed.length === 1 ? '' : 's'} parsed`,
        description: unreadable
          ? `${unreadable} file(s) produced no text layer and are recorded as evidence gaps.`
          : 'Text extracted in your browser. No file has left this device.',
      });
    } finally {
      setParsing(false);
    }
  };

  const addExample = () => {
    const doc = exampleDocument(type, applicantName);
    setDocuments((prev) => [...prev.filter((d) => d.name !== doc.name), doc]);
    addToast({
      tone: 'info',
      title: 'Demo document pack attached',
      description: `${EXAMPLE_PACK_LABEL[type]} added. It is labelled demo data and parsed locally.`,
    });
  };

  const togglePolicy = (code: string) => {
    setPolicyCodes((prev) => (prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code]));
  };

  const validate = () => {
    const next: Record<string, string> = {};
    if (title.trim().length < 5) next.title = 'Give the case a descriptive title (at least 5 characters).';
    if (applicantName.trim().length < 2) next.applicant = 'Record the applicant or entity name.';
    if (!policyCodes.length) next.policies = 'Select at least one policy instrument.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = (investigate: boolean) => {
    if (!validate()) return;
    const id = createCase({
      title: title.trim(),
      type,
      department: meta.department,
      applicantName: applicantName.trim(),
      entityType,
      contact: contact.trim() || 'not provided',
      location: location.trim() || jurisdiction.trim() || 'Not recorded',
      jurisdiction: jurisdiction.trim() || location.trim() || 'Unassigned jurisdiction',
      description:
        description.trim() ||
        `${meta.label} registered through AgentGrid intake. The investigation will assess the attached evidence against the selected policy instruments.`,
      priority,
      declaredFacts: facts,
      policyCodes,
      documents,
    });
    if (!id) return;
    if (investigate) {
      startInvestigation(id);
      navigate(`/control-room?case=${id}`);
    } else {
      navigate(`/cases/${id}`);
    }
    reset();
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create a case"
      description="Register an intake, attach evidence and choose the governing policy instruments. You can run the investigation immediately or queue it."
      size="xl"
      badge={
        <Badge tone="violet">
          <FlaskConical size={10} /> Simulation intake
        </Badge>
      }
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="secondary" icon={FilePlus2} onClick={() => submit(false)}>
            Create & review
          </Button>
          <Button variant="primary" icon={Sparkles} onClick={() => submit(true)}>
            Create & investigate
          </Button>
        </>
      }
    >
      <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="space-y-4">
          <div>
            <div className="mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">Case type</div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {(Object.keys(CASE_TYPE_META) as CaseType[]).map((key) => {
                const item = CASE_TYPE_META[key];
                const active = type === key;
                return (
                  <button
                    key={key}
                    onClick={() => changeType(key)}
                    className={cn(
                      'rounded-xl border px-2 py-2.5 text-left transition-all',
                      active
                        ? 'border-blue-400/35 bg-blue-500/10'
                        : 'border-white/[0.07] bg-white/[0.018] hover:border-white/[0.14]',
                    )}
                  >
                    <div className={cn('text-[10px] font-medium leading-tight', active ? 'text-slate-100' : 'text-slate-400')}>
                      {item.label.replace(' & Licence', '').replace(' Eligibility', '')}
                    </div>
                    <div className="mt-1 text-[8px] uppercase tracking-[0.1em] text-slate-600">
                      {key === 'permit' ? 'licence' : key === 'verification' ? 'KYC' : key}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <Field label="Case title" required error={errors.title}>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={`e.g. ${type === 'permit' ? 'Trade licence renewal — Sunrise Cafe' : type === 'benefits' ? 'Disability pension — new applicant' : 'New case'}`}
            />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Applicant / entity" required error={errors.applicant}>
              <Input value={applicantName} onChange={(e) => setApplicantName(e.target.value)} placeholder="Legal name" />
            </Field>
            <Field label="Entity type">
              <Select value={entityType} onChange={(e) => setEntityType(e.target.value as typeof entityType)}>
                <option value="company">Company / LLP</option>
                <option value="individual">Individual</option>
                <option value="trust">Trust / society</option>
                <option value="government">Government body</option>
              </Select>
            </Field>
            <Field label="Contact">
              <Input value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Email or phone" />
            </Field>
            <Field label="Location">
              <Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Area, city" />
            </Field>
            <Field label="Jurisdiction / office">
              <Input value={jurisdiction} onChange={(e) => setJurisdiction(e.target.value)} placeholder="Ward, zone or board" />
            </Field>
            <Field label="Priority">
              <Select value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
                {PRIORITIES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label="Case narrative" hint="A short factual summary. Do not include conclusions the evidence does not support.">
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="What is being decided, and what has the applicant submitted?"
            />
          </Field>

          <div className="rounded-xl border border-white/[0.07] bg-white/[0.018] p-3.5">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Policy scope</div>
                <p className="mt-0.5 text-[10px] text-slate-600">Only sections from these bundled demo instruments can be cited.</p>
              </div>
              <Badge tone={errors.policies ? 'rose' : 'slate'}>{policyCodes.length} selected</Badge>
            </div>
            <div className="mt-2.5 space-y-1.5">
              {availablePolicies.map((policy) => {
                const active = policyCodes.includes(policy.code);
                return (
                  <button
                    key={policy.code}
                    onClick={() => togglePolicy(policy.code)}
                    className={cn(
                      'flex w-full items-start gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors',
                      active
                        ? 'border-violet-400/20 bg-violet-500/[0.07]'
                        : 'border-white/[0.06] bg-white/[0.01] hover:bg-white/[0.03]',
                    )}
                  >
                    <span
                      className={cn(
                        'mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded border text-[9px]',
                        active ? 'border-violet-400/40 bg-violet-500/20 text-violet-200' : 'border-white/15 text-transparent',
                      )}
                    >
                      ✓
                    </span>
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[10px] text-violet-300">{policy.code}</span>
                        <span className="text-[10px] font-medium text-slate-300">{policy.title}</span>
                        <span className="text-[9px] text-slate-600">v{policy.version.replace(/^v/, '')}</span>
                      </span>
                      <span className="mt-0.5 block text-[9px] leading-relaxed text-slate-500">{policy.summary}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            {errors.policies && <p className="mt-1.5 text-[10px] text-rose-400">{errors.policies}</p>}
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.018] p-3.5">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Evidence</div>
                <p className="mt-0.5 text-[10px] text-slate-600">PDF, DOCX, TXT. Parsed locally in this browser.</p>
              </div>
              <Button variant="subtle" size="xs" icon={Sparkles} onClick={addExample}>
                Demo pack
              </Button>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                void addFiles(Array.from(e.dataTransfer.files));
              }}
              onClick={() => fileInput.current?.click()}
              className={cn(
                'mt-3 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors',
                dragging
                  ? 'border-blue-400/45 bg-blue-500/[0.08]'
                  : 'border-white/[0.09] bg-white/[0.012] hover:border-white/[0.16] hover:bg-white/[0.03]',
              )}
            >
              {parsing ? (
                <Loader2 size={20} className="animate-spin text-blue-300" />
              ) : (
                <Upload size={20} className="text-slate-500" />
              )}
              <p className="mt-2 text-[11px] font-medium text-slate-300">
                {parsing ? 'Extracting text…' : 'Drop files or click to upload'}
              </p>
              <p className="mt-0.5 text-[9px] text-slate-600">Images are recorded as gaps — OCR is not enabled.</p>
              <input
                ref={fileInput}
                type="file"
                multiple
                accept=".pdf,.docx,.doc,.txt,.md,.csv,.json,.png,.jpg,.jpeg,.webp"
                className="hidden"
                onChange={(e) => {
                  void addFiles(Array.from(e.target.files ?? []));
                  e.target.value = '';
                }}
              />
            </div>

            <div className="mt-2.5 space-y-1.5">
              {documents.map((doc) => (
                <div key={doc.id} className="flex items-start gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
                  <FileText size={13} className="mt-0.5 shrink-0 text-slate-500" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[10px] font-medium text-slate-300">{doc.name}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[8px] text-slate-600">
                      <span>{doc.sizeKb} KB</span>
                      <span>·</span>
                      <span>{doc.pageCount} page{doc.pageCount === 1 ? '' : 's'}</span>
                      <Badge tone={doc.parseStatus === 'parsed' ? 'emerald' : doc.parseStatus === 'failed' ? 'rose' : 'amber'}>
                        {doc.parseStatus}
                      </Badge>
                    </div>
                    {doc.note && <p className="mt-1 text-[8px] leading-relaxed text-slate-600">{doc.note}</p>}
                  </div>
                  <button
                    onClick={() => setDocuments((prev) => prev.filter((d) => d.id !== doc.id))}
                    className="grid h-5 w-5 shrink-0 place-items-center rounded text-slate-600 hover:bg-white/[0.06] hover:text-rose-300"
                    aria-label={`Remove ${doc.name}`}
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              ))}
              {documents.length === 0 && (
                <p className="flex items-center gap-1.5 px-1 py-1 text-[9px] text-slate-600">
                  <Paperclip size={10} /> No documents yet. A case can still be created, but gaps will be reported.
                </p>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.07] bg-white/[0.018] p-3.5">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Declared facts</div>
                <p className="mt-0.5 text-[10px] text-slate-600">Optional. Leave blank to let the extractor read the documents.</p>
              </div>
              <Badge tone="slate">{Object.keys(facts).length} set</Badge>
            </div>
            <div className="mt-2.5 space-y-2.5">
              {fields.map((field) => (
                <div key={field.key}>
                  {field.kind === 'boolean' ? (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] text-slate-400">{field.label}</span>
                      <div className="flex overflow-hidden rounded-lg border border-white/[0.08]">
                        {[
                          { label: '—', value: undefined },
                          { label: 'Yes', value: true },
                          { label: 'No', value: false },
                        ].map((option) => {
                          const active = facts[field.key] === option.value;
                          return (
                            <button
                              key={option.label}
                              onClick={() => setBooleanFact(field.key, option.value)}
                              className={cn(
                                'px-2 py-1 text-[9px] transition-colors',
                                active
                                  ? option.value === false
                                    ? 'bg-rose-500/20 text-rose-200'
                                    : option.value === true
                                      ? 'bg-emerald-500/20 text-emerald-200'
                                      : 'bg-white/[0.08] text-slate-300'
                                  : 'text-slate-500 hover:bg-white/[0.05]',
                              )}
                            >
                              {option.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <Field label={field.label}>
                      {field.kind === 'select' ? (
                        <Select value={String(facts[field.key] ?? '')} onChange={(e) => setFact(field.key, e.target.value)}>
                          <option value="">Not provided</option>
                          {field.options?.map((option) => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                        </Select>
                      ) : (
                        <Input
                          type={field.kind === 'date' ? 'date' : field.kind === 'number' ? 'number' : 'text'}
                          value={facts[field.key] === undefined ? '' : String(facts[field.key])}
                          onChange={(e) =>
                            setFact(field.key, field.kind === 'number' ? (e.target.value === '' ? undefined : Number(e.target.value)) : e.target.value)
                          }
                          placeholder={field.placeholder}
                          className="h-9 text-[11px]"
                        />
                      )}
                    </Field>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-blue-400/15 bg-blue-500/[0.045] p-3">
            <div className="flex items-start gap-2">
              <ShieldCheck size={14} className="mt-0.5 shrink-0 text-blue-300" />
              <p className="text-[9px] leading-relaxed text-blue-100/65">
                No API key is needed. The investigation runs on a deterministic local rules and retrieval engine, clearly
                labelled as simulation. Your uploaded files are parsed in memory and never transmitted.
              </p>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}

export function NewCaseLauncher({ label = 'New case' }: { label?: string }) {
  const [open, setOpen] = useState(false);
  const role = useAppStore((s) => s.settings.officer.role);
  const addToast = useAppStore((s) => s.addToast);
  const isAuditor = role === 'auditor';
  return (
    <>
      <Button
        variant="primary"
        icon={Plus}
        onClick={() => {
          if (isAuditor) {
            addToast({
              tone: 'error',
              title: 'Read-only role',
              description: 'Auditors cannot register new cases. Switch role in Governance.',
            });
            return;
          }
          setOpen(true);
        }}
        title={isAuditor ? 'Auditor role has read-only access' : undefined}
      >
        {label}
      </Button>
      <NewCaseModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}
