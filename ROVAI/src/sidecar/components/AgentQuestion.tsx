import React, { useState } from 'react';
import type { ApprovalCardState, ConversationState } from '../state/types';

export interface AgentQuestionProps {
  pendingPrompt: NonNullable<ConversationState['pendingPrompt']>;
  locale: 'en' | 'ar';
  onAnswer: (promptId: string, answer: string) => void;
  onDismiss: (promptId: string) => void;
}

export interface ApprovalCardProps {
  approval: ApprovalCardState;
  locale: 'en' | 'ar';
  onRespond: (
    approvalId: string,
    decision: { choice: 'approve' | 'skip' | 'stop'; remembered?: boolean; edits?: Record<string, string> },
  ) => void;
}

export function ApprovalCard({ approval, locale, onRespond }: ApprovalCardProps): React.JSX.Element {
  const [remembered, setRemembered] = useState(false);
  const [edits, setEdits] = useState<Record<string, string>>({});

  return (
    <div className="agent-question skill-approval-card" data-testid="skill-approval-card" role="group" aria-label={approval.title}>
      <div className="agent-question-text">{approval.title}</div>
      {approval.fields.length > 0 && (
        <dl className="skill-approval-fields">
          {approval.fields.map((f) => (
            <div key={f.label} className="skill-approval-field">
              <dt>{f.label}</dt>
              <dd>
                {f.editable ? (
                  <input
                    className="agent-question-input"
                    value={edits[f.label] ?? f.value}
                    onChange={(e) => setEdits((prev) => ({ ...prev, [f.label]: e.target.value }))}
                  />
                ) : (
                  <code>{f.value}</code>
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {approval.rows && approval.rows.length > 0 && (
        <table className="skill-approval-rows">
          <tbody>
            {approval.rows.map((r, i) => (
              <tr key={i}>
                {r.map((cell, j) => (
                  <td key={j}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {approval.allowRemember !== false && (
        <label className="skill-approval-remember">
          <input
            type="checkbox"
            data-testid="skill-approval-remember"
            checked={remembered}
            onChange={(e) => setRemembered(e.target.checked)}
          />
          <span>
            {locale === 'ar'
              ? 'لا تسألني مرة أخرى لهذه المهارة وهذه الأداة'
              : "Don't ask again for this skill and tool"}
          </span>
        </label>
      )}
      <div className="agent-question-row">
        <button
          type="button"
          className="agent-question-send"
          data-testid="skill-approval-approve"
          onClick={() => onRespond(approval.approvalId, { choice: 'approve', remembered, edits })}
        >
          {locale === 'ar' ? 'موافقة' : 'Approve'}
        </button>
        <button
          type="button"
          className="agent-question-dismiss"
          data-testid="skill-approval-skip"
          onClick={() => onRespond(approval.approvalId, { choice: 'skip' })}
        >
          {locale === 'ar' ? 'تخطي' : 'Skip'}
        </button>
        <button
          type="button"
          className="agent-question-dismiss"
          data-testid="skill-approval-stop"
          onClick={() => onRespond(approval.approvalId, { choice: 'stop' })}
        >
          {locale === 'ar' ? 'إيقاف' : 'Stop'}
        </button>
      </div>
    </div>
  );
}

export function AgentQuestion({ pendingPrompt, locale, onAnswer, onDismiss }: AgentQuestionProps): React.JSX.Element {
  const [answer, setAnswer] = useState('');

  const submit = () => {
    const text = answer.trim();
    if (!text) return;
    onAnswer(pendingPrompt.promptId, text);
    setAnswer('');
  };

  return (
    <div className="agent-question" role="group" aria-label={locale === 'ar' ? 'سؤال من المساعد' : 'Agent question'}>
      <div className="agent-question-text">{pendingPrompt.question}</div>
      <div className="agent-question-row">
        <input
          className="agent-question-input"
          type="text"
          value={answer}
          placeholder={locale === 'ar' ? 'اكتب إجابتك…' : 'Type your answer…'}
          onChange={(e) => setAnswer(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit();
          }}
          autoFocus
        />
        <button type="button" className="agent-question-send" onClick={submit} disabled={!answer.trim()}>
          {locale === 'ar' ? 'إرسال' : 'Send'}
        </button>
        <button
          type="button"
          className="agent-question-dismiss"
          onClick={() => onDismiss(pendingPrompt.promptId)}
          aria-label={locale === 'ar' ? 'تخطي' : 'Skip'}
        >
          {locale === 'ar' ? 'تخطي' : 'Skip'}
        </button>
      </div>
    </div>
  );
}
