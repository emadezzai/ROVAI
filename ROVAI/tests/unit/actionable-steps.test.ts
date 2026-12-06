import { describe, it, expect } from 'vitest';

import {
  markActionableSteps,
  isNextStepsHeading,
  stepTextFrom,
  STEP_ATTR,
} from '../../src/sidecar/lib/actionableSteps';

function parse(html: string): HTMLDivElement {
  const div = document.createElement('div');
  div.innerHTML = html;
  return div;
}

describe('isNextStepsHeading', () => {
  it('recognises the Arabic and English phrasings', () => {
    for (const heading of [
      'الخطوة الجاية',
      'الخطوات الجايه',
      'الخطوات التالية',
      'خطوات مقترحة',
      'Next steps',
      "What's next",
      'Suggested next steps',
    ]) {
      expect(isNextStepsHeading(heading)).toBe(true);
    }
  });

  it('ignores unrelated headings and long prose', () => {
    expect(isNextStepsHeading('خطط الأسعار')).toBe(false);
    expect(isNextStepsHeading('Pricing table')).toBe(false);
    expect(isNextStepsHeading(`الخطوة الجاية ${'ط'.repeat(100)}`)).toBe(false);
  });
});

describe('markActionableSteps', () => {
  it('marks the list that follows a next-steps heading', () => {
    const html = markActionableSteps(
      '<h3>الخطوة الجاية</h3><ol><li>افتح صفحة Pricing</li><li>افتح رابط الـ FAQ</li></ol>',
    );
    const items = parse(html).querySelectorAll(`li[${STEP_ATTR}]`);
    expect(items).toHaveLength(2);
    expect(items[0].getAttribute(STEP_ATTR)).toBe('افتح صفحة Pricing');
    expect(items[0].getAttribute('role')).toBe('button');
    expect(items[0].getAttribute('tabindex')).toBe('0');
  });

  it('leaves ordinary lists alone', () => {
    const html = '<h3>خطط الأسعار</h3><ul><li>Free</li><li>Pro</li></ul>';
    expect(markActionableSteps(html)).toBe(html);
    expect(parse(markActionableSteps(html)).querySelectorAll(`[${STEP_ATTR}]`)).toHaveLength(0);
  });

  it('marks only the list under the steps heading, not earlier ones', () => {
    const html = markActionableSteps(
      '<h3>الخطط</h3><ul><li>Free</li></ul><h3>الخطوة الجاية</h3><ol><li>افتح Pricing</li></ol>',
    );
    const marked = parse(html).querySelectorAll(`[${STEP_ATTR}]`);
    expect(marked).toHaveLength(1);
    expect(marked[0].textContent).toBe('افتح Pricing');
  });

  it('skips a step that is really a paragraph', () => {
    const long = 'ط'.repeat(400);
    const html = markActionableSteps(`<h3>Next steps</h3><ol><li>${long}</li><li>short one</li></ol>`);
    const marked = parse(html).querySelectorAll(`[${STEP_ATTR}]`);
    expect(marked).toHaveLength(1);
    expect(marked[0].textContent).toBe('short one');
  });

  it('reaches a list separated from the heading by a lead-in paragraph', () => {
    const html = markActionableSteps(
      '<p>الخطوة الجاية:</p><p>اختار واحدة:</p><ol><li>افتح Pricing</li></ol>',
    );
    expect(parse(html).querySelectorAll(`[${STEP_ATTR}]`)).toHaveLength(1);
  });

  it('collapses whitespace so the sent step is one clean line', () => {
    const html = markActionableSteps('<h3>Next steps</h3><ol><li>open\n  the   page</li></ol>');
    expect(parse(html).querySelector(`[${STEP_ATTR}]`)?.getAttribute(STEP_ATTR)).toBe(
      'open the page',
    );
  });

  it('returns the input untouched when there is no steps heading at all', () => {
    const html = '<p>مجرد نص</p>';
    expect(markActionableSteps(html)).toBe(html);
  });
});

describe('stepTextFrom', () => {
  it('finds the step from a click on a nested element', () => {
    const container = parse(
      markActionableSteps('<h3>Next steps</h3><ol><li>open <code>Pricing</code></li></ol>'),
    );
    const code = container.querySelector('code')!;
    expect(stepTextFrom(code)).toBe('open Pricing');
  });

  it('returns null outside a step', () => {
    const container = parse('<p>plain</p>');
    expect(stepTextFrom(container.querySelector('p'))).toBeNull();
    expect(stepTextFrom(null)).toBeNull();
  });
});
