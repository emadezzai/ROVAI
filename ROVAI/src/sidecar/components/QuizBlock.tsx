import React, { useState } from 'react';
import type { QuizQuestion } from '../lib/quizParser';

export interface QuizBlockProps {
  questions: QuizQuestion[];
  title?: string;
}

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export const QuizBlock: React.FC<QuizBlockProps> = ({ questions, title }) => {
  const [userAnswers, setUserAnswers] = useState<Record<number, number>>({});
  const [collapsed, setCollapsed] = useState(false);

  if (!questions || questions.length === 0) return null;

  const answeredCount = Object.keys(userAnswers).length;
  const correctCount = Object.entries(userAnswers).filter(
    ([idx, ans]) => questions[Number(idx)]?.answer === ans,
  ).length;

  const handleSelect = (qIdx: number, optIdx: number) => {
    if (userAnswers[qIdx] !== undefined) return; // already answered
    setUserAnswers((prev) => ({ ...prev, [qIdx]: optIdx }));
  };

  return (
    <div className="quiz-block" dir="auto">
      <button
        type="button"
        className="quiz-head"
        onClick={() => setCollapsed((v) => !v)}
        aria-expanded={!collapsed}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
          <span>🧠</span>
          <span>{title || 'اختبر تركيزك في هذا الجزء'}</span>
        </span>
        <span style={{ fontSize: '11.5px', opacity: 0.8, fontWeight: 500 }}>
          {answeredCount > 0
            ? `${correctCount}/${questions.length} صحيحة`
            : `${questions.length} أسئلة`}
          {' '}{collapsed ? '▼' : '▲'}
        </span>
      </button>

      {!collapsed &&
        questions.map((q, qIdx) => {
          const selected = userAnswers[qIdx];
          const hasAnswered = selected !== undefined;
          const isCorrect = hasAnswered && selected === q.answer;

          return (
            <div key={`q-${qIdx}`} className="quiz-item">
              <div className="quiz-q">
                {questions.length > 1 ? `${qIdx + 1}. ` : ''}
                {q.question}
              </div>

              <div className="quiz-options">
                {q.options.map((opt, optIdx) => {
                  const letter = LETTERS[optIdx] || String(optIdx + 1);
                  let optClass = 'quiz-opt';
                  if (hasAnswered) {
                    if (optIdx === q.answer) {
                      optClass += ' correct';
                    } else if (optIdx === selected) {
                      optClass += ' wrong';
                    }
                  }

                  return (
                    <button
                      key={`opt-${optIdx}`}
                      type="button"
                      className={optClass}
                      disabled={hasAnswered}
                      onClick={() => handleSelect(qIdx, optIdx)}
                    >
                      <span className="quiz-letter">{letter}</span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>

              {hasAnswered && (
                <div className={`quiz-verdict ${isCorrect ? 'ok' : 'bad'}`}>
                  {isCorrect ? '✅ إجابة ممتازة وصحيحة!' : `❌ الإجابة الصحيحة هي (${LETTERS[q.answer]}).`}
                  {q.explanation ? ` ${q.explanation}` : ''}
                </div>
              )}
            </div>
          );
        })}
    </div>
  );
};
