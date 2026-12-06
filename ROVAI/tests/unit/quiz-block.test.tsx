import { describe, it, expect } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { QuizBlock } from '../../src/sidecar/components/QuizBlock';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('QuizBlock component', () => {
  const sampleQuestions = [
    {
      question: 'ما هي وظيفة ReAct pattern في الوكلاء؟',
      options: ['Reasoning and Acting', 'React UI library', 'Reactive Programming'],
      answer: 0,
      explanation: 'ReAct تعني التفكير ثم اتخاذ الفعل.',
    },
  ];

  it('renders question and options with letters', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<QuizBlock questions={sampleQuestions} />);
    });

    expect(container.textContent).toContain('ما هي وظيفة ReAct pattern');
    const options = container.querySelectorAll('.quiz-opt');
    expect(options).toHaveLength(3);
    expect(options[0].textContent).toContain('A');
    expect(options[0].textContent).toContain('Reasoning and Acting');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('handles correct answer selection and applies classes', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<QuizBlock questions={sampleQuestions} />);
    });

    const options = container.querySelectorAll<HTMLButtonElement>('.quiz-opt');
    await act(async () => {
      options[0].click(); // correct answer (index 0)
    });

    expect(options[0].classList.contains('correct')).toBe(true);
    const verdict = container.querySelector('.quiz-verdict.ok');
    expect(verdict).not.toBeNull();
    expect(verdict?.textContent).toContain('إجابة ممتازة وصحيحة');
    expect(verdict?.textContent).toContain('ReAct تعني التفكير ثم اتخاذ الفعل');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('handles wrong answer selection and reveals correct answer', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<QuizBlock questions={sampleQuestions} />);
    });

    const options = container.querySelectorAll<HTMLButtonElement>('.quiz-opt');
    await act(async () => {
      options[1].click(); // wrong answer (index 1)
    });

    expect(options[1].classList.contains('wrong')).toBe(true);
    expect(options[0].classList.contains('correct')).toBe(true); // revealed
    const verdict = container.querySelector('.quiz-verdict.bad');
    expect(verdict).not.toBeNull();
    expect(verdict?.textContent).toContain('الإجابة الصحيحة هي (A)');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
