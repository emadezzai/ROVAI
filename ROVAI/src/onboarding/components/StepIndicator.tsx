import React from 'react';

export interface StepIndicatorProps {
  total: number;
  current: number;
  onJump?: (step: number) => void;
  titles?: string[];
}

/** A segmented progress bar: finished segments can be revisited, later ones are locked. */
export const StepIndicator: React.FC<StepIndicatorProps> = ({ total, current, onJump, titles }) => (
  <div className="step-indicator" role="tablist" aria-label="Setup progress">
    {Array.from({ length: total }, (_, i) => {
      const isActive = i === current;
      const isCompleted = i < current;
      const label = titles?.[i] ?? `Step ${i + 1}`;
      return (
        <button
          key={i}
          type="button"
          className={`step-dot ${isActive ? 'active' : ''} ${isCompleted ? 'completed' : ''}`}
          onClick={() => {
            if (onJump && (isCompleted || isActive)) onJump(i);
          }}
          disabled={!onJump || i > current}
          data-testid={`step-dot-${i}`}
          data-active={isActive ? 'true' : 'false'}
          aria-label={`${label}, step ${i + 1} of ${total}`}
          aria-current={isActive ? 'step' : undefined}
          title={label}
        />
      );
    })}
  </div>
);
