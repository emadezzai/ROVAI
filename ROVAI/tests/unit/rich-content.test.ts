import { describe, it, expect } from 'vitest';
import { splitRichContent } from '../../src/sidecar/lib/richContent';

describe('splitRichContent with mermaid and quiz', () => {
  it('extracts mermaid block into kind: mermaid segment', () => {
    const text = `
Here is an overview of the agent:

\`\`\`mermaid
graph TD
  User --> Agent
  Agent --> Tool
\`\`\`

Let's continue.
`;

    const segments = splitRichContent(text);
    expect(segments.length).toBe(3);
    expect(segments[0].kind).toBe('md');
    expect(segments[1].kind).toBe('mermaid');
    if (segments[1].kind === 'mermaid') {
      expect(segments[1].code).toContain('graph TD');
      expect(segments[1].code).toContain('User --> Agent');
    }
    expect(segments[2].kind).toBe('md');
  });

  it('extracts quiz block into kind: quiz segment with parsed questions', () => {
    const text = `
الشرح انتهى وهنا الكويز:

\`\`\`quiz
{
  "questions": [
    {
      "question": "ما هو دور LangChain؟",
      "options": ["تطوير واجهات", "ربط النماذج بالأدوات", "تصميم قواعد بيانات"],
      "answer": 1
    }
  ]
}
\`\`\`
`;

    const segments = splitRichContent(text);
    expect(segments.length).toBe(2);
    expect(segments[0].kind).toBe('md');
    expect(segments[1].kind).toBe('quiz');
    if (segments[1].kind === 'quiz') {
      expect(segments[1].questions).toHaveLength(1);
      expect(segments[1].questions[0].question).toBe('ما هو دور LangChain؟');
      expect(segments[1].questions[0].answer).toBe(1);
    }
  });

  it('collapses fenced commands and code by default', () => {
    const segments = splitRichContent('Run this:\n\n```bash\nnpm run build\n```\n\n```ts\nconst answer = 42;\n```');
    const html = segments.filter((s) => s.kind === 'md').map((s) => s.html).join('');
    expect(html).toContain('collapsed-code" open');
    expect(html).toContain('عرض الأوامر');
    expect(html).toContain('عرض الكود');
    expect(html).toContain('npm run build');
  });

  it('keeps executable command blocks direction-safe for RTL content', () => {
    const segments = splitRichContent('نفّذ:\n\n```shell\ncd /tmp\nprintf "ok"\n```');
    const html = segments.find((s) => s.kind === 'md')?.html ?? '';
    expect(html).toContain('class="collapsed-code"');
    expect(html).toContain('class="collapsed-code-language">shell</code>');
  });

  it('handles interleaved images, mermaid diagrams, and quizzes', () => {
    const text = `
Intro text
[[img:1]]
Mid text
\`\`\`mermaid
graph LR
  A --> B
\`\`\`
\`\`\`quiz
Q: Is this working?
A) Yes [correct]
B) No
\`\`\`
`;

    const screenshots = { '1': 'data:image/png;base64,sample' };
    const segments = splitRichContent(text, screenshots);

    const kinds = segments.map((s) => s.kind);
    expect(kinds).toContain('md');
    expect(kinds).toContain('image');
    expect(kinds).toContain('mermaid');
    expect(kinds).toContain('quiz');
  });
});
