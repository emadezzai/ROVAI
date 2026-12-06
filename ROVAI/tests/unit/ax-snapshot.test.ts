import { describe, expect, it } from 'vitest';
import {
  diffSnapshots,
  RefMap,
  renderSnapshot,
  type AXNode,
} from '../../src/background/capture/ax-snapshot';

const str = (v: string) => ({ type: 'string', value: v });

function node(partial: Partial<AXNode> & { nodeId: string }): AXNode {
  return { ...partial };
}

describe('renderSnapshot', () => {
  it('renders an indented tree with refs on actionable nodes only', () => {
    const nodes: AXNode[] = [
      node({ nodeId: 'root', role: str('RootWebArea'), childIds: ['h', 'f', 't'] }),
      node({ nodeId: 'h', role: str('heading'), name: str('Quiz'), childIds: [] }),
      node({
        nodeId: 'f',
        role: str('radio'),
        name: str('print("Hello, world!")'),
        backendDOMNodeId: 42,
        properties: [{ name: 'checked', value: { type: 'boolean', value: true } }],
      }),
      node({
        nodeId: 't',
        role: str('textbox'),
        name: str('Answer'),
        value: str('draft'),
        backendDOMNodeId: 43,
      }),
    ];

    const refs = new RefMap();
    const { text, actionable } = renderSnapshot(nodes, refs);

    expect(text).toContain('- heading "Quiz"');
    expect(text).toContain('- radio "print(\\"Hello, world!\\")" [checked] [ref=e1]');
    expect(text).toContain('- textbox "Answer" [ref=e2]: "draft"');
    expect(actionable).toBe(2);
    // Root wrapper is not emitted as a line.
    expect(text).not.toContain('RootWebArea');
  });

  it('drops unnamed generic containers but keeps their children', () => {
    const nodes: AXNode[] = [
      node({ nodeId: 'root', role: str('RootWebArea'), childIds: ['g'] }),
      node({ nodeId: 'g', role: str('generic'), childIds: ['b'] }),
      node({ nodeId: 'b', role: str('button'), name: str('Go'), backendDOMNodeId: 7 }),
    ];
    const { text } = renderSnapshot(nodes, new RefMap());
    expect(text).toBe('- button "Go" [ref=e1]');
  });

  it('keeps stable refs across snapshots of the same document', () => {
    const make = () => [
      node({ nodeId: 'root', role: str('RootWebArea'), childIds: ['b'] }),
      node({ nodeId: 'b', role: str('button'), name: str('Go'), backendDOMNodeId: 7 }),
    ];
    const refs = new RefMap();
    const first = renderSnapshot(make(), refs).text;
    refs.beginSnapshot();
    const second = renderSnapshot(make(), refs).text;
    expect(second).toBe(first);
  });
});

describe('RefMap', () => {
  it('assigns nth occurrence for duplicate (role, name) nodes', () => {
    const refs = new RefMap();
    const r1 = refs.mint({ backendNodeId: 1, role: 'button', name: 'Save' });
    const r2 = refs.mint({ backendNodeId: 2, role: 'button', name: 'Save' });
    expect(refs.get(r1)?.nth).toBe(0);
    expect(refs.get(r2)?.nth).toBe(1);
    expect(r1).not.toBe(r2);
  });

  it('reset clears stable refs so a new document renumbers', () => {
    const refs = new RefMap();
    refs.mint({ backendNodeId: 1, role: 'link', name: 'a' });
    refs.reset();
    const r = refs.mint({ backendNodeId: 99, role: 'link', name: 'b' });
    expect(r).toBe('e1');
  });
});

describe('diffSnapshots', () => {
  it('returns empty when unchanged', () => {
    const d = diffSnapshots('a\nb', 'a\nb');
    expect(d.changed).toBe(false);
  });

  it('reports only the changed window', () => {
    const before = '- heading "A"\n- button "X" [ref=e1]\n- link "L" [ref=e2]';
    const after = '- heading "A"\n- button "Y" [ref=e1]\n- link "L" [ref=e2]';
    const d = diffSnapshots(before, after);
    expect(d.changed).toBe(true);
    expect(d.text).toContain('- - button "X"');
    expect(d.text).toContain('+ - button "Y"');
    expect(d.text).not.toContain('heading');
  });
});
