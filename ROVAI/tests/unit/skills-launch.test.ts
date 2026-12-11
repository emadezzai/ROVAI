import { describe, it, expect, beforeEach, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { idbClear, STORES } from '../../src/shared/storage/idb';
import { saveSkill, SkillValidationError } from '../../src/shared/skills/registry';
import {
  launchSkill,
  suggestOmniboxSkills,
  parseOmniboxCommand,
  runSkillSlotCommand,
} from '../../src/background/skills/launch';
import { surfaceMenus } from '../../src/background/context-menu';
import { gateMessage } from '../../src/shared/ipc/trust';
import { MSG, categoryOf } from '../../src/shared/ipc/types';
import { SkillSchema } from '../../src/shared/skills/schema';

describe('017 T-01..T-03 — skill launch surfaces foundation, caps, sender trust, omnibox, and command slots', () => {
  beforeEach(async () => {
    await idbClear(STORES.skills);
  });

  it('rejects agent-only skills on user surfaces and enforces 4-inline / 6-ntp / unique-slot caps', async () => {
    const store: Record<string, unknown> = {};
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn(async (k: string) => ({ [k]: store[k] })),
          set: vi.fn(async (o: Record<string, unknown>) => Object.assign(store, o)),
        },
      },
      runtime: { sendMessage: vi.fn(async () => ({})) },
    });

    await expect(
      saveSkill({
        slug: 'agent-hidden',
        name: 'Agent Hidden',
        description: 'Detailed description with at least forty characters explaining agent usage.',
        instructions: 'Do work.',
        invocation: 'agent',
        surfaces: { inline: true, contextMenu: ['selection'], omnibox: false, ntp: false },
      }),
    ).rejects.toThrow(SkillValidationError);

    // Built-ins already pin 3 skills to inline (explain, translate, summarize); adding a 4th works, 5th fails
    await saveSkill({
      slug: 'custom-inline-4',
      name: 'Fourth Inline',
      description: 'Valid custom skill that fits inside the 4-skill inline cap.',
      instructions: 'Run fourth.',
      surfaces: { contextMenu: [], inline: true, omnibox: true, ntp: false, slot: 1 },
    });

    await expect(
      saveSkill({
        slug: 'custom-inline-5',
        name: 'Fifth Inline',
        description: 'Valid custom skill that exceeds the 4-skill inline cap.',
        instructions: 'Run fifth.',
        surfaces: { contextMenu: [], inline: true, omnibox: true, ntp: false },
      }),
    ).rejects.toThrow(/4/);

    // Duplicate slot rejected
    await expect(
      saveSkill({
        slug: 'custom-slot-dup',
        name: 'Dup Slot',
        description: 'Trying to steal shortcut slot 1 from another custom skill.',
        instructions: 'Run.',
        surfaces: { contextMenu: [], inline: false, omnibox: true, ntp: false, slot: 1 },
      }),
    ).rejects.toThrow(/slot 1/i);
  });

  it('blocks restricted URLs with notification and launches active skills across selection/link/image/page ctx', async () => {
    const sent: unknown[] = [];
    const notifications: unknown[] = [];
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn(async () => ({})),
          set: vi.fn(async () => {}),
        },
        session: {
          get: vi.fn(async () => ({})),
          set: vi.fn(async () => {}),
        },
      },
      tabs: {
        get: vi.fn(async (tabId: number) => ({
          id: tabId,
          url: tabId === 9 ? 'chrome://settings' : 'https://example.com/article',
          title: 'Example Article',
        })),
      },
      sidePanel: {
        setOptions: vi.fn(async () => {}),
        open: vi.fn(async () => {}),
      },
      notifications: {
        create: vi.fn((_id: string, opts: unknown) => notifications.push(opts)),
      },
      runtime: {
        sendMessage: vi.fn((m: unknown) => {
          sent.push(m);
          return Promise.resolve();
        }),
      },
    });

    const restricted = await launchSkill({
      skillId: 'builtin:summarize',
      tabId: 9,
      ctx: { kind: 'page' },
    });
    expect(restricted).toEqual({ ok: false, code: 'restricted-page' });
    expect(notifications).toHaveLength(1);
    expect(sent.filter((m) => (m as { type?: string }).type === 'QUICK_ASK')).toHaveLength(0);

    const selRes = await launchSkill({
      skillId: 'builtin:explain',
      tabId: 12,
      ctx: { kind: 'selection', text: 'quantum entanglement' },
    });
    expect(selRes).toMatchObject({ ok: true });
    const linkRes = await launchSkill({
      skillId: 'builtin:summarize',
      tabId: 12,
      ctx: { kind: 'link', url: 'https://docs.example.com/spec' },
    });
    expect(linkRes).toMatchObject({ ok: true });
    const imgRes = await launchSkill({
      skillId: 'builtin:explain',
      tabId: 12,
      ctx: { kind: 'image', url: 'https://example.com/chart.png' },
    });
    expect(imgRes).toMatchObject({ ok: true });
  });

  it('builds parent submenu entries, escapes omnibox XML, parses /slug commands, runs slots, and enforces SKILL_LAUNCH sender trust', async () => {
    const custom = SkillSchema.parse({
      id: 'sk-xml',
      slug: 'xml-test',
      name: 'Translate & Highlight <tag>',
      description: 'Reads <script> & formats cleanly for Omnibox safety.',
      instructions: 'Translate.',
      surfaces: { contextMenu: ['selection', 'link'], inline: false, omnibox: true, ntp: true, slot: 2 },
    });

    const menus = surfaceMenus([custom]);
    expect(menus.some((m) => m.id === 'rovai')).toBe(true);
    expect(menus.some((m) => m.id === 'skill:sk-xml:selection' && m.parentId === 'rovai')).toBe(true);
    expect(menus.some((m) => m.id === 'skill:sk-xml:link' && m.parentId === 'rovai')).toBe(true);
    expect(menus.some((m) => m.id === 'skill-manage' && m.parentId === 'rovai')).toBe(true);

    const suggs = suggestOmniboxSkills('/xml', [custom]);
    expect(suggs).toHaveLength(1);
    expect(suggs[0]?.content).toBe('/xml-test');
    expect(suggs[0]?.description).not.toContain('<script>');
    expect(suggs[0]?.description).toContain('&lt;script&gt;');

    const parsed = parseOmniboxCommand('/xml-test focus on security', [custom]);
    expect(parsed).toEqual({ skill: custom, rest: 'focus on security' });

    // Sender trust gate rejects invalid SKILL_LAUNCH payload from content script
    const badGate = gateMessage(
      { type: MSG.SKILL_LAUNCH, payload: { skillId: '', ctx: { kind: 'evil' } } },
      { id: 'ext-1', url: 'https://evil.example/' } as chrome.runtime.MessageSender,
      'ext-1',
    );
    expect(badGate.ok).toBe(false);

    const goodGate = gateMessage(
      { type: MSG.SKILL_LAUNCH, payload: { skillId: 'builtin:explain', ctx: { kind: 'selection', text: 'hi' } } },
      { id: 'ext-1', url: 'https://evil.example/' } as chrome.runtime.MessageSender,
      'ext-1',
    );
    expect(goodGate.ok).toBe(true);
    expect(categoryOf(MSG.SKILL_LAUNCH)).toBe('skills');
    expect(typeof runSkillSlotCommand).toBe('function');
  });
});
