import React, { useEffect, useMemo, useRef } from 'react';
import type { Skill } from '../../shared/skills/registry';
import { hostOfUrl, isHiddenOffSite, siteRank } from '../../shared/skills/match';
import { SkillIcon } from '../../shared/ui/icons/skill-icons';

export interface SlashMenuProps {
  query: string;
  skills: Skill[];
  recentSlugs?: string[];
  tabUrl?: string;
  activeIndex: number;
  locale: 'en' | 'ar';
  onHover: (index: number) => void;
  onPick: (skill: Skill) => void;
  onCreateSkill?: (slug: string) => void;
  onManageSkills?: () => void;
}

export function filterSkills(skills: Skill[], query: string, tabUrl?: string): Skill[] {
  const q = query.trim().toLowerCase();
  const eligible = skills.filter(
    (s) => s.enabled && s.invocation !== 'agent' && !isHiddenOffSite(s, tabUrl),
  );
  if (!q) {
    return [...eligible]
      .sort((a, b) => siteRank(b, tabUrl) - siteRank(a, tabUrl))
      .slice(0, 8);
  }
  const scored = eligible
    .map((s) => {
      const slug = s.slug.toLowerCase();
      const name = s.name.toLowerCase();
      let score = -1;
      if (slug === q) score = 100;
      else if (slug.startsWith(q)) score = 80;
      else if (name.startsWith(q)) score = 60;
      else if (slug.includes(q)) score = 40;
      else if (name.includes(q) || s.description.toLowerCase().includes(q)) score = 20;
      if (score >= 0 && siteRank(s, tabUrl) > 0) score += 10;
      return { s, score };
    })
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, 8).map((x) => x.s);
}

export function splitSlashSections(
  skills: Skill[],
  query: string,
  recentSlugs: string[] = [],
  tabUrl?: string,
): {
  siteHere: Skill[];
  recent: Skill[];
  all: Skill[];
  ordered: Skill[];
  totalVisible: number;
  host: string;
} {
  const visible = skills.filter(
    (s) => s.enabled && s.invocation !== 'agent' && !isHiddenOffSite(s, tabUrl),
  );
  const ordered = filterSkills(skills, query, tabUrl);
  const host = hostOfUrl(tabUrl);
  if (query.trim()) {
    return { siteHere: [], recent: [], all: ordered, ordered, totalVisible: visible.length, host };
  }
  const siteHere = tabUrl ? ordered.filter((s) => siteRank(s, tabUrl) > 0) : [];
  const siteIds = new Set(siteHere.map((s) => s.id));
  const recentSet = new Set(recentSlugs);
  const recent = ordered.filter((s) => !siteIds.has(s.id) && recentSet.has(s.slug));
  const recentIds = new Set(recent.map((s) => s.id));
  const all = ordered.filter((s) => !siteIds.has(s.id) && !recentIds.has(s.id));
  return {
    siteHere,
    recent,
    all,
    ordered: [...siteHere, ...recent, ...all],
    totalVisible: visible.length,
    host,
  };
}

function rightTag(s: Skill): string {
  if (s.kind === 'tools') return 'tools';
  if (s.invocation === 'user') return 'manual';
  return '';
}

export const SlashMenu: React.FC<SlashMenuProps> = ({
  query,
  skills,
  recentSlugs = [],
  tabUrl,
  activeIndex,
  locale,
  onHover,
  onPick,
  onCreateSkill,
  onManageSkills,
}) => {
  const { siteHere, recent, all, ordered, totalVisible, host } = useMemo(
    () => splitSlashSections(skills, query, recentSlugs, tabUrl),
    [skills, query, recentSlugs, tabUrl],
  );
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>(`[data-idx="${activeIndex}"]`);
    el?.scrollIntoView?.({ block: 'nearest' });
  }, [activeIndex]);

  const openManage = () => {
    if (onManageSkills) {
      onManageSkills();
      return;
    }
    if (typeof chrome !== 'undefined' && chrome.tabs?.create && chrome.runtime?.getURL) {
      void chrome.tabs.create({ url: `${chrome.runtime.getURL('src/options/options.html')}#skills` });
    }
  };

  if (ordered.length === 0) {
    const slug = query.trim() || 'custom';
    return (
      <div className="slash-menu" ref={ref} role="listbox" data-testid="slash-menu">
        <div className="slash-empty-box">
          <div className="slash-empty-title">
            {locale === 'ar' ? `لا توجد مهارة باسم "${slug}"` : `No skill named "${slug}"`}
          </div>
          <div className="slash-empty-sub">
            {locale === 'ar'
              ? 'أرسل الرسالة كطلب عادي، أو أنشئ مهارة بهذا الاسم.'
              : 'Send the message as a normal request, or create a skill with this name.'}
          </div>
        </div>
        {onCreateSkill && (
          <button
            type="button"
            className="slash-item"
            data-testid="slash-create-skill"
            onMouseDown={(e) => {
              e.preventDefault();
              onCreateSkill(slug);
            }}
          >
            <span className="slash-item-icon">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
            </span>
            <span className="slash-item-body">
              <span className="slash-item-name">
                {locale === 'ar' ? `إنشاء مهارة "/${slug}"` : `Create skill "/${slug}"`}
              </span>
            </span>
          </button>
        )}
        <div className="slash-foot">
          <span><kbd className="kbd">↵</kbd> send as text</span>
          <span><kbd className="kbd">esc</kbd> close</span>
        </div>
      </div>
    );
  }

  let runningIdx = 0;
  const renderItem = (s: Skill) => {
    const idx = runningIdx++;
    const tag = rightTag(s);
    return (
      <button
        key={s.id}
        type="button"
        data-idx={idx}
        role="option"
        aria-selected={idx === activeIndex}
        className={`slash-item${idx === activeIndex ? ' active' : ''}`}
        onMouseEnter={() => onHover(idx)}
        onMouseDown={(e) => {
          e.preventDefault();
          onPick(s);
        }}
      >
        <span className="slash-item-icon">
          <SkillIcon k={s.icon} size={15} />
        </span>
        <span className="slash-item-body">
          <span className="slash-item-name">
            <span className="slash-item-slug">/{s.slug}</span>
            <span>{s.name}</span>
          </span>
          {s.description && <span className="slash-item-desc">{s.description}</span>}
        </span>
        {tag && <span className="slash-item-tag">{tag}</span>}
      </button>
    );
  };

  return (
    <div className="slash-menu" ref={ref} role="listbox" data-testid="slash-menu">
      <div className="slash-scroll">
        {siteHere.length > 0 && (
          <>
            <div className="slash-section-head" data-testid="slash-section-site">
              <span>This site</span>
              <span className="slash-section-count">{host}</span>
            </div>
            {siteHere.map(renderItem)}
          </>
        )}
        {recent.length > 0 && (
          <>
            <div className="slash-section-head">
              <span>Recent</span>
            </div>
            {recent.map(renderItem)}
          </>
        )}
        {all.length > 0 && (
          <>
            <div className="slash-section-head">
              <span>All skills</span>
              <span className="slash-section-count">{totalVisible}</span>
            </div>
            {all.map(renderItem)}
          </>
        )}
      </div>
      <div className="slash-foot">
        <span><kbd className="kbd">↑</kbd> <kbd className="kbd">↓</kbd></span>
        <span><kbd className="kbd">↵</kbd> use</span>
        <span><kbd className="kbd">tab</kbd> fill args</span>
        <button
          type="button"
          className="slash-manage-link"
          onMouseDown={(e) => {
            e.preventDefault();
            openManage();
          }}
        >
          Manage skills
        </button>
      </div>
    </div>
  );
};
