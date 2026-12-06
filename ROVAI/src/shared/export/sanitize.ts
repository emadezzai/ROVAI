/**
 * Strips tool-call junk the model sometimes types as TEXT inside a lesson
 * answer (it emits `<tool_call>`/```browser_read``` syntax even when tools are
 * disabled). Course documents must stay pure explanation (feature 005, D-11).
 * Shared by the sidecar document view and the print/PDF pipeline.
 */
export function sanitizeCourseMarkdown(text: string): string {
  let clean = text
    .replace(/<tool_call>[\s\S]*?<\/tool_call>/g, '')
    .replace(/```(?:tool_call|tool_use|function_call|browser_\w+|page_snapshot)\b[\s\S]*?```/g, '')
    .replace(/<\/?(?:browser_\w+|page_snapshot|tool_\w+)[^>]*>/g, '')
    .replace(/^(?:I'll|Let me|Now I'll)[^\n]*(?:read|snapshot|page|tool)[^\n]*$/gim, '');

  // Old agent-loop responses can contain the same lesson repeatedly after an
  // injected reflection. Keep the first complete explanation only.
  const reflection = clean.search(/\n(?:I notice the user|The user asked|AGENT_REFLECTION_REQUIRED|The system reminder)\b/i);
  if (reflection > 0) clean = clean.slice(0, reflection);
  const headings = [...clean.matchAll(/#{1,6}[^\n]*الدرس\s+\d+\s+من\s+\d+[^\n]*/gmu)];
  if (headings.length > 1 && headings[1].index != null) clean = clean.slice(0, headings[1].index);

  return clean.replace(/\n{3,}/g, '\n\n').trim();
}
