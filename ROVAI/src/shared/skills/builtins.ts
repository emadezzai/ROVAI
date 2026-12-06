import type { Skill } from './schema';

// Ships with the extension. A user can override any of these (same slug) or
// disable them; overrides live in IndexedDB and win over the defaults.
function b(
  slug: string,
  icon: string,
  name: string,
  description: string,
  instructions: string,
  extra: Partial<Skill> = {},
): Skill {
  return {
    id: `builtin:${slug}`,
    slug,
    name,
    description,
    icon,
    invocation: 'both',
    kind: 'prompt',
    instructions,
    matches: [],
    excludeMatches: [],
    siteOnly: false,
    suggest: true,
    surfaces: {
      contextMenu: [],
      inline: false,
      omnibox: true,
      ntp: false,
    },
    files: [],
    requires: { mcp: [] },
    output: { format: 'text', columns: [] },
    reviewedCapabilities: [],
    steps: [],
    args: [],
    builtin: true,
    enabled: true,
    scope: 'user',
    createdAt: 0,
    updatedAt: 0,
    ...extra,
  };
}

export const BUILTIN_SKILLS: Skill[] = [
  b(
    'summarize',
    'doc-text',
    'Summarize',
    'Distill the current page into concise bullet points and a one-line takeaway. Use when asking for a summary or TL;DR.',
    'The user wants a summary of the current page. Give the key points and takeaways as tight bullet points, then a one-line bottom line. Embed the relevant page images with [[img:N]] where they help. Answer in the user\'s language.',
    {
      surfaces: { contextMenu: ['selection'], inline: true, omnibox: true, ntp: false },
    },
  ),
  b(
    'explain',
    'lightbulb',
    'Explain',
    'Explain the current page or topic in plain language without jargon. Use when the user asks what a page means or wants a clear breakdown.',
    'Explain what the current page is about in clear, simple terms — no jargon, short paragraphs. Use the page figures ([[img:N]]) where they clarify. Answer in the user\'s language.',
    {
      surfaces: { contextMenu: ['selection'], inline: true, omnibox: true, ntp: false },
    },
  ),
  b(
    'ex-egy',
    'chat',
    'شرح بالعامية',
    'Explain the current page in Egyptian colloquial Arabic with short sentences. Use when the user asks to explain in Egyptian Arabic or عامية.',
    'اشرح محتوى الصفحة الحالية بالعامية المصرية، بجُمل قصيرة وبدون مصطلحات معقدة، كأنك بتشرح لصاحبك. استخدم صور الصفحة ([[img:N]]) لو بتوضّح الفكرة.',
  ),
  b(
    'eli5',
    'lightbulb',
    "Explain like I'm 10",
    'Explain the current page using very short sentences and everyday words for a beginner. Use when the user asks for ELI5 or beginner explanation.',
    "Explain the current page as if to a curious 10-year-old: very short sentences, everyday words, one idea at a time. Answer in the user's language.",
  ),
  b(
    'analogy',
    'puzzle',
    'Explain with analogies',
    'Explain complex concepts on the current page using concrete everyday analogies. Use when the user asks for analogies or metaphors.',
    "Explain the current page using concrete analogies from everyday life so it just clicks. Lead with one strong metaphor, then unpack it. Answer in the user's language.",
  ),
  b(
    'translate',
    'globe',
    'Translate',
    'Convert selected passages or page copy into the target language you ask for while keeping tone and layout.',
    'Translate the selected text (or, if nothing is selected, the main content of the page) into the language the user asks for. If they did not specify a target language, ask which language. Preserve meaning and tone; keep formatting.',
    {
      userTemplate: 'Translate this:\n{{input}}',
      surfaces: { contextMenu: ['selection'], inline: true, omnibox: true, ntp: false },
    },
  ),
  b(
    'extract',
    'table',
    'Extract data',
    'Extract concrete facts, numbers, dates, names, and definitions from the current page as a compact list. Use when pulling structured facts.',
    'Extract the concrete facts, figures, dates, names and definitions from the current page. Return them grouped and as a compact list — no prose. Answer in the user\'s language.',
  ),
  b(
    'keypoints',
    'list',
    'Key points',
    'List only the most important highlights of the current page ordered by priority without filler. Use for main takeaways.',
    'List only the key points of the current page as short bullets, most important first. No intro, no conclusion. Answer in the user\'s language.',
  ),
  b(
    'rewrite',
    'edit',
    'Rewrite',
    'Rephrase or polish user copy to match a requested tone, length, or clarity goal. Use when revising a draft.',
    'Rewrite the text the user provides. If they name a tone or length (shorter, formal, friendlier…), follow it; otherwise make it clearer and tighter while keeping the meaning. Return only the rewritten text.',
    { userTemplate: 'Rewrite this:\n{{input}}' },
  ),
  b(
    'research',
    'search',
    'Deep Research',
    'Plan sub-questions, search multiple web sources, read primary pages, and synthesize a cited report. Use for deep research.',
    '',
    {
      kind: 'tools',
      allowedTools: [
        'search_web',
        'get_url_content',
        'browser_get_url_content',
        'browser_read',
        'open_page',
        'ask_user',
        'create_file',
        'export_conversation',
      ],
      instructions: `Deep research protocol. Follow it strictly:

1. PLAN — restate the question as 2-4 sub-questions.
2. SEARCH — call search_web for each sub-question with different phrasings. Prefer primary sources, official docs, and recent material.
3. READ — fetch the top 3-6 distinct sources with get_url_content. Do not rely on snippets alone.
4. SYNTHESIZE — write a structured report: one-line answer first, then sections per sub-question. Every factual claim gets an inline citation like [1], [2].
5. SOURCES — end with a "Sources" section listing every cited URL with its title. If sources disagree, say so explicitly.

If the topic is ambiguous, ask the user (ask_user) before searching. Answer in the user's language.`,
      userTemplate: 'Research this topic thoroughly:\n{{input}}',
    },
  ),
];
