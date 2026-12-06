import React from 'react';

// Rough estimate: ~4 chars per token. Matches the SW's countTokensRough.
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

const WINDOWS: Array<[RegExp, number]> = [
  [/minimax-m3/i, 1_000_000],
  [/gemini/i, 1_000_000],
  [/gpt-4\.1|gpt-5/i, 400_000],
  [/claude/i, 200_000],
  [/minimax-m2/i, 204_800],
  [/deepseek|qwen|mistral|llama|grok/i, 128_000],
];

/** Approximate window by model family; unknown models assume a conservative 128k. */
export function contextWindowFor(model: string): number {
  return WINDOWS.find(([re]) => re.test(model))?.[1] ?? 128_000;
}

export interface ContextMeterProps {
  used: number;
  window: number;
  locale: 'en' | 'ar';
}

export const ContextMeter: React.FC<ContextMeterProps> = ({ used, window: win, locale }) => {
  if (used <= 0) return null;
  const pct = Math.min(100, Math.round((used / win) * 100));
  const warn = pct >= 80;
  return (
    <div
      className={`context-meter${warn ? ' context-meter--warn' : ''}`}
      title={`~${used.toLocaleString()} / ${win.toLocaleString()} tokens`}
      role="meter"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={locale === 'ar' ? 'استهلاك السياق' : 'Context usage'}
    >
      <div className="context-meter-fill" style={{ width: `${pct}%` }} />
    </div>
  );
};
