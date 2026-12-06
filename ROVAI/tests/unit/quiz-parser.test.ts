import { describe, it, expect } from 'vitest';
import { parseQuizBlock } from '../../src/sidecar/lib/quizParser';

describe('quizParser', () => {
  it('parses JSON format with questions array', () => {
    const raw = JSON.stringify({
      questions: [
        {
          question: 'ما هو مفهوم الوكيل الذكي؟',
          options: ['برنامج نصي ثابت', 'نظام يتخذ قرارات ويستخدم أدوات', 'قاعدة بيانات'],
          answer: 1,
          explanation: 'الوكيل يتميز بالاستقلالية واستخدام الأدوات.',
        },
      ],
    });

    const parsed = parseQuizBlock(raw);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].question).toBe('ما هو مفهوم الوكيل الذكي؟');
    expect(parsed[0].options).toHaveLength(3);
    expect(parsed[0].answer).toBe(1);
    expect(parsed[0].explanation).toBe('الوكيل يتميز بالاستقلالية واستخدام الأدوات.');
  });

  it('handles string answers like "B" or "1"', () => {
    const raw = JSON.stringify([
      {
        question: 'Which model is used?',
        options: ['GPT', 'MiniMax', 'Other'],
        answer: 'B',
      },
    ]);

    const parsed = parseQuizBlock(raw);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].answer).toBe(1); // 'B' -> 1
  });

  it('parses structured markdown format', () => {
    const md = `
Q: ما هو الفرق الجوهري في LangChain؟
A) السلاسل Chains فقط
B) الوكلاء Agents واستخدام الأدوات [correct]
C) الواجهات الرسومية
Explanation: Agents تقرر ديناميكياً مسار التنفيذ.
`;

    const parsed = parseQuizBlock(md);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].question).toContain('ما هو الفرق الجوهري في LangChain؟');
    expect(parsed[0].options).toHaveLength(3);
    expect(parsed[0].answer).toBe(1);
    expect(parsed[0].explanation).toContain('Agents تقرر');
  });

  it('returns empty array on empty or invalid input', () => {
    expect(parseQuizBlock('')).toEqual([]);
    expect(parseQuizBlock('random text without questions')).toEqual([]);
  });
});
