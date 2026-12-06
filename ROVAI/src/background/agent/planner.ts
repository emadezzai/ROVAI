import { AGENT_SYSTEM_PROMPT } from '../../shared/llm/prompts';

export interface SystemContextOptions {
  activeTabUrl?: string;
  selectedText?: string;
  tokensUsed?: number;
  customInstructions?: string;
  memoriesBlock?: string;
}

export function buildAgentSystemContext(options: SystemContextOptions = {}): string {
  const activeTabUrl = options.activeTabUrl || '(none)';
  const selectedText = options.selectedText || '(none)';
  const tokensUsed = options.tokensUsed ?? 0;

  const basePrompt = AGENT_SYSTEM_PROMPT
    .replace('{pageContext}', activeTabUrl)
    .replace('{selection}', selectedText);

  const customBlock = options.customInstructions
    ? `\nCustom instructions:\n${options.customInstructions}`
    : '';
  const memoriesBlock = options.memoriesBlock ? `\n\n${options.memoriesBlock}` : '';

  return `Current time: ${new Date().toISOString()}
Active tab: ${activeTabUrl}
Selected text: ${selectedText}
Task history: ${tokensUsed} tokens used

${basePrompt}${customBlock}${memoriesBlock}`.trim();
}

export interface PlanStep {
  step: number;
  description: string;
}

export function createInitialPlan(initialPrompt: string): PlanStep[] {
  const promptLower = initialPrompt.toLowerCase();

  if (promptLower.includes('history') || promptLower.includes('bookmark')) {
    return [
      { step: 1, description: 'Search browser data for relevant records' },
      { step: 2, description: 'Inspect matching links and navigate or summarize findings' },
      { step: 3, description: 'Provide complete answer to user' },
    ];
  }

  if (promptLower.startsWith('open ') || promptLower.includes('navigate to')) {
    return [
      { step: 1, description: 'Open requested target URL or browser tab' },
      { step: 2, description: 'Read page contents or interact with requested elements' },
      { step: 3, description: 'Verify completion and report result' },
    ];
  }

  return [
    { step: 1, description: 'Inspect active browser state and read page context if needed' },
    { step: 2, description: 'Execute necessary browser tool actions step by step' },
    { step: 3, description: 'Synthesize final output for user' },
  ];
}
