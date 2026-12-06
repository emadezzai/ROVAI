export interface DetectedPromptInfo {
  isPrompt: boolean;
  title: string;
}

/**
 * Detects whether a user turn contains an auto-generated prompt (such as "اشرح الدرس",
 * transcript explanations, or structured study prompts) so it can be folded in the UI.
 */
export function detectPrompt(
  content: string,
  options?: { promptTitle?: string; isPrompt?: boolean },
): DetectedPromptInfo {
  if (options?.isPrompt || options?.promptTitle) {
    return {
      isPrompt: true,
      title: options.promptTitle || 'البرومبت: اشرح الدرس',
    };
  }

  const trimmed = (content || '').trim();
  if (!trimmed) return { isPrompt: false, title: '' };

  // 1. Transcript explanation prompts
  if (
    trimmed.startsWith('ده الترانسكربت الكامل للفيديو') ||
    trimmed.includes('اشرح الفيديو شرحًا مباشرًا وتعليميًا شاملًا') ||
    trimmed.includes('قواعد إلزامية للشرح:')
  ) {
    return { isPrompt: true, title: 'البرومبت: اشرح الدرس من الترانسكربت' };
  }

  // 2. Structured section/lesson study prompts
  if (
    trimmed.includes('أنت مرشد ومهندس ذكاء اصطناعي') ||
    trimmed.includes('Concise Senior AI Mentor') ||
    /الدرس رقم \d+/i.test(trimmed) ||
    /الدرس التالي \(\d+/i.test(trimmed) ||
    trimmed.includes('## 🎬 الدرس')
  ) {
    const match = trimmed.match(/الدرس (?:رقم )?(\d+[^:\n]*)/);
    const lessonInfo = match ? ` (${match[1].trim()})` : '';
    return { isPrompt: true, title: `البرومبت: اشرح الدرس${lessonInfo}` };
  }

  // 3. Selection explain prompts
  if (trimmed.startsWith('Explain this:\n\n')) {
    return { isPrompt: true, title: 'Prompt: Explain Selection' };
  }

  // 4. Long structured prompt with rules or instructions
  if (
    trimmed.length > 160 &&
    (trimmed.startsWith('اشرح') || trimmed.startsWith('لخص') || trimmed.startsWith('Explain') || trimmed.startsWith('Summarize')) &&
    (trimmed.includes('\n1.') || trimmed.includes('\n-') || trimmed.includes('قواعد') || trimmed.includes('المطلوب'))
  ) {
    return { isPrompt: true, title: 'البرومبت: اشرح الدرس' };
  }

  return { isPrompt: false, title: '' };
}
