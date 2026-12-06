import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  listSkills,
  saveSkill,
  setSkillEnabled,
  deleteSkill,
  SkillValidationError,
  type Skill,
} from '../../../shared/skills/registry';
import { SKILL_LIMITS } from '../../../shared/skills/limits';
import { buildSkillCatalog, readRecentSkills } from '../../../shared/skills/catalog';
import { listMutedOrigins, unmuteOrigin } from '../../../shared/skills/muted';
import { listSkillFiles, type SkillFileRecord } from '../../../shared/skills/files';
import { hasSyncFolder, recordSkillTombstone } from '../../../shared/sync/folder';
import { checkUpdates, isImportDisabledByPolicy, type PendingUpdate } from '../../../shared/skills/fetch-package';
import {
  dismissPendingReview,
  listPendingReview,
  loadPendingReviewPackage,
  type PendingReviewEntry,
} from '../../../shared/skills/install';
import { SkillList, type SkillFilterTab } from './SkillList';
import { SkillDetail, type SkillDraft } from './SkillDetail';
import { ImportDialog } from './ImportDialog';
import { ReviewDialog } from './ReviewDialog';
import { UpdateCard } from './UpdateCard';
import { PendingReviewList } from './PendingReviewList';
import { blankDraft, toDraft, useSkillsImportExport } from './useSkillsImportExport';

