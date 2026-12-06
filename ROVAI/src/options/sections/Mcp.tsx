import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { SettingRow } from '../components/SettingRow';
import { MSG } from '../../shared/ipc/types';
import { MCP_CATALOG, type CatalogEntry } from '../../shared/mcp/catalog';

interface McpServerState {
  id: string;
  name: string;
  url: string;
  transport: 'http' | 'sse';
  enabled: boolean;
  connected: boolean;
  lastError?: string;
  tools: Array<{ name: string; description?: string }>;
}

async function send<T = Record<string, unknown>>(type: string, payload?: unknown): Promise<T> {
  if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
    return { ok: false, error: 'chrome.runtime unavailable' } as unknown as T;
  }
  return (await chrome.runtime.sendMessage({ type, payload })) as T;
}

function parseHeaderLine(line: string): Record<string, string> | undefined {
  const trimmed = line.trim();
  if (!trimmed) return undefined;
  const idx = trimmed.indexOf(':');
  if (idx === -1) return undefined;
  return { [trimmed.slice(0, idx).trim()]: trimmed.slice(idx + 1).trim() };
}

export const Mcp: React.FC = () => {
  const [servers, setServers] = useState<McpServerState[]>([]);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [header, setHeader] = useState('');
  const [catalogHeaders, setCatalogHeaders] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [focusCatalog] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    const m = window.location.hash.match(/[?&]catalog=([^&]+)/);
    return m ? decodeURIComponent(m[1]) : '';
  });

  const flash = (t: string) => {
    setMsg(t);
    setTimeout(() => setMsg(null), 4000);
  };

  const refresh = useCallback(async () => {
    const res = await send<{ ok: boolean; servers: McpServerState[] }>(MSG.GET_STDIO_MCP_SERVERS);
    if (res?.ok) setServers(res.servers || []);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const installedUrls = useMemo(
    () => new Set(servers.map((s) => s.url.replace(/\/+$/, ''))),
    [servers],
  );

  const addServer = useCallback(
    async (
      input: { name: string; url: string; headers?: Record<string, string>; transport?: 'http' | 'sse' },
      key: string,
    ) => {
      setBusy(key);
      try {
        const res = await send<{ ok: boolean; error?: string; server?: McpServerState }>(
          MSG.ADD_STDIO_MCP_SERVER,
          { transport: 'http', ...input },
        );
        if (res?.ok) {
          flash(
            res.server?.connected
              ? `${res.server.name}: ${res.server.tools.length} tool(s) discovered.`
              : `Added, but could not connect: ${res.server?.lastError ?? 'unknown error'}`,
          );
          await refresh();
          return true;
        }
        flash(res?.error || 'Could not add server.');
        return false;
      } finally {
        setBusy(null);
      }
    },
    [refresh],
  );

  const addManual = async () => {
    if (!url.trim()) return;
    const ok = await addServer(
      { name: name.trim() || url.trim(), url: url.trim(), headers: parseHeaderLine(header) },
      'manual',
    );
    if (ok) {
      setName('');
      setUrl('');
      setHeader('');
    }
  };

  const installCatalog = (entry: CatalogEntry) => {
    const raw = (catalogHeaders[entry.id] || '').trim();
    return addServer(
      {
        name: entry.name,
        url: entry.url,
        transport: entry.transport ?? 'http',
        headers: raw ? parseHeaderLine(raw) : undefined,
      },
      `cat-${entry.id}`,
    );
  };

  const remove = async (id: string) => {
    setBusy(id);
    try {
      await send(MSG.REMOVE_STDIO_MCP_SERVER, { id });
      await refresh();
    } finally {
      setBusy(null);
    }
  };

  const toggle = async (s: McpServerState) => {
    setBusy(s.id);
    try {
      await send(MSG.UPDATE_STDIO_MCP_SERVER, { id: s.id, enabled: !s.enabled });
      await refresh();
    } finally {
      setBusy(null);
    }
  };

  const reconnect = async (id: string) => {
    setBusy(id);
    try {
      await send(MSG.GET_MCP_TOOLS, { id });
      await refresh();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="options-section" data-testid="section-mcp">
      <h2 className="section-title">MCP Servers</h2>
      <p className="section-subtitle">
        Connect Model Context Protocol servers exposed over <strong>HTTP</strong> or{' '}
        <strong>SSE</strong>. Their tools are offered to the agent as{' '}
        <code>mcp__&lt;server&gt;__&lt;tool&gt;</code>. stdio / <code>.dxt</code> servers need a
        native host and are not supported in this extension.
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
          }}
        >
          {msg}
        </div>
      )}

      {/* ─── Marketplace ─────────────────────────────────────────────── */}
      <h3 className="section-title" style={{ fontSize: '15px', marginTop: '4px' }}>
        Marketplace
      </h3>
      <p className="section-subtitle" style={{ marginTop: 0 }}>
        Servers that work with ROVAI today. <strong>Open</strong> installs directly;{' '}
        <strong>API key</strong> needs a token pasted below first.
      </p>
      <div className="settings-card">
        {MCP_CATALOG.map((entry) => {
          const installed = installedUrls.has(entry.url.replace(/\/+$/, ''));
          const isBusy = busy === `cat-${entry.id}`;
          const authLabel = entry.auth === 'header' ? 'API key' : 'Open';
          const authColor = entry.auth === 'header' ? '#FF4F01' : '#168C58';
          const focused = focusCatalog === entry.id;
          return (
            <SettingRow
              key={entry.id}
              title={focused ? `${entry.name} (Requested by skill)` : entry.name}
              description={entry.description}
              badge={
                <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: 0.4,
                      color: authColor,
                      border: `1px solid ${authColor}`,
                      borderRadius: 4,
                      padding: '1px 5px',
                    }}
                  >
                    {authLabel}
                  </span>
                  {entry.transport === 'sse' && (
                    <span style={{ fontSize: 10, color: 'var(--fg-secondary)' }}>SSE</span>
                  )}
                  {entry.homepage && (
                    <a
                      href={entry.homepage}
                      target="_blank"
                      rel="noreferrer"
                      style={{ fontSize: 11, color: 'var(--fg-secondary)' }}
                    >
                      site ↗
                    </a>
                  )}
                </span>
              }
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end', minWidth: 220 }}>
                {entry.auth && entry.auth !== 'none' && !installed && (
                  <input
                    className="options-input"
                    placeholder={entry.authHint || 'Authorization: Bearer …'}
                    value={catalogHeaders[entry.id] || ''}
                    onChange={(e) =>
                      setCatalogHeaders((h) => ({ ...h, [entry.id]: e.target.value }))
                    }
                    style={{ minWidth: 220 }}
                  />
                )}
                <button
                  type="button"
                  className="secondary-btn"
                  disabled={installed || isBusy}
                  onClick={() => installCatalog(entry)}
                >
                  {installed ? 'Installed' : isBusy ? 'Installing…' : 'Install'}
                </button>
              </div>
            </SettingRow>
          );
        })}
      </div>

      {/* ─── Manual add ─────────────────────────────────────────────── */}
      <h3 className="section-title" style={{ fontSize: '15px' }}>
        Add manually
      </h3>
      <div className="settings-card">
        <SettingRow
          title="Custom server"
          description="Name, endpoint URL, and an optional auth header (e.g. Authorization: Bearer …)."
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: 260 }}>
            <input className="options-input" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
            <input
              className="options-input"
              placeholder="https://example.com/mcp"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
            <input
              className="options-input"
              placeholder="Header (optional)"
              value={header}
              onChange={(e) => setHeader(e.target.value)}
            />
            <button
              type="button"
              className="secondary-btn"
              onClick={addManual}
              disabled={busy === 'manual' || !url.trim()}
            >
              {busy === 'manual' ? 'Adding…' : 'Add server'}
            </button>
          </div>
        </SettingRow>
      </div>

      {/* ─── Installed ──────────────────────────────────────────────── */}
      <h3 className="section-title" style={{ fontSize: '15px' }}>
        Installed
      </h3>
      <div className="settings-card">
        {servers.length === 0 && (
          <SettingRow title="No servers" description="Install one from the marketplace above.">
            <span style={{ fontSize: 13, color: 'var(--fg-secondary)' }}>—</span>
          </SettingRow>
        )}

        {servers.map((s) => (
          <SettingRow
            key={s.id}
            title={s.name}
            description={
              s.connected
                ? `${s.url} · ${s.tools.length} tool(s)`
                : `${s.url} · ${s.lastError ? `error: ${s.lastError}` : 'not connected'}`
            }
          >
            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="button" className="secondary-btn" onClick={() => reconnect(s.id)} disabled={busy === s.id}>
                {s.connected ? 'Refresh' : 'Reconnect'}
              </button>
              <button type="button" className="secondary-btn" onClick={() => toggle(s)} disabled={busy === s.id}>
                {s.enabled ? 'Disable' : 'Enable'}
              </button>
              <button type="button" className="danger-btn" onClick={() => remove(s.id)} disabled={busy === s.id}>
                Remove
              </button>
            </div>
          </SettingRow>
        ))}
      </div>
    </div>
  );
};
