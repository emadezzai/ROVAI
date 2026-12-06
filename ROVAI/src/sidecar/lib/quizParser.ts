export interface QuizQuestion {
  question: string;
  options: string[];
  answer: number; // 0-indexed correct option
  explanation?: string;
}

/**
 * Safely extracts and parses quiz data from a raw string inside a ```quiz block.
 * Handles JSON format (object or array) as well as human-readable markdown format.
 */
export function parseQuizBlock(raw: string): QuizQuestion[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  // 1. Try parsing as JSON first
  try {
    // Strip markdown code fences if wrapped inside
    const cleanJson = trimmed.replace(/^```(?:json|quiz)?\s*/i, '').replace(/\s*```$/, '').trim();
    const parsed = JSON.parse(cleanJson);
    if (Array.isArray(parsed)) {
      return normalizeQuestions(parsed);
    }
    if (parsed && typeof parsed === 'object') {
      if (Array.isArray(parsed.questions)) {
        return normalizeQuestions(parsed.questions);
      }
      if (typeof parsed.question === 'string' && Array.isArray(parsed.options)) {
        return normalizeQuestions([parsed]);
      }
    }
  } catch {
    // Not valid JSON, proceed to text/markdown parsing
  }

  // 2. Text/Markdown fallback parser
  return parseMarkdownQuiz(trimmed);
}

function normalizeQuestions(items: unknown[]): QuizQuestion[] {
  const result: QuizQuestion[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const q = item as Record<string, unknown>;
    const question = typeof q.question === 'string' ? q.question.trim() : '';
    if (!question) continue;

    let options: string[] = [];
    if (Array.isArray(q.options)) {
      options = q.options.map((o) => String(o).trim()).filter(Boolean);
    }
    if (options.length < 2) continue;

    // Some models emit `correct` (index, letter, or the option text itself)
    // instead of `answer`.
    const rawAnswer = q.answer ?? q.correct ?? q.correctAnswer;
    let answer = -1;
    if (typeof rawAnswer === 'number' && rawAnswer >= 0 && rawAnswer < options.length) {
      answer = rawAnswer;
    } else if (typeof rawAnswer === 'string') {
      const trimmed = rawAnswer.trim();
      const byText = options.findIndex(
        (o) => o === trimmed || o.replace(/^[A-Dأ-ه][).:-]\s*/i, '').trim() === trimmed,
      );
      if (byText >= 0) {
        answer = byText;
      } else {
        const parsedAns = parseInt(trimmed, 10);
        if (Number.isFinite(parsedAns) && parsedAns >= 0 && parsedAns < options.length) {
          answer = parsedAns;
        } else {
          const letterIdx = trimmed.toUpperCase().charCodeAt(0) - 65;
          if (letterIdx >= 0 && letterIdx < options.length) answer = letterIdx;
        }
      }
    }
    if (answer < 0) answer = 0;

    const explanation = typeof q.explanation === 'string' ? q.explanation.trim() : undefined;
    result.push({ question, options, answer, explanation });
  }
  return result;
}

function parseMarkdownQuiz(text: string): QuizQuestion[] {
  const lines = text.split('\n');
  const questions: QuizQuestion[] = [];
  let curQ: string | null = null;
  let curOptions: string[] = [];
  let curAnswer = 0;
  let curExplanation: string | undefined;

  const flush = () => {
    if (curQ && curOptions.length >= 2) {
      questions.push({
        question: curQ,
        options: curOptions,
        answer: curAnswer,
        explanation: curExplanation,
      });
    }
    curQ = null;
    curOptions = [];
    curAnswer = 0;
    curExplanation = undefined;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Detect question line: Q:, Q1:, 1., or Question:
    const qMatch = line.match(/^(?:Q\d*[:.]?|Question\s*\d*[:.]?|\d+[.:])\s*(.*)/i);
    if (qMatch && !line.match(/^[A-D][).:]/i)) {
      flush();
      curQ = qMatch[1] || line;
      continue;
    }

    // Detect option: A), A., - A), [A], etc.
    const optMatch = line.match(/^[-\s*]*([A-D])[).:\s]\s*(.*)/i);
    if (optMatch && curQ) {
      let optText = optMatch[2].trim();
      if (/\[(?:correct|x|\*)\]/i.test(optText)) {
        curAnswer = curOptions.length;
        optText = optText.replace(/\[(?:correct|x|\*)\]/i, '').trim();
      }
      curOptions.push(optText);
      continue;
    }

    // Detect explanation / answer
    const expMatch = line.match(/^(?:Explanation|التفسير|الشرح|Answer|الإجابة)[:\s]\s*(.*)/i);
    if (expMatch && curQ) {
      const expVal = expMatch[1].trim();
      if (/^[A-D]$/i.test(expVal)) {
        const letterIdx = expVal.toUpperCase().charCodeAt(0) - 65;
        if (letterIdx >= 0) curAnswer = letterIdx;
      } else {
        curExplanation = expVal;
      }
      continue;
    }

    // If we have a question but no options yet, append to question
    if (curQ && curOptions.length === 0) {
      curQ += ' ' + line;
    } else if (curExplanation) {
      curExplanation += ' ' + line;
    }
  }

  flush();
  return questions;
}
