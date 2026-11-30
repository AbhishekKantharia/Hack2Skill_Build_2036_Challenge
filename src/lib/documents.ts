import type { CaseDocument, DocKind } from '@/types';
import { isoNow, stableHash, uid } from '@/lib/utils';

export interface ParsedUpload {
  name: string;
  kind: DocKind;
  sizeKb: number;
  text: string;
  pageCount: number;
  parseStatus: CaseDocument['parseStatus'];
  note?: string;
}

function extension(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : '';
}

export function kindForFile(name: string): DocKind {
  const ext = extension(name);
  if (ext === 'pdf') return 'pdf';
  if (ext === 'docx' || ext === 'doc') return 'docx';
  if (['png', 'jpg', 'jpeg', 'webp', 'tif', 'tiff'].includes(ext)) return 'image';
  return 'txt';
}

export function makeDocument(input: {
  name: string;
  kind: DocKind;
  sizeKb: number;
  text: string;
  pageCount?: number;
  parseStatus?: CaseDocument['parseStatus'];
  note?: string;
}): CaseDocument {
  return {
    id: uid('doc'),
    name: input.name,
    kind: input.kind,
    sizeKb: input.sizeKb,
    uploadedAt: isoNow(),
    text: input.text,
    pageCount:
      input.pageCount ?? Math.max(1, Math.ceil(input.text.split(/\r?\n/).filter(Boolean).length / 30)),
    parseStatus: input.parseStatus ?? (input.text.trim() ? 'parsed' : 'empty'),
    checksum: stableHash(`${input.name}|${input.text}`).slice(0, 12),
    note: input.note,
  };
}

async function parsePdf(buffer: ArrayBuffer): Promise<{ text: string; pageCount: number }> {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: buffer }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i += 1) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const lines = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .filter(Boolean)
      .join(' ');
    pages.push(lines);
  }
  return { text: pages.join('\n\n').trim(), pageCount: doc.numPages };
}

async function parseDocx(buffer: ArrayBuffer): Promise<string> {
  const mammoth = await import('mammoth');
  const result = await mammoth.extractRawText({ arrayBuffer: buffer });
  return result.value.trim();
}

/**
 * Parses an uploaded file in the browser. This is a real text-extraction step:
 * PDFs use pdf.js, DOCX files use mammoth, and plain text is read directly.
 * Images cannot be OCR'd in the demo and are explicitly marked as unreadable
 * rather than being silently treated as evidence.
 */
export async function parseFile(file: File): Promise<CaseDocument> {
  const kind = kindForFile(file.name);
  const sizeKb = Math.max(1, Math.round(file.size / 1024));
  try {
    if (kind === 'pdf') {
      const buffer = await file.arrayBuffer();
      const { text, pageCount } = await parsePdf(buffer);
      return makeDocument({
        name: file.name,
        kind,
        sizeKb,
        text,
        pageCount,
        parseStatus: text.trim() ? 'parsed' : 'empty',
        note: text.trim()
          ? undefined
          : 'No text layer was found. Scanned PDFs require OCR before they can be used as evidence.',
      });
    }
    if (kind === 'docx') {
      const buffer = await file.arrayBuffer();
      const text = await parseDocx(buffer);
      return makeDocument({
        name: file.name,
        kind,
        sizeKb,
        text,
        parseStatus: text.trim() ? 'parsed' : 'empty',
        note: text.trim() ? undefined : 'The document contained no readable text.',
      });
    }
    if (kind === 'image') {
      return makeDocument({
        name: file.name,
        kind,
        sizeKb,
        text: '',
        parseStatus: 'empty',
        note: 'Image uploaded. OCR is not enabled in simulation mode, so this file is recorded as an evidence gap.',
      });
    }
    const text = (await file.text()).trim();
    return makeDocument({
      name: file.name,
      kind: 'txt',
      sizeKb,
      text,
      parseStatus: text ? 'parsed' : 'empty',
      note: text ? undefined : 'The file was empty.',
    });
  } catch (error) {
    return makeDocument({
      name: file.name,
      kind,
      sizeKb,
      text: '',
      parseStatus: 'failed',
      note: `Parsing failed in the browser: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
}
