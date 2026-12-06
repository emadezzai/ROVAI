import { useCallback, useEffect, useState } from 'react';
import { listSkills, type Skill } from '../../shared/skills/registry';
import { SKILL_LIMITS } from '../../shared/skills/limits';

export function useSkills() {
  const [skills, setSkills] = useState<Skill[]>([]);
  const [recentSlugs, setRecentSlugs] = useState<string[]>([]);

  const reload = useCallback(() => {
    listSkills()
      .then(setSkills)
      .catch(() => setSkills([]));
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local
        .get('skills.recent')
        .then((res) => {
          const raw = res?.['skills.recent'] as Record<string, number> | undefined;
          if (!raw || typeof raw !== 'object') {
            setRecentSlugs([]);
            return;
          }
          const cutoff = Date.now() - SKILL_LIMITS.RECENT_WINDOW_MS;
          const ordered = Object.entries(raw)
            .filter(([, ts]) => typeof ts === 'number' && ts >= cutoff)
            .sort((a, b) => b[1] - a[1])
            .map(([slug]) => slug);
          setRecentSlugs(ordered);
        })
        .catch(() => setRecentSlugs([]));
    }
  }, []);

  useEffect(() => {
    reload();
    // Refresh when the options page saves a skill (storage change is coarse but cheap).
    if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) return;
    const onChange = () => reload();
    chrome.storage.onChanged.addListener(onChange);
    return () => chrome.storage.onChanged.removeListener(onChange);
  }, [reload]);

  return { skills, recentSlugs, reload };
}
