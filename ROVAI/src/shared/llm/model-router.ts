// Turn routing — when the user picks "Auto", send cheap turns to the Fast slot and heavy turns to
// the Chat slot. Heuristic only; no extra LLM call. Which model sits in each slot is the user's choice.

export type RoutedSlot = 'fast' | 'chat';

const HEAVY_HINTS = [
  'research', 'analyze', 'analyse', 'compare', 'code', 'debug', 'refactor',
  'implement', 'architecture', 'deep dive', 'report', 'essay', 'legal',
  'medical', 'financial', 'ابحث', 'حلل', 'قارن', 'كود', 'تقرير', 'دراسة',
];

const SHORT_LEN = 300;
const LONG_LEN = 1500;

export interface RouteInput {
  /** The user's message text. */
  text: string;
  /** Attachments (images/files) — need the vision-capable model. */
  hasAttachments?: boolean;
  /** A tools-scoped skill or agent run — always the main model. */
  isAgentTask?: boolean;
  /** Skill-provided model override wins over everything (`entryId:modelId`). */
  skillModel?: string;
}

export interface Route {
  slot: RoutedSlot;
  /** Explicit `entryId:modelId` when a skill pins one. */
  model?: string;
}

export function routeTurn(input: RouteInput): Route {
  if (input.skillModel) return { slot: 'chat', model: input.skillModel };
  if (input.isAgentTask || input.hasAttachments) return { slot: 'chat' };

  const text = input.text.trim();
  if (text.length >= LONG_LEN) return { slot: 'chat' };

  const lower = text.toLowerCase();
  if (HEAVY_HINTS.some((h) => lower.includes(h))) return { slot: 'chat' };

  if (text.length <= SHORT_LEN) return { slot: 'fast' };

  // Mid-length: main model only if it looks multi-part (lists, multiple questions).
  const questionMarks = (text.match(/[?؟]/g) ?? []).length;
  if (questionMarks >= 2) return { slot: 'chat' };

  return { slot: 'fast' };
}
