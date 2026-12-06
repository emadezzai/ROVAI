import { describe, it, expect, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MermaidBlock } from '../../src/sidecar/components/MermaidBlock';
import { renderMarkdown, renderMermaidDiagrams } from '../../src/export/print';
import mermaid from 'mermaid';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('MermaidBlock component', () => {
  it('renders SVG when mermaid.render succeeds', async () => {
    vi.spyOn(mermaid, 'render').mockResolvedValueOnce({
      svg: '<svg id="test-svg"><g><text>Node</text></g></svg>',
      bindFunctions: () => {},
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<MermaidBlock code="graph TD; A-->B;" />);
    });

    const diagram = container.querySelector('.mermaid-diagram');
    expect(diagram).not.toBeNull();
    expect(diagram?.innerHTML).toContain('test-svg');

    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it('renders Mermaid fences as SVG in the PDF print document', async () => {
    vi.spyOn(mermaid, 'render').mockResolvedValueOnce({
      svg: '<svg id="print-flowchart"><foreignObject><div xmlns="http://www.w3.org/1999/xhtml"><span>Competencies</span></div></foreignObject></svg>',
      bindFunctions: () => {},
    });
    const container = document.createElement('div');
    container.innerHTML = renderMarkdown('```mermaid\ngraph TD\nA-->B\n```');

    await renderMermaidDiagrams(container);

    expect(container.querySelector('pre')).toBeNull();
    expect(container.querySelector('.mermaid-diagram svg#print-flowchart')).not.toBeNull();
    expect(container.querySelector('.mermaid-diagram foreignObject')?.textContent).toContain('Competencies');
    vi.restoreAllMocks();
  });

  it('renders fallback when mermaid.render fails', async () => {
    vi.spyOn(mermaid, 'render').mockRejectedValueOnce(new Error('Syntax error in diagram'));

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<MermaidBlock code="invalid mermaid code" />);
    });

    const fallback = container.querySelector('.mermaid-fallback');
    expect(fallback).not.toBeNull();
    expect(fallback?.textContent).toContain('invalid mermaid code');

    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });
});
