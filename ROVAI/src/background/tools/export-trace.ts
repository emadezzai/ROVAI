// export_trace — save an agent task's step-by-step audit log as a file.

import { register } from './registry';
import type { ToolContext } from './context';
import { AgentTraceCollector } from '../agent/trace';
import { sanitizeFilename } from '../../shared/util/download';
import { bytesToBase64 } from '../../shared/util/base64';

export const EXPORT_TRACE_SCHEMA = {
  description:
    'Export an agent task\'s audit log — every step, tool call and result — as ' +
    'a Markdown or JSON file. Use when the user asks "what did the agent do" or ' +
    'wants the task log saved.',
  input_schema: {
    type: 'object' as const,
    properties: {
      taskId: { type: 'string', description: 'Task id. Defaults to the current task.' },
      format: { type: 'string', enum: ['markdown', 'json'], default: 'markdown' },
      fileName: { type: 'string' },
    },
  },
};

export async function exportTraceHandler(
  args: { taskId?: string; format?: string; fileName?: string },
  ctx: ToolContext,
): Promise<unknown> {
  const taskId = args?.taskId || ctx.taskId;
  if (!taskId) return { ok: false, error: 'No task id — nothing to export' };

  const traces = await AgentTraceCollector.getTrace(taskId);
  if (!traces.length) {
    return { ok: false, error: `No trace recorded for task ${taskId}` };
  }

  const format = args?.format === 'json' ? 'json' : 'markdown';
  const text =
    format === 'json'
      ? await AgentTraceCollector.exportTraceJSON(taskId)
      : await AgentTraceCollector.exportTraceMarkdown(taskId);

  const ext = format === 'json' ? 'json' : 'md';
  const fileName = sanitizeFilename(args?.fileName || `agent-audit-${taskId}.${ext}`);
  const mime = format === 'json' ? 'application/json' : 'text/markdown';

  if (typeof chrome === 'undefined' || !chrome.downloads?.download) {
    return { ok: true, simulated: true, fileName, bytes: text.length };
  }

  try {
    const dataUrl = `data:${mime};base64,${bytesToBase64(new TextEncoder().encode(text))}`;
    const downloadId = await chrome.downloads.download({
      url: dataUrl,
      filename: fileName,
      conflictAction: 'uniquify',
    });
    return { ok: true, fileName, bytes: text.length, downloadId };
  } catch (err) {
    return { ok: false, error: `Download failed: ${String(err)}` };
  }
}

register('export_trace', EXPORT_TRACE_SCHEMA, exportTraceHandler);
