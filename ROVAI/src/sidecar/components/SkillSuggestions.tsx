import React from 'react';
import type { Skill } from '../../shared/skills/schema';
import { hostOfUrl } from '../../shared/skills/match';
import { SkillIcon } from '../../shared/ui/icons/skill-icons';

export interface SkillSuggestionsProps {
  tabUrl?: string;
  suggestions: Skill[];
  muted: boolean;
  onRunSkill: (skill: Skill) => void;
  onMuteSite: () => void;
}

export const SkillSuggestions: React.FC<SkillSuggestionsProps> = ({
  tabUrl,
  suggestions,
  muted,
  onRunSkill,
  onMuteSite,
}) => {
  const host = hostOfUrl(tabUrl);
  if (!host || muted || suggestions.length === 0) return null;

  return (
    <div className="site-suggestions" data-testid="site-skill-suggestions">
      <div className="site-suggestions-label">For {host}</div>
      <div className="site-suggestions-list">
        {suggestions.slice(0, 2).map((s, idx) => (
          <button
            key={s.id}
            type="button"
            className="site-suggestion-row"
            data-testid={`site-suggestion-${s.slug}`}
            onClick={() => onRunSkill(s)}
          >
            <span className="site-suggestion-icon">
              <SkillIcon k={s.icon} size={14} />
            </span>
            <span className="site-suggestion-text">
              <span className="site-suggestion-name">{s.name}</span>
              {s.description && (
                <span className="site-suggestion-desc"> · {s.description}</span>
              )}
            </span>
            <kbd className="kbd">⌥{idx + 1}</kbd>
          </button>
        ))}
      </div>
      <button
        type="button"
        className="site-suggestions-mute"
        data-testid="site-suggestions-mute"
        onClick={onMuteSite}
      >
        Don&apos;t suggest on this site
      </button>
    </div>
  );
};
