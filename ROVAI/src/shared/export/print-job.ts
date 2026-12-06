// Handshake between the export tool / UI and the print page.
// A leaf module on purpose: importing it must not drag tool registration into
// the print bundle.

export const PRINT_JOB_PREFIX = 'export.print.';

export interface PrintTurn {
  role: 'user' | 'assistant';
  content: string;
  timestamp?: number;
}

export interface PrintJob {
  kind?: 'document' | 'conversation';
  title?: string;
  url?: string;
  markdown?: string;
  turns?: PrintTurn[];
  exportedAt?: number;
  locale?: 'ar' | 'en';
}

export function printJobKey(jobId: string): string {
  return `${PRINT_JOB_PREFIX}${jobId}`;
}
