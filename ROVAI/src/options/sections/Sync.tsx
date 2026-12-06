import React, { useState, useEffect, useCallback } from 'react';
import { SettingRow } from '../components/SettingRow';
import { Toggle } from '../components/Toggle';
import {
  isFolderSyncSupported,
  connectFolder,
  disconnectFolder,
  getSyncStatus,
  syncNow,
  type SyncStatus,
} from '../../shared/sync/folder';
import type { Settings } from '../../shared/storage/schemas';

export interface SyncProps {
  settings: Settings;
  update: (partial: Partial<Settings>) => Promise<void>;
}

function fmt(ts?: number): string {
  if (!ts) return 'never';
  return new Date(ts).toLocaleString();
}

export const Sync: React.FC<SyncProps> = ({ settings, update }) => {
  const supported = isFolderSyncSupported();
  const [status, setStatus] = useState<SyncStatus>({ connected: false });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const refresh = useCallback(() => {
    getSyncStatus().then(setStatus).catch(() => {});
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh, settings.syncLastAt]);

  const flash = (text: string) => {
    setMsg(text);
    setTimeout(() => setMsg(null), 3500);
  };

  const handleConnect = async () => {
    setBusy(true);
    try {
      const st = await connectFolder();
      setStatus(st);
      flash('Folder connected and synced.');
    } catch (err) {
      flash(err instanceof Error && err.name === 'AbortError' ? 'Folder selection cancelled.' : 'Could not connect folder.');
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    setBusy(true);
    try {
      await disconnectFolder();
      setStatus({ connected: false });
      flash('Folder sync turned off.');
    } finally {
      setBusy(false);
    }
  };

  const handleSyncNow = async () => {
    setBusy(true);
    try {
      const st = await syncNow();
      setStatus(st);
      flash('Synced.');
    } catch {
      flash('Sync failed — check folder permission.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="options-section" data-testid="section-sync">
      <h2 className="section-title">Sync &amp; Backup</h2>
      <p className="section-subtitle">
        Pick a folder — ideally inside Dropbox, Google Drive, or iCloud. ROVAI writes one file
        per conversation (plus memories and settings) into it and merges both ways. Point another
        browser at the same folder and everything converges automatically.
      </p>

      {msg && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: '8px',
            background: 'var(--accent-glow, rgba(99,102,241,0.15))',
            color: 'var(--accent, #FF4F01)',
            marginBottom: '16px',
            fontSize: '13px',
            fontWeight: 500,
          }}
        >
          {msg}
        </div>
      )}

      <div className="settings-card">
        {!supported && (
          <SettingRow
            title="Not supported in this browser"
            description="Folder sync needs the File System Access API (Chrome, Edge, or another Chromium browser)."
          >
            <span style={{ fontSize: '13px', color: 'var(--fg-secondary)' }}>Unavailable</span>
          </SettingRow>
        )}

        {supported && (
          <>
            <SettingRow
              title="Sync folder"
              description={
                status.connected
                  ? `Connected: ${status.folderName ?? 'folder'} · last synced ${fmt(status.lastSyncAt)}`
                  : 'No folder connected yet.'
              }
            >
              {status.connected ? (
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button type="button" className="secondary-btn" onClick={handleSyncNow} disabled={busy}>
                    Sync now
                  </button>
                  <button type="button" className="danger-btn" onClick={handleDisconnect} disabled={busy}>
                    Disconnect
                  </button>
                </div>
              ) : (
                <button type="button" className="secondary-btn" onClick={handleConnect} disabled={busy}>
                  Choose folder…
                </button>
              )}
            </SettingRow>

            <SettingRow
              title="Automatic sync"
              description="Merge in the background while the panel or this page is open (about once a minute) and after each reply."
            >
              <Toggle
                id="syncAuto"
                checked={settings.syncAuto}
                onChange={(checked) => update({ syncAuto: checked })}
                ariaLabel="Automatic sync"
              />
            </SettingRow>
          </>
        )}
      </div>

      <p className="section-subtitle" style={{ marginTop: '14px', fontSize: '12px' }}>
        Note: the folder permission may need re-granting once per browser session. Deleting a
        conversation is now propagated (via a small <code>.rovai-meta.json</code> marker), so a
        chat you remove disappears from the other browsers on their next sync.
      </p>
    </div>
  );
};