export const SkillsPage: React.FC = () => {
  const [skills, setSkills] = useState<Skill[]>([]);
  const [recent, setRecent] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<SkillFilterTab>('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<SkillDraft | null>(null);
  const [isNew, setIsNew] = useState(false);
  const isNewRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  const [saveErrorMsg, setSaveErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    slug?: string;
    name?: string;
    description?: string;
    instructions?: string;
    matches?: string;
    surfaces?: string;
    steps?: string;
    output?: string;
  }>({});
  const [mutedOrigins, setMutedOrigins] = useState<string[]>([]);
  const [fileRecords, setFileRecords] = useState<SkillFileRecord[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [importDisabled, setImportDisabled] = useState(false);
  const [syncConnected, setSyncConnected] = useState(false);
  const [pendingReviews, setPendingReviews] = useState<PendingReviewEntry[]>([]);
  const [updates, setUpdates] = useState<PendingUpdate[]>([]);

  const reload = useCallback(async (selectId?: string) => {
    try {
      const [all, rec, muted, pendingList, policyLocked, hasSync] = await Promise.all([
        listSkills(),
        readRecentSkills(),
        listMutedOrigins(),
        listPendingReview(),
        isImportDisabledByPolicy(),
        hasSyncFolder(),
      ]);
      setSkills(all);
      setRecent(rec);
      setMutedOrigins(muted);
      setPendingReviews(pendingList);
      setImportDisabled(policyLocked);
      setSyncConnected(hasSync);
      setSelectedId((prev) => {
        if (!selectId && isNewRef.current) return null;
        const target = selectId ?? prev;
        const found = target ? all.find((s) => s.id === target) : all[0];
        if (found) {
          isNewRef.current = false;
          setDraft(toDraft(found));
          setIsNew(false);
          return found.id;
        }
        return null;
      });
      void checkUpdates(all, {
        saveCheckTimestamp: async (s) => {
          await saveSkill(s).catch(() => {});
        },
      })
        .then(setUpdates)
        .catch(() => {});
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload().then(() => {
      if (typeof chrome !== 'undefined' && chrome.storage?.session) {
        chrome.storage.session
          .get('pendingCreateSkillSlug')
          .then((res) => {
            const pendingSlug = res?.pendingCreateSkillSlug as string | undefined;
            if (pendingSlug) {
              chrome.storage.session.remove('pendingCreateSkillSlug').catch(() => {});
              isNewRef.current = true;
              setSelectedId(null);
              setIsNew(true);
              setDraft(blankDraft(pendingSlug));
              setFieldErrors({});
              setSaveStatus('idle');
            }
          })
          .catch(() => {});
      }
    });
  }, [reload]);

  const counts = useMemo(() => {
    const builtin = skills.filter((s) => s.builtin).length;
    const custom = skills.filter((s) => !s.builtin).length;
    const disabled = skills.filter((s) => !s.enabled).length;
    return { all: skills.length, builtin, custom, disabled, pending: pendingReviews.length };
  }, [skills, pendingReviews]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return skills.filter((s) => {
      if (tab === 'builtin' && !s.builtin) return false;
      if (tab === 'custom' && s.builtin) return false;
      if (tab === 'disabled' && s.enabled) return false;
      if (!q) return true;
      return (
        s.slug.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q)
      );
    });
  }, [skills, tab, query]);

  const catalogInfo = useMemo(() => {
    const res = buildSkillCatalog(skills, { recent });
    const eligibleCount = skills.filter((s) => s.enabled && s.invocation !== 'user').length;
    return { eligibleCount, overflow: res.overflow };
  }, [skills, recent]);

  useEffect(() => {
    if (!selectedId || isNew) {
      setFileRecords([]);
      return;
    }
    void listSkillFiles(selectedId).then(setFileRecords).catch(() => setFileRecords([]));
  }, [selectedId, isNew]);

  const startNew = useCallback(() => {
    isNewRef.current = true;
    setSelectedId(null);
    setIsNew(true);
    setDraft(blankDraft());
    setFileRecords([]);
    setFieldErrors({});
    setSaveStatus('idle');
    setSaveErrorMsg(null);
  }, []);

  const handleSelect = useCallback((s: Skill) => {
    isNewRef.current = false;
    setSelectedId(s.id);
    setIsNew(false);
    setDraft(toDraft(s));
    setFieldErrors({});
    setSaveStatus('idle');
    setSaveErrorMsg(null);
  }, []);

  const handleSave = useCallback(async () => {
    if (!draft) return;
    const errs: typeof fieldErrors = {};
    if (!/^[a-z0-9][a-z0-9-]*$/.test(draft.slug)) {
      errs.slug = 'Use lowercase letters, digits, and dashes only.';
    }
    if (!draft.name.trim()) {
      errs.name = 'Name is required.';
    }
    if (!draft.instructions.trim() && draft.kind !== 'workflow') {
      errs.instructions = 'Instructions are required.';
    }
    if (
      draft.invocation !== 'user' &&
      draft.description.trim().length < SKILL_LIMITS.DESCRIPTION_MIN_AGENT
    ) {
      errs.description = `Too short for the agent to match on. Describe what it does and when, in at least ${SKILL_LIMITS.DESCRIPTION_MIN_AGENT} characters.`;
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setFieldErrors({});
    setSaving(true);
    setSaveStatus('idle');
    setSaveErrorMsg(null);
    try {
      const saved = await saveSkill({
        id: isNew ? undefined : draft.id,
        slug: draft.slug,
        name: draft.name,
        description: draft.description,
        icon: draft.icon,
        invocation: draft.invocation,
        kind: draft.kind,
        instructions: draft.instructions,
        userTemplate: draft.userTemplate.trim() || undefined,
        allowedTools: draft.kind === 'tools' ? draft.allowedTools : undefined,
        steps: draft.kind === 'workflow' ? draft.steps : [],
        model: draft.model.trim() || undefined,
        matches: draft.matches,
        excludeMatches: draft.excludeMatches,
        siteOnly: draft.siteOnly,
        suggest: draft.suggest,
        surfaces: draft.surfaces,
        files: draft.files,
        requires: draft.requires,
        output: draft.output,
        enabled: draft.enabled,
        builtin: isNew ? false : draft.builtin,
      });
      await reload(saved.id);
      setSaveStatus('saved');
    } catch (err) {
      if (err instanceof SkillValidationError) {
        const key = err.field.startsWith('surfaces')
          ? 'surfaces'
          : err.field.startsWith('matches') || err.field.startsWith('excludeMatches')
            ? 'matches'
            : err.field;
        setFieldErrors({ [key]: err.message });
      } else {
        setSaveStatus('error');
        setSaveErrorMsg(err instanceof Error ? err.message : 'Could not save skill.');
      }
    } finally {
      setSaving(false);
    }
  }, [draft, isNew, reload]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        startNew();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSave();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [startNew, handleSave]);

  const handleToggleEnabled = async (enabled: boolean) => {
    if (!draft?.id) return;
    await setSkillEnabled(draft.id, enabled);
    await reload(draft.id);
  };

  const handleDuplicate = () => {
    if (!draft) return;
    isNewRef.current = true;
    setSelectedId(null);
    setIsNew(true);
    setDraft({
      ...draft,
      id: undefined,
      slug: `${draft.slug}-copy`,
      name: `${draft.name} (Copy)`,
      builtin: false,
      updatedAt: undefined,
    });
    setFieldErrors({});
    setSaveStatus('idle');
  };

  const handleDelete = async () => {
    if (!draft?.id) return;
    if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
      if (!window.confirm(`Delete skill "${draft.name}"?`)) return;
    }
    await deleteSkill(draft.id);
    await recordSkillTombstone(draft.id);
    setNotice('Skill deleted.');
    await reload();
  };

  const {
    importOpen,
    setImportOpen,
    reviewState,
    setReviewState,
    installingPkg,
    installErr,
    openPackageForReview,
    handleInstallReviewed,
    handleExportZip,
    handleCopyMd,
    handleSaveTeam,
  } = useSkillsImportExport(reload, setNotice, setUpdates);

  return (
    <div className="options-section skills-page" data-testid="section-skills">
      <div className="skills-page-head">
        <div>
          <h2 className="section-title">Skills</h2>
          <p className="section-subtitle">
            Reusable instructions the agent and you can run.
          </p>
        </div>
        <div className="skills-head-actions">
          <button
            type="button"
            className="secondary-btn"
            disabled={loading}
            data-testid="skills-import-btn"
            onClick={() => setImportOpen(true)}
          >
            Import
          </button>
          <button
            type="button"
            className="primary-btn"
            disabled={loading}
            onClick={startNew}
            data-testid="skills-new-btn"
          >
            New skill
          </button>
        </div>
      </div>

      <UpdateCard
        updates={updates}
        onReviewUpdate={(u) =>
          setReviewState({
            pkg: u.nextPackage,
            clash: u.existing,
            diff: u.diff,
            isUpdate: true,
          })
        }
        onDismiss={(id) => setUpdates((prev) => prev.filter((u) => u.existing.id !== id))}
      />

      {notice && (
        <div className="skills-banner skills-banner--info" role="status">
          {notice}
        </div>
      )}

      {catalogInfo.overflow > 0 && (
        <div className="skills-banner skills-banner--info" data-testid="skills-overflow-banner">
          <strong>{catalogInfo.eligibleCount} skills, agent sees {SKILL_LIMITS.CATALOG_MAX_ENTRIES}.</strong>{' '}
          Skills for the current site and recently used skills are listed first. Set rarely used skills to &ldquo;Only you&rdquo; to keep them out of the list.
        </div>
      )}

      <div className="skills-tabs" role="tablist">
        {(
          [
            ['all', 'All', counts.all],
            ['builtin', 'Built-in', counts.builtin],
            ['custom', 'Custom', counts.custom],
            ['disabled', 'Disabled', counts.disabled],
            ...(counts.pending > 0 ? [['pending', 'Pending review', counts.pending] as const] : []),
          ] as const
        ).map(([key, label, count]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={`skills-tab${tab === key ? ' active' : ''}`}
            onClick={() => setTab(key)}
          >
            <span>{label}</span>
            <span className="skills-tab-count">{count}</span>
          </button>
        ))}
      </div>

      {tab === 'pending' ? (
        <PendingReviewList
          entries={pendingReviews}
          onReview={(entry) =>
            void loadPendingReviewPackage(entry).then((pkg) => openPackageForReview([pkg], entry.id))
          }
          onDismiss={(id) => void dismissPendingReview(id).then(() => reload())}
        />
      ) : (
      <div className="skills-split">
        <SkillList
          skills={filtered}
          loading={loading}
          tab={tab}
          query={query}
          selectedId={selectedId}
          recent={recent}
          syncConnected={syncConnected}
          onQueryChange={setQuery}
          onSelect={handleSelect}
          onNew={startNew}
          onImportClick={() => setImportOpen(true)}
          onExportZip={handleExportZip}
          onCopySkillMd={handleCopyMd}
          onSaveToTeamFolder={handleSaveTeam}
        />
        <SkillDetail
          draft={draft}
          isNew={isNew}
          saving={saving}
          saveStatus={saveStatus}
          saveErrorMsg={saveErrorMsg}
          fieldErrors={fieldErrors}
          inlineUsedCount={skills.filter((s) => s.enabled && s.surfaces?.inline && s.id !== draft?.id).length}
          ntpUsedCount={skills.filter((s) => s.enabled && s.surfaces?.ntp && s.id !== draft?.id).length}
          fileRecords={fileRecords}
          onFilesChanged={(nextFiles, nextRecords) => {
            setFileRecords(nextRecords);
            if (draft?.id && !isNew) {
              void saveSkill({ id: draft.id, slug: draft.slug, name: draft.name, files: nextFiles }).catch(() => {});
            }
          }}
          onChange={setDraft}
          onSave={handleSave}
          onToggleEnabled={handleToggleEnabled}
          onDuplicate={handleDuplicate}
          onDelete={handleDelete}
          onRecordSteps={async () => {
            const chromeTabs = typeof chrome !== 'undefined' ? chrome.tabs : undefined;
            const chromeRuntime = typeof chrome !== 'undefined' ? chrome.runtime : undefined;
            const [active] = (await chromeTabs?.query?.({ active: true, lastFocusedWindow: true }).catch(() => [])) ?? [];
            if (active?.id != null) {
              await chromeRuntime?.sendMessage?.({ type: 'RECORDER_START', payload: { tabId: active.id } }).catch(() => {});
            }
          }}
          onTestRunWorkflow={async () => {
            if (!draft?.id || isNew) return;
            await chrome.runtime?.sendMessage?.({
              type: 'SKILL_LAUNCH',
              payload: { skillId: draft.id, ctx: { kind: 'page' }, prompt: `/${draft.slug}` },
            }).catch(() => {});
          }}
          onRestored={(restored) => {
            setNotice(`Restored /${restored.slug} to a new version.`);
            void reload(restored.id);
          }}
        />
      </div>
      )}

      <ImportDialog
        open={importOpen}
        importDisabled={importDisabled}
        onParsed={(pkgs) => void openPackageForReview(pkgs)}
        onClose={() => setImportOpen(false)}
      />
      <ReviewDialog
        open={Boolean(reviewState)}
        pkg={reviewState?.pkg ?? null}
        clash={reviewState?.clash}
        diff={reviewState?.diff}
        isUpdate={reviewState?.isUpdate}
        installing={installingPkg}
        error={installErr}
        onInstall={(opts) => void handleInstallReviewed(opts)}
        onClose={() => setReviewState(null)}
      />

      {mutedOrigins.length > 0 && (
        <div className="skills-muted-bar" data-testid="skills-muted-sites">
          <span className="skills-muted-label">Suggestions hidden on:</span>
          {mutedOrigins.map((origin) => (
            <span key={origin} className="skills-muted-chip">
              <code>{origin}</code>
              <button
                type="button"
                className="skills-muted-unmute"
                onClick={async () => {
                  const next = await unmuteOrigin(origin);
                  setMutedOrigins(next);
                }}
              >
                Restore
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
