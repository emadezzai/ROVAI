import { useState } from 'react';
import type { PendingUpdate } from '../../../shared/skills/fetch-package';
import {
  dismissPendingReview,
  findClash,
  installPackage,
} from '../../../shared/skills/install';
import { exportSkillMd, exportZip, type SkillPackage } from '../../../shared/skills/package';
import type { Skill } from '../../../shared/skills/schema';
import { saveSkillToSyncFolder } from '../../../shared/sync/folder';
import type { SkillDraft } from './SkillDetail';

export function toDraft(s: Skill): SkillDraft {
  return {
    id: s.id,
    slug: s.slug,
    name: s.name,
    description: s.description,
    icon: s.icon,
    invocation: s.invocation,
    kind: s.kind,
    instructions: s.instructions,
    userTemplate: s.userTemplate || '',
    allowedTools: s.allowedTools || [],
    steps: s.steps ?? [],
    model: s.model || '',
    matches: s.matches || [],
    excludeMatches: s.excludeMatches || [],
    siteOnly: Boolean(s.siteOnly),
    suggest: s.suggest !== false,
    surfaces: s.surfaces ?? { contextMenu: [], inline: false, omnibox: true, ntp: false },
    files: s.files ?? [],
    requires: s.requires ?? { mcp: [] },
    output: s.output ?? { format: 'text', columns: [] },
    builtin: s.builtin,
    enabled: s.enabled,
    updatedAt: s.updatedAt,
  };
}

export function blankDraft(slug = ''): SkillDraft {
  return {
    slug,
    name: slug ? slug.replace(/-/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) : '',
    description: '',
    icon: 'doc-text',
    invocation: 'both',
    kind: 'prompt',
    instructions: '',
    userTemplate: '',
    allowedTools: [],
    steps: [],
    model: '',
    matches: [],
    excludeMatches: [],
    siteOnly: false,
    suggest: true,
    surfaces: { contextMenu: [], inline: false, omnibox: true, ntp: false },
    files: [],
    requires: { mcp: [] },
    output: { format: 'text', columns: [] },
    enabled: true,
  };
}

export interface ReviewDialogState {
  pkg: SkillPackage;
  clash: Skill | null;
  diff?: PendingUpdate['diff'];
  isUpdate?: boolean;
  pendingEntryId?: string;
  rest?: SkillPackage[];
}

export function useSkillsImportExport(
  reload: (selectId?: string) => Promise<void>,
  setNotice: (msg: string | null) => void,
  setUpdates: React.Dispatch<React.SetStateAction<PendingUpdate[]>>,
) {
  const [importOpen, setImportOpen] = useState(false);
  const [reviewState, setReviewState] = useState<ReviewDialogState | null>(null);
  const [installingPkg, setInstallingPkg] = useState(false);
  const [installErr, setInstallErr] = useState<string | null>(null);

  const openPackageForReview = async (pkgs: SkillPackage[], pendingEntryId?: string) => {
    const first = pkgs[0];
    if (!first) return;
    const clash = await findClash(first.skill.slug);
    setImportOpen(false);
    setInstallErr(null);
    setReviewState({ pkg: first, clash, pendingEntryId, rest: pkgs.slice(1) });
  };

  const handleInstallReviewed = async ({ as, reviewed }: { as: 'new' | 'copy' | 'replace'; reviewed: string[] }) => {
    if (!reviewState) return;
    setInstallingPkg(true);
    setInstallErr(null);
    try {
      const saved = await installPackage(reviewState.pkg, { as, reviewed });
      if (reviewState.pendingEntryId) {
        await dismissPendingReview(reviewState.pendingEntryId);
      }
      if (reviewState.isUpdate) {
        setUpdates((prev) => prev.filter((u) => u.existing.id !== saved.id));
      }
      const remaining = reviewState.rest ?? [];
      setReviewState(null);
      await reload(saved.id);
      setNotice(`Installed "${saved.name}". Starts as Only you (/${saved.slug}).`);
      if (remaining.length > 0) {
        await openPackageForReview(remaining);
      }
    } catch (err) {
      setInstallErr(err instanceof Error ? err.message : 'Install failed.');
    } finally {
      setInstallingPkg(false);
    }
  };

  const handleExportZip = async (s: Skill) => {
    try {
      const blob = await exportZip(s.id);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${s.slug}.zip`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch {
      setNotice('Could not export skill zip.');
    }
  };

  const handleCopyMd = async (s: Skill) => {
    try {
      await navigator.clipboard?.writeText?.(exportSkillMd(s));
      setNotice(`Copied SKILL.md for /${s.slug}.`);
    } catch {
      setNotice('Clipboard unavailable.');
    }
  };

  const handleSaveTeam = async (s: Skill) => {
    const ok = await saveSkillToSyncFolder(s);
    setNotice(ok ? `Saved /${s.slug} to team sync folder.` : 'No team folder configured.');
  };

  return {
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
  };
}
