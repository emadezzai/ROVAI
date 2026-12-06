import { formatForLLM, countTokensRough } from '../tools/formatter';

export interface FormattedObservation {
  success: boolean;
  content: string;
  isError: boolean;
  error?: string;
  tokenEstimate: number;
}

const MAX_OBSERVATION_CHARS = 24000;

export function formatObservation(
  toolName: string,
  rawResult: unknown,
  error?: Error | string | null,
): FormattedObservation {
  if (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    const content = `Tool error in [${toolName}]: ${errorMsg}`;
    return {
      success: false,
      isError: true,
      error: errorMsg,
      content,
      tokenEstimate: countTokensRough(content),
    };
  }

  let formatted = formatForLLM(rawResult, toolName);

  if (formatted.length > MAX_OBSERVATION_CHARS) {
    formatted =
      formatted.slice(0, MAX_OBSERVATION_CHARS) +
      `\n... [Output truncated. Total characters was ${formatted.length}]`;
  }

  const failed = Boolean(
    rawResult && typeof rawResult === 'object' && (rawResult as { ok?: unknown }).ok === false,
  );
  return {
    success: !failed,
    isError: failed,
    content: formatted,
    tokenEstimate: countTokensRough(formatted),
  };
}
