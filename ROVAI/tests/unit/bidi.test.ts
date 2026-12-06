import { describe, it, expect } from 'vitest';
import { detectTextDirection, isRtlText, postProcessBidiHtml } from '../../src/sidecar/lib/bidi';

describe('BiDi / RTL Detection and Utilities', () => {
  it('correctly identifies English-only text as ltr', () => {
    expect(detectTextDirection('Welcome to the agentic AI course for developers')).toBe('ltr');
    expect(isRtlText('This is a completely English sentence.')).toBe(false);
  });

  it('correctly identifies Arabic text as rtl', () => {
    expect(detectTextDirection('مرحبا بك في دورة بناء أنظمة الذكاء الاصطناعي')).toBe('rtl');
    expect(isRtlText('شرح تفصيلي للفيديو رقم 1')).toBe(true);
  });

  it('treats any line with Arabic mixed with English as rtl even when starting with English', () => {
    expect(detectTextDirection('React is used for بناء الواجهات')).toBe('rtl');
    expect(detectTextDirection('API ملف')).toBe('rtl');
    expect(detectTextDirection('- LangChain -> الـ orchestration framework')).toBe('rtl');
  });

  it('ignores code blocks when checking natural language direction', () => {
    const mixed = [
      'هذا شرح لكود بايثون التالي:',
      '```python',
      'def run_agent():',
      '    print("Hello world")',
      '    return True',
      '```',
    ].join('\n');
    expect(detectTextDirection(mixed)).toBe('rtl');

    const englishWithCode = [
      'Here is Python code:',
      '```python',
      '# تعليق عربي جوه الكود',
      'print("hi")',
      '```',
    ].join('\n');
    expect(detectTextDirection(englishWithCode)).toBe('ltr');
  });

  it('postProcessBidiHtml sets dir="rtl" on mixed/Arabic blocks and dir="ltr" on English-only blocks', () => {
    const raw =
      '<h2>Title in English</h2>' +
      '<h2>React شرح المكتبة</h2>' +
      '<ul><li>English item</li><li>API نقطة الدخول</li></ul>' +
      '<p>Pure English paragraph.</p>' +
      '<p>Mixed English and عربي paragraph.</p>';
    const processed = postProcessBidiHtml(raw);
    expect(processed).toContain('<h2 dir="ltr">Title in English</h2>');
    expect(processed).toContain('<h2 dir="rtl">React شرح المكتبة</h2>');
    expect(processed).toContain('<li dir="ltr">English item</li>');
    expect(processed).toContain('<li dir="rtl">API نقطة الدخول</li>');
    expect(processed).toContain('<p dir="ltr">Pure English paragraph.</p>');
    expect(processed).toContain('<p dir="rtl">Mixed English and عربي paragraph.</p>');
  });

  it('postProcessBidiHtml keeps pre blocks dir="ltr"', () => {
    const raw = '<p>شرح</p><pre><code>const x = 1;</code></pre>';
    const processed = postProcessBidiHtml(raw);
    expect(processed).toContain('<p dir="rtl">شرح</p>');
    expect(processed).toContain('<pre dir="ltr">');
  });

  it('postProcessBidiHtml sets dir on tables and isolates parenthetical English', () => {
    const raw = '<table><thead><tr><th>الأداة</th><th>متى تستخدم</th></tr></thead><tbody><tr><td>a</td><td>قبل صوت ساكن (consonant sound)</td></tr></tbody></table>';
    const processed = postProcessBidiHtml(raw);
    expect(processed).toContain('<table dir="rtl">');
    expect(processed).toContain('<th dir="rtl">الأداة</th>');
    expect(processed).toContain('<bdi dir="ltr">(consonant sound)</bdi>');
  });
});
