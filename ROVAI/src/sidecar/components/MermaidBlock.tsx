import React, { useEffect, useState, useRef } from 'react';
import mermaid from 'mermaid';

export interface MermaidBlockProps {
  code: string;
}

let mermaidInitialized = false;

function ensureMermaid() {
  if (!mermaidInitialized) {
    try {
      mermaid.initialize({
        startOnLoad: false,
        theme: 'default',
        securityLevel: 'loose',
        suppressErrorRendering: true,
      });
      mermaidInitialized = true;
    } catch {
      /* ignore init error */
    }
  }
}

export const MermaidBlock: React.FC<MermaidBlockProps> = ({ code }) => {
  const [svgHtml, setSvgHtml] = useState<string | null>(null);
  const [hasError, setHasError] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    ensureMermaid();

    const renderDiagram = async () => {
      try {
        const id = `mermaid-svg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const cleanCode = code.trim();
        if (!cleanCode) return;

        const { svg } = await mermaid.render(id, cleanCode);
        if (!cancelled) {
          setSvgHtml(svg);
          setHasError(false);
        }
      } catch {
        if (!cancelled) {
          setHasError(true);
        }
      }
    };

    renderDiagram();

    return () => {
      cancelled = true;
    };
  }, [code]);

  if (hasError || !svgHtml) {
    return (
      <div className="mermaid-fallback" dir="ltr">
        <div style={{ fontSize: '11px', opacity: 0.7, marginBottom: '4px', fontWeight: 600 }}>
          📊 مخطط معماري / ذهني (Mermaid)
        </div>
        <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'monospace' }}>
          <code>{code.trim()}</code>
        </pre>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="mermaid-diagram"
      dir="ltr"
      dangerouslySetInnerHTML={{ __html: svgHtml }}
    />
  );
};
