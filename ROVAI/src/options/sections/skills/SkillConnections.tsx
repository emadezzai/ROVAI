import React, { useEffect, useState } from 'react';
import { MSG } from '../../../shared/ipc/types';
import type { SkillMcpReq } from '../../../shared/skills/schema';

export interface McpServerInfo {
  id: string;
  slug?: string;
  name: string;
  url: string;
  enabled: boolean;
  connected: boolean;
  lastError?: string;
  tools: Array<{
    name: string;
    description?: string;
    annotations?: { readOnlyHint?: boolean };
  }>;
}

export interface SkillConnectionsProps {
  requirements: SkillMcpReq[];
  disabled?: boolean;
  serversOverride?: McpServerInfo[];
  onChange: (next: SkillMcpReq[]) => void;
}

export const SkillConnections: React.FC<SkillConnectionsProps> = ({
  requirements,
  disabled = false,
  serversOverride,
  onChange,
}) => {
  const [servers, setServers] = useState<McpServerInfo[]>(serversOverride ?? []);
  const [selectedServerId, setSelectedServerId] = useState('');

  useEffect(() => {
    if (serversOverride) {
      setServers(serversOverride);
      return;
    }
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return;
    chrome.runtime
      .sendMessage({ type: MSG.GET_STDIO_MCP_SERVERS })
      .then((res: { ok?: boolean; servers?: McpServerInfo[] } | undefined) => {
        if (res?.ok && Array.isArray(res.servers)) {
          setServers(res.servers);
        }
      })
      .catch(() => {});
  }, [serversOverride]);

  const addBinding = () => {
    if (disabled) return;
    const id = selectedServerId || servers[0]?.id;
    if (!id || requirements.some((r) => r.serverId === id)) return;
    const srv = servers.find((s) => s.id === id);
    const defaultTools = (srv?.tools ?? []).slice(0, 10).map((t) => ({
      name: t.name,
      class: (t.annotations?.readOnlyHint === true ? 'read' : undefined) as 'read' | 'write' | undefined,
    }));
    onChange([...requirements, { serverId: id, tools: defaultTools, optional: false }]);
    setSelectedServerId('');
  };

  const toggleTool = (reqIndex: number, toolName: string, srv?: McpServerInfo) => {
    const target = requirements[reqIndex];
    const has = target.tools.some((t) => t.name === toolName);
    const serverTool = srv?.tools.find((t) => t.name === toolName);
    const nextTools = has
      ? target.tools.filter((t) => t.name !== toolName)
      : [
          ...target.tools,
          {
            name: toolName,
            class: serverTool?.annotations?.readOnlyHint === true ? ('read' as const) : undefined,
          },
        ];
    const copy = [...requirements];
    copy[reqIndex] = { ...target, tools: nextTools };
    onChange(copy);
  };

  const setToolClass = (reqIndex: number, toolName: string, cls: 'read' | 'write') => {
    const target = requirements[reqIndex];
    const copy = [...requirements];
    copy[reqIndex] = {
      ...target,
      tools: target.tools.map((t) => (t.name === toolName ? { ...t, class: cls } : t)),
    };
    onChange(copy);
  };

  return (
    <div className="skill-field skill-connections" data-testid="skill-connections-section">
      <div className="skill-conn-head">
        <span>Connected tools (MCP)</span>
        <a
          href="#mcp"
          className="slash-manage-link"
          onClick={(e) => {
            if (typeof window !== 'undefined') {
              e.preventDefault();
              window.location.hash = 'mcp';
            }
          }}
        >
          Manage MCP servers
        </a>
      </div>

      {requirements.map((req, idx) => {
        const srv = servers.find((s) => s.id === req.serverId || s.slug === req.serverId);
        const srvTools = srv?.tools ?? [];
        const availableSet = new Set(srvTools.map((t) => t.name));
        const driftTools = srv?.connected
          ? req.tools.filter((t) => !availableSet.has(t.name)).map((t) => t.name)
          : [];

        return (
          <div key={req.serverId} className="skill-conn-card" data-testid={`skill-conn-${req.serverId}`}>
            <div className="skill-conn-row">
              <strong>{srv?.name ?? req.catalogId ?? req.serverId}</strong>
              <span className="skill-field-hint">
                {srv ? (srv.connected ? 'connected' : 'disconnected') : 'not installed'}
              </span>
              {!disabled && (
                <button
                  type="button"
                  className="skill-site-del"
                  aria-label={`Remove ${req.serverId}`}
                  onClick={() => onChange(requirements.filter((_, i) => i !== idx))}
                >
                  ×
                </button>
              )}
            </div>

            {driftTools.length > 0 && (
              <div className="skills-banner skills-banner--warn" data-testid="skill-mcp-drift">
                Missing tools on connected server: {driftTools.join(', ')}
              </div>
            )}

            <label className="skill-check">
              <input
                type="checkbox"
                checked={Boolean(req.optional)}
                disabled={disabled}
                onChange={(e) => {
                  const copy = [...requirements];
                  copy[idx] = { ...req, optional: e.target.checked };
                  onChange(copy);
                }}
              />
              <span>Optional (do not lock skill if server is absent)</span>
            </label>

            {srvTools.length > 0 ? (
              <div className="skill-conn-tools">
                {srvTools.map((t) => {
                  const bound = req.tools.find((b) => b.name === t.name);
                  const effectiveClass =
                    bound?.class ?? (t.annotations?.readOnlyHint === true ? 'read' : 'write');
                  return (
                    <div key={t.name} className="skill-conn-tool-row">
                      <label className="skill-check">
                        <input
                          type="checkbox"
                          checked={Boolean(bound)}
                          disabled={disabled}
                          data-testid={`skill-mcp-tool-${t.name}`}
                          onChange={() => toggleTool(idx, t.name, srv)}
                        />
                        <code>{t.name}</code>
                      </label>
                      {bound && (
                        <select
                          aria-label={`Permission class for ${t.name}`}
                          disabled={disabled}
                          value={effectiveClass}
                          data-testid={`skill-mcp-class-${t.name}`}
                          onChange={(e) =>
                            setToolClass(idx, t.name, e.target.value as 'read' | 'write')
                          }
                        >
                          <option value="read">read (no confirmation)</option>
                          <option value="write">write (confirm)</option>
                        </select>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="skill-field-hint">
                Declared tools: {req.tools.map((t) => t.name).join(', ') || 'none'}
              </div>
            )}
          </div>
        );
      })}

      {!disabled && servers.length > 0 && (
        <div className="skill-site-add">
          <select
            aria-label="MCP server"
            value={selectedServerId}
            data-testid="skill-mcp-select"
            onChange={(e) => setSelectedServerId(e.target.value)}
          >
            <option value="">Select MCP server…</option>
            {servers
              .filter((s) => !requirements.some((r) => r.serverId === s.id))
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.connected ? 'connected' : 'offline'})
                </option>
              ))}
          </select>
          <button
            type="button"
            className="secondary-btn"
            data-testid="skill-mcp-add-btn"
            onClick={addBinding}
          >
            Bind server
          </button>
        </div>
      )}
    </div>
  );
};
