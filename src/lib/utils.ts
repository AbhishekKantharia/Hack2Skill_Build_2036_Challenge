import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

let counter = 0;
export function uid(prefix = 'id'): string {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}

export const NOW = () => new Date();

export function isoNow(): string {
  return new Date().toISOString();
}

export function addDays(days: number, from: Date = new Date()): string {
  const d = new Date(from);
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

export function addHours(hours: number, from: Date = new Date()): string {
  const d = new Date(from);
  d.setHours(d.getHours() + hours);
  return d.toISOString();
}

export function daysAgo(days: number, hours = 0): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(d.getHours() - hours);
  return d.toISOString();
}

/** Tiny deterministic 53-bit hash, rendered as 16 hex characters. */
export function stableHash(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i += 1) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return (h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')).slice(0, 16);
}

export function auditHash(prevHash: string, seq: number, ts: string, action: string, detail: string): string {
  return stableHash(`${prevHash}|${seq}|${ts}|${action}|${detail}`);
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function formatDate(iso: string | undefined, opts?: Intl.DateTimeFormatOptions): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...opts,
  });
}

export function formatDateTime(iso: string | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatTime(iso: string | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function relativeTime(iso: string | undefined): string {
  if (!iso) return '—';
  const delta = Date.now() - new Date(iso).getTime();
  const mins = Math.round(delta / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(iso);
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
}

export function inr(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);
}

export function compactInr(value: number): string {
  if (value >= 10000000) return `₹${(value / 10000000).toFixed(1)} Cr`;
  if (value >= 100000) return `₹${(value / 100000).toFixed(1)} L`;
  if (value >= 1000) return `₹${(value / 1000).toFixed(0)}k`;
  return `₹${value}`;
}

export function formatHours(hours: number): string {
  if (hours < 1) return `${Math.round(hours * 60)}m`;
  if (hours < 48) return `${hours.toFixed(1)}h`;
  return `${(hours / 24).toFixed(1)}d`;
}

export function formatMs(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function pct(value: number, digits = 0): string {
  return `${(value * 100).toFixed(digits)}%`;
}

export function businessDaysBetween(a: string, b: string): number {
  const start = new Date(a);
  const end = new Date(b);
  let count = 0;
  const cur = new Date(start);
  while (cur < end && count < 400) {
    const day = cur.getDay();
    if (day !== 0 && day !== 6) count += 1;
    cur.setDate(cur.getDate() + 1);
  }
  return count;
}

export function hoursBetween(a: string, b: string): number {
  return Math.abs(new Date(b).getTime() - new Date(a).getTime()) / 3600000;
}

export function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ── PII redaction ────────────────────────────────────────────────────────────

const KEEP_TOKENS = new Set(['pvt', 'ltd', 'llp', 'inc', 'and', 'of', 'the']);

export function maskName(name: string): string {
  return name
    .split(/\s+/)
    .map((token, idx) => {
      if (!token) return token;
      if (KEEP_TOKENS.has(token.toLowerCase().replace(/[^a-z]/g, ''))) return token;
      if (idx > 0 && token.length <= 3) return token[0] + '•'.repeat(token.length - 1);
      return token[0] + '•'.repeat(Math.min(7, Math.max(3, token.length - 1)));
    })
    .join(' ');
}

export function maskValue(value: string): string {
  if (value.length <= 4) return '•'.repeat(value.length);
  return `${value.slice(0, 2)}${'•'.repeat(Math.min(10, value.length - 4))}${value.slice(-2)}`;
}

export function redactPII(text: string): string {
  return text
    .replace(/\b[A-Z]{5}[0-9]{4}[A-Z]\b/g, (m) => `${m.slice(0, 2)}••••••${m.slice(-1)}`)
    .replace(/\b\d{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]{3}\b/g, (m) => `••••••••••••${m.slice(-3)}`)
    .replace(/\b[0-9]{4}\s?[0-9]{4}\s?[0-9]{4}\b/g, '•••• •••• ••••')
    .replace(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, '•••••@•••••')
    .replace(/(?<!\d)(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}(?!\d)/g, '+91 ••••• •••••')
    .replace(/\bACC[- ]?\d{6,}\b/gi, 'ACC-••••••')
    .replace(/(\b(?:Applicant|Legal|Buyer)\s+Name:\s*)([^\n,]+)/gi, '$1••••• [redacted]')
    .replace(/(\bApplicant:\s*)([^\n,]+)/gi, '$1••••• [redacted]')
    .replace(/((?:\b(?:Premises|GST|Registered|Residential|Mailing)\s+)?Address\s*:\s*)([^\n]+)/gi, '$1••••• [address redacted]')
    .replace(/(,\s*address\s+)([^.;\n]+)/gi, '$1••••• [address redacted]');
}
