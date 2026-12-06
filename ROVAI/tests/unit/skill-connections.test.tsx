import React from 'react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createRoot } from 'react-dom/client';
import { SkillConnections } from '../../src/options/sections/skills/SkillConnections';

describe('022 T-04 — SkillConnections Options editor & drift banner', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
  });

  it('displays drift warning when connected server drops a declared tool and lets user toggle read/write', async () => {
    let latest: unknown = null;
    const root = createRoot(container);
    root.render(
      <SkillConnections
        requirements={[
          {
            serverId: 'srv-1',
            tools: [
              { name: 'get_issue', class: 'read' },
              { name: 'deleted_tool', class: 'write' },
            ],
            optional: false,
          },
        ]}
        serversOverride={[
          {
            id: 'srv-1',
            name: 'Linear',
            url: 'https://mcp.linear.app',
            enabled: true,
            connected: true,
            tools: [
              { name: 'get_issue', annotations: { readOnlyHint: true } },
              { name: 'create_issue' },
            ],
          },
        ]}
        onChange={(next) => {
          latest = next;
        }}
      />,
    );

    await vi.waitFor(() => {
      expect(container.querySelector('[data-testid="skill-mcp-drift"]')?.textContent).toContain('deleted_tool');
    });

    container.querySelector<HTMLInputElement>('[data-testid="skill-mcp-tool-create_issue"]')!.click();
    expect(latest).toBeTruthy();

    root.unmount();
  });
});
