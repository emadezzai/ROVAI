import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { listSkills, type Skill } from '../../shared/skills/registry';
import { orderedSurfaceSkills, readSurfaceOrder, type SurfaceOrder } from '../../shared/skills/surfaces';
import { SkillIcon } from '../../shared/ui/icons/skill-icons';
import { MSG } from '../../shared/ipc/types';

export interface PinnedSkillsProps {
  skills?: Skill[];
  order?: SurfaceOrder;
  onLaunch?: (skill: Skill) => void;
}

export const PinnedSkills: React.FC<PinnedSkillsProps> = ({
  skills: skillsProp,
  order: orderProp,
  onLaunch,
}) => {
  const [skills, setSkills] = useState<Skill[]>(skillsProp ?? []);
  const [order, setOrder] = useState<SurfaceOrder>(orderProp ?? { inline: [], ntp: [] });

  const reload = useCallback(() => {
    if (skillsProp && orderProp) return;
    Promise.all([listSkills(), readSurfaceOrder()])
      .then(([all, ord]) => {
        if (!skillsProp) setSkills(all);
        if (!orderProp) setOrder(ord);
      })
      .catch(() => {});
  }, [skillsProp, orderProp]);

  useEffect(() => {
    if (skillsProp) setSkills(skillsProp);
  }, [skillsProp]);

  useEffect(() => {
    if (orderProp) setOrder(orderProp);
  }, [orderProp]);

  useEffect(() => {
    reload();
    if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) return;
    const onChanged = () => reload();
    chrome.storage.onChanged.addListener(onChanged);
    return () => chrome.storage.onChanged.removeListener(onChanged);
  }, [reload]);

  const pinned = useMemo(
    () => orderedSurfaceSkills(skills, 'ntp', order),
    [skills, order],
  );

  if (pinned.length === 0) return null;

  const launch = (skill: Skill) => {
    if (onLaunch) {
      onLaunch(skill);
      return;
    }
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      chrome.runtime
        .sendMessage({
          type: MSG.SKILL_LAUNCH,
          payload: { skillId: skill.id, ctx: { kind: 'page' } },
        })
        .catch(() => {});
    }
  };

  return (
    <div className="cc-ntp-pinned-skills" data-testid="ntp-pinned-skills">
      {pinned.map((s) => (
        <button
          key={s.id}
          type="button"
          className="cc-ntp-pinned-pill"
          data-testid={`ntp-pinned-${s.slug}`}
          onClick={() => launch(s)}
        >
          <span className="cc-ntp-pinned-icon" aria-hidden="true">
            <SkillIcon k={s.icon} size={13} />
          </span>
          <span>{s.name}</span>
        </button>
      ))}
    </div>
  );
};
