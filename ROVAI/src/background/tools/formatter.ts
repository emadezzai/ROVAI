export function countTokensRough(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / 4);
}

export function formatForLLM(result: unknown, toolName: string): string {
  if (result === undefined || result === null) {
    return `[${toolName}] Success (no output).`;
  }

  if (typeof result === 'string') {
    return result;
  }

  if (typeof result === 'number' || typeof result === 'boolean') {
    return String(result);
  }

  try {
    return JSON.stringify(result, null, 2);
  } catch {
    return String(result);
  }
}
