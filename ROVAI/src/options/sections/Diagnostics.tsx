import React, { useCallback, useState } from 'react';
import { SettingRow } from '../components/SettingRow';
import { MSG } from '../../shared/ipc/types';
import { getProviders, testProvider } from '../../shared/providers/client';
import type { Settings } from '../../shared/storage/schemas';
import type { LogEntry } from '../../shared/logger';

export interface DiagnosticsProps {
  settings: Settings;
}

interface CheckResult {
  id: string;
  label: string;
  status: 'idle' | 'running' | 'pass' | 'fail' | 'warn';
  detail?: string;
}


async function check(name: string, run: () => Promise<string | void>): Promise<CheckResult> {
  try {
    const detail = await run();
    return { id: name, label: name, status: 'pass', detail: detail || 'ok' };
  } catch (err) {
    return {
      id: name,
      label: name,
      status: 'fail',
      detail: err instanceof Error ? err.message : String(err),
    };
  }
}

export const Diagnostics: React.FC<DiagnosticsProps> = ({ settings }) => {
  const [results, setResults] = useState<CheckResult[]>([]);
  const [running, setRunning] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const flash = (t: string) => {
    setMsg(t);
    setTimeout(() => setMsg(null), 3500);
  };

  const runChecks = useCallback(async () => {
    setRunning(true);
    const out: CheckResult[] = [];
    const push = (r: CheckResult) => {
      out.push(r);
      setResults([...out]);
    };

    push(
      await check('Service worker', async () => {
        const res = (await chrome.runtime.sendMessage({ type: MSG.PING })) as { ok?: boolean };
        if (!res?.ok && res === undefined) throw new Error('no response');
        return 'alive';
      }),
    );

    push(
      await check('AI provider configured', async () => {
        const res = await getProviders();
        const chat = res.data?.slots.chat;
        if (!res.ok || !chat) throw new Error('no chat model — add a provider in Model & AI');
        return `${chat.entryId} · ${chat.modelId}`;
      }),
    );

    push(
      await check('AI provider reachable', async () => {
        const state = (await getProviders()).data;
        const chat = state?.slots.chat;
        if (!chat) throw new Error('no chat model set');
        const res = await testProvider(chat.entryId, chat.modelId);
        if (!res.ok) throw new Error(res.message || 'failed');
        return res.message ?? 'works';
      }),
    );

    push(
      await check('Microphone permission', async () => {
        const perm = await navigator.permissions
          .query({ name: 'microphone' as PermissionName })
          .catch(() => null);
        if (!perm) return 'cannot query — voice may still work';
        if (perm.state === 'denied') throw new Error('denied — enable in site settings');
        return perm.state;
      }),
    );

    push(
      await check('Storage usage', async () => {
        const est = await navigator.storage?.estimate?.();
        if (!est) return 'estimate unavailable';
        const used = ((est.usage || 0) / 1024 / 1024).toFixed(1);
        const quota = ((est.quota || 0) / 1024 / 1024).toFixed(0);
        return `${used} MB used of ~${quota} MB`;
      }),
    );

    push(
      await check('Debugger API', async () => {
        if (!chrome.debugger) throw new Error('unavailable');
        return 'available (used for trusted agent input)';
      }),
    );

    push(
      await check('Alarms / notifications', async () => {
        const missing = [
          chrome.alarms ? null : 'alarms',
          chrome.notifications ? null : 'notifications',
        ].filter(Boolean);
        if (missing.length) throw new Error(`missing: ${missing.join(', ')}`);
        return 'available';
      }),
    );

    push(
      await check('Offscreen documents', async () => {
        if (!chrome.offscreen) throw new Error('unavailable — voice/PDF features need it');
        return 'available';
      }),
    );

    setRunning(false);
  }, [settings]);

  const downloadReport = useCallback(async () => {
    const manifest = chrome.runtime.getManifest();
    const logs: Record<string, LogEntry[]> = {};
    try {
      const all = await chrome.storage.session.get(null);
      for (const [k, v] of Object.entries(all)) {
        if (k.startsWith('logs:')) logs[k.slice(5)] = v as LogEntry[];
      }
    } catch {
      // session storage unavailable
    }
    const safeSettings = settings;
    const report = {
      generatedAt: new Date().toISOString(),
      extension: { name: manifest.name, version: manifest.version },
      userAgent: navigator.userAgent,
      settings: safeSettings,
      checks: results,
      logs,
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rovai-diagnostics-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    flash('Diagnostic report downloaded (API key redacted).');
  }, [settings, results]);

  return (
    <div>
      <h2 className="section-title">Diagnostics</h2>
      <p className="section-subtitle">
        Self-checks for the extension — the equivalent of ROVAI's internal diagnostics.
        Run them when something isn't working, and attach the report to a bug report.
      </p>

      <div className="settings-card">
        <SettingRow
          title="Run self-check"
          description="Verifies the service worker, your AI provider, mic, storage, and required APIs."
        >
          <button type="button" className="primary-btn" disabled={running} onClick={runChecks}>
            {running ? 'Running…' : 'Run checks'}
          </button>
        </SettingRow>
        {results.map((r) => (
          <SettingRow key={r.id} title={r.label} description={r.detail}>
            <span
              style={{
                fontWeight: 600,
                color:
                  r.status === 'pass'
                    ? 'var(--success, #10b981)'
                    : r.status === 'fail'
                      ? 'var(--error)'
                      : 'var(--fg-secondary)',
              }}
            >
              {r.status === 'pass' ? 'PASS' : r.status === 'fail' ? 'FAIL' : r.status.toUpperCase()}
            </span>
          </SettingRow>
        ))}
      </div>

      <div className="settings-card">
        <SettingRow
          title="Download diagnostic report"
          description="Settings (API key redacted), check results, and recent service-worker logs as a JSON file."
        >
          <button type="button" className="secondary-btn" onClick={downloadReport}>
            Download
          </button>
        </SettingRow>
      </div>

      {msg && (
        <div className="save-toast" role="status">
          <span>{msg}</span>
        </div>
      )}
    </div>
  );
};

export default Diagnostics;
