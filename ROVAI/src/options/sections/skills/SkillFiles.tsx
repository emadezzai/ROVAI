import React, { useMemo, useRef, useState } from 'react';
import { SKILL_LIMITS } from '../../../shared/skills/limits';
import {
  ALLOWED_EXT,
  brokenRefs,
  deleteSkillFile,
  putSkillFile,
  type SkillFileRecord,
} from '../../../shared/skills/files';
import type { SkillFileRef, SkillInvocation } from '../../../shared/skills/schema';

export interface UploadOutcome {
  path: string;
  status: 'added' | 'rejected';
  detail: string;
}

export interface SkillFilesProps {
  skillId?: string;
  slug: string;
  name: string;
  description: string;
  invocation: SkillInvocation;
  instructions: string;
  files: SkillFileRef[];
  records: SkillFileRecord[];
  disabled?: boolean;
  onDuplicate?: () => void;
  onFilesChanged: (nextFiles: SkillFileRef[], nextRecords: SkillFileRecord[]) => void;
  onSyncFromSkillMd?: (parsed: {
    name?: string;
    description?: string;
    invocation?: SkillInvocation;
    instructions: string;
  }) => void;
}

export const SkillFiles: React.FC<SkillFilesProps> = ({
  skillId,
  instructions,
  files,
  records,
  disabled = false,
  onDuplicate,
  onFilesChanged,
}) => {
  const [selectedPath, setSelectedPath] = useState<string | null>(records[0]?.path ?? null);
  const [editorText, setEditorText] = useState<string>(records[0]?.content ?? '');
  const [newPath, setNewPath] = useState('');
  const [uploadOutcomes, setUploadOutcomes] = useState<UploadOutcome[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dropping, setDropping] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const usedBytes = useMemo(() => records.reduce((s, r) => s + r.size, 0), [records]);
  const missingRefs = useMemo(
    () => brokenRefs({ instructions, files }),
    [instructions, files],
  );
  const selectedRec = useMemo(
    () => records.find((r) => r.path === selectedPath) ?? null,
    [records, selectedPath],
  );

  const selectFile = (rec: SkillFileRecord) => {
    setSelectedPath(rec.path);
    setEditorText(rec.isImage ? '' : rec.content);
    setErrorMsg(null);
  };

  const applyRecordUpdate = (nextRecords: SkillFileRecord[], focusPath?: string) => {
    const nextRefs: SkillFileRef[] = nextRecords.map((r) => ({
      path: r.path,
      size: r.size,
      mime: r.mime,
    }));
    onFilesChanged(nextRefs, nextRecords);
    if (focusPath) {
      const target = nextRecords.find((r) => r.path === focusPath);
      if (target) selectFile(target);
    }
  };

  const handleUploadFiles = async (fileList: FileList | File[]) => {
    if (disabled || !skillId) return;
    setErrorMsg(null);
    const outcomes: UploadOutcome[] = [];
    let current = [...records];

    for (const file of Array.from(fileList)) {
      const rel =
        file.name.includes('/') ? file.name : `references/${file.name}`;
      try {
        const ref = await putSkillFile(skillId, rel, { file });
        const content = ref.mime.startsWith('image/')
          ? ''
          : typeof file.text === 'function'
            ? await file.text()
            : new TextDecoder().decode(await file.arrayBuffer());
        const rec: SkillFileRecord = {
          id: `${skillId}:${ref.path}`,
          skillId,
          path: ref.path,
          mime: ref.mime,
          size: ref.size,
          content,
          isImage: ref.mime.startsWith('image/'),
          updatedAt: Date.now(),
        };
        current = [...current.filter((r) => r.path !== rec.path), rec].sort((a, b) =>
          a.path.localeCompare(b.path),
        );
        outcomes.push({ path: ref.path, status: 'added', detail: `${ref.size} B` });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Rejected';
        outcomes.push({ path: file.name, status: 'rejected', detail: msg });
        setErrorMsg(msg);
      }
    }

    setUploadOutcomes(outcomes);
    applyRecordUpdate(current, outcomes.find((o) => o.status === 'added')?.path);
  };

  const handleAddTextFile = async () => {
    if (disabled || !skillId) return;
    const target = newPath.trim();
    if (!target) return;
    setErrorMsg(null);
    try {
      const ref = await putSkillFile(skillId, target, '');
      const rec: SkillFileRecord = {
        id: `${skillId}:${ref.path}`,
        skillId,
        path: ref.path,
        mime: ref.mime,
        size: ref.size,
        content: '',
        isImage: false,
        updatedAt: Date.now(),
      };
      const next = [...records.filter((r) => r.path !== rec.path), rec].sort((a, b) =>
        a.path.localeCompare(b.path),
      );
      setNewPath('');
      applyRecordUpdate(next, rec.path);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not create file.');
    }
  };

  const handleSaveText = async () => {
    if (disabled || !skillId || !selectedRec || selectedRec.isImage) return;
    setErrorMsg(null);
    try {
      const ref = await putSkillFile(skillId, selectedRec.path, editorText);
      const updated: SkillFileRecord = {
        ...selectedRec,
        size: ref.size,
        mime: ref.mime,
        content: editorText,
        updatedAt: Date.now(),
      };
      const next = [...records.filter((r) => r.path !== updated.path), updated].sort((a, b) =>
        a.path.localeCompare(b.path),
      );
      applyRecordUpdate(next, updated.path);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save file.');
    }
  };

  const handleDeleteFile = async (path: string) => {
    if (disabled || !skillId) return;
    await deleteSkillFile(skillId, path);
    const next = records.filter((r) => r.path !== path);
    if (selectedPath === path) {
      setSelectedPath(next[0]?.path ?? null);
      setEditorText(next[0]?.isImage ? '' : next[0]?.content ?? '');
    }
    applyRecordUpdate(next);
  };

  if (!skillId) {
    return (
      <div className="skill-files-empty" data-testid="skill-files-unsaved">
        Save this skill once to attach reference files (`references/...`).
      </div>
    );
  }

  return (
    <div className="skill-files-panel" data-testid="skill-files-panel">
      {disabled && (
        <div className="skills-banner skills-banner--info" data-testid="skill-files-locked">
          Built-in bundle files are read-only.{' '}
          {onDuplicate && (
            <button type="button" className="secondary-btn" onClick={onDuplicate}>
              Duplicate to edit
            </button>
          )}
        </div>
      )}

      {missingRefs.length > 0 && (
        <div className="skills-banner skills-banner--warn" data-testid="skill-broken-refs" role="alert">
          Instructions mention missing bundle files: {missingRefs.join(', ')}
        </div>
      )}

      {errorMsg && (
        <div className="skills-banner skills-banner--error" data-testid="skill-files-error" role="alert">
          {errorMsg}
        </div>
      )}

      <div className="skill-files-meter" data-testid="skill-files-meter">
        <span>
          {records.length} / {SKILL_LIMITS.FILES_MAX} files
        </span>
        <span>
          {Math.round(usedBytes / 1024)} KB / {Math.round(SKILL_LIMITS.FILES_MAX_BYTES / 1024)} KB
        </span>
      </div>

      {!disabled && (
        <div
          className={`skill-files-drop${dropping ? ' dropping' : ''}`}
          data-testid="skill-files-drop"
          onDragOver={(e) => {
            e.preventDefault();
            setDropping(true);
          }}
          onDragLeave={() => setDropping(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDropping(false);
            if (e.dataTransfer?.files?.length) {
              void handleUploadFiles(e.dataTransfer.files);
            }
          }}
        >
          <span>Drop files here ({ALLOWED_EXT.join(', ')}) or</span>
          <button
            type="button"
            className="secondary-btn"
            onClick={() => fileInputRef.current?.click()}
          >
            Choose files
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            data-testid="skill-files-upload"
            style={{ display: 'none' }}
            onChange={(e) => {
              if (e.target.files?.length) {
                void handleUploadFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
        </div>
      )}

      {uploadOutcomes.length > 0 && (
        <table className="skill-upload-table" data-testid="skill-upload-results">
          <thead>
            <tr>
              <th>File</th>
              <th>Status</th>
              <th>Detail</th>
            </tr>
          </thead>
          <tbody>
            {uploadOutcomes.map((o) => (
              <tr key={o.path}>
                <td><code>{o.path}</code></td>
                <td>{o.status}</td>
                <td>{o.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {!disabled && (
        <div className="skill-file-add-row">
          <input
            data-testid="skill-file-new-path"
            value={newPath}
            onChange={(e) => setNewPath(e.target.value)}
            placeholder="references/style-guide.md"
          />
          <button
            type="button"
            className="secondary-btn"
            data-testid="skill-file-add-btn"
            onClick={() => void handleAddTextFile()}
          >
            New file
          </button>
        </div>
      )}

      <div className="skill-files-split">
        <ul className="skill-files-tree" data-testid="skill-files-list">
          {records.length === 0 ? (
            <li className="skill-files-none">No files attached yet.</li>
          ) : (
            records.map((rec) => (
              <li
                key={rec.path}
                className={`skill-file-item${selectedPath === rec.path ? ' active' : ''}`}
              >
                <button
                  type="button"
                  className="skill-file-pick"
                  onClick={() => selectFile(rec)}
                >
                  <code>{rec.path}</code>
                  <span className="skill-file-size">{rec.size} B</span>
                </button>
                {!disabled && (
                  <button
                    type="button"
                    className="skill-site-del"
                    aria-label={`Delete ${rec.path}`}
                    onClick={() => void handleDeleteFile(rec.path)}
                  >
                    ×
                  </button>
                )}
              </li>
            ))
          )}
        </ul>

        <div className="skill-files-viewer">
          {selectedRec ? (
            selectedRec.isImage ? (
              <div className="skill-file-image-wrap">
                {selectedRec.content ? (
                  <img
                    src={selectedRec.content}
                    alt={selectedRec.path}
                    className="skill-file-image"
                  />
                ) : (
                  <span className="skill-field-hint">Image binary attached ({selectedRec.size} B).</span>
                )}
              </div>
            ) : (
              <div className="skill-file-editor-wrap">
                <textarea
                  data-testid="skill-file-editor"
                  rows={10}
                  disabled={disabled}
                  value={editorText}
                  onChange={(e) => setEditorText(e.target.value)}
                />
                {!disabled && (
                  <button
                    type="button"
                    className="secondary-btn"
                    data-testid="skill-file-save-btn"
                    onClick={() => void handleSaveText()}
                  >
                    Save file content
                  </button>
                )}
              </div>
            )
          ) : (
            <span className="skill-field-hint">Select a file to inspect or edit.</span>
          )}
        </div>
      </div>
    </div>
  );
};
