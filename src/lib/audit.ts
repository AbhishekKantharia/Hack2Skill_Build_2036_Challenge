import type { AuditEntry } from '@/types';
import { auditHash, stableHash } from '@/lib/utils';

export const GENESIS_HASH = 'GENESIS-AGENTGRID-0000';

export type AuditDraft = Omit<AuditEntry, 'id' | 'seq' | 'hash' | 'prevHash' | 'ts'> & { ts?: string };

export function makeAuditEntry(previous: AuditEntry | undefined, draft: AuditDraft): AuditEntry {
  const seq = previous ? previous.seq + 1 : 0;
  const prevHash = previous?.hash ?? GENESIS_HASH;
  const ts = draft.ts ?? new Date().toISOString();
  const action = draft.action;
  const detail = draft.detail;
  const hash = auditHash(prevHash, seq, ts, action, detail);
  return {
    ...draft,
    ts,
    id: `aud-${String(seq).padStart(5, '0')}-${stableHash(`${prevHash}${action}`).slice(0, 4)}`,
    seq,
    prevHash,
    hash,
  };
}

export interface ChainVerification {
  valid: boolean;
  checked: number;
  brokenAtSeq: number | null;
  message: string;
}

export function verifyAuditChain(entries: AuditEntry[]): ChainVerification {
  const sorted = [...entries].sort((a, b) => a.seq - b.seq);
  let prev = GENESIS_HASH;
  for (const entry of sorted) {
    const expected = auditHash(prev, entry.seq, entry.ts, entry.action, entry.detail);
    if (entry.prevHash !== prev || entry.hash !== expected) {
      return {
        valid: false,
        checked: sorted.indexOf(entry),
        brokenAtSeq: entry.seq,
        message: `Hash chain broken at entry #${entry.seq}. The record may have been altered.`,
      };
    }
    prev = entry.hash;
  }
  return {
    valid: true,
    checked: sorted.length,
    brokenAtSeq: null,
    message: `${sorted.length} entries verified across a continuous SHA-style hash chain.`,
  };
}
