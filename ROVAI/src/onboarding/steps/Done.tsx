import React from 'react';
import { completeOnboarding } from '../../shared/onboarding/state';
import { ArrowIcon, CheckIcon } from '../components/Icons';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const MOD = isMac ? '⌘' : 'Ctrl';

// Same bindings as the manifest commands.
const SHORTCUTS = [
  { keys: 'Y', label: 'Open or close the side panel' },
  { keys: 'U', label: 'Ask about the current page' },
  { keys: 'K', label: 'Inline assistant on the selected text' },
  { keys: 'L', label: 'Start or stop voice' },
];

export const Done: React.FC = () => {
  const handleOpenNtp = async () => {
    await completeOnboarding();
    if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
      await chrome.tabs.create({ url: chrome.runtime.getURL('src/ntp/index.html') });
      const current = await chrome.tabs.getCurrent();
      if (current?.id) await chrome.tabs.remove(current.id);
    } else {
      window.location.href = '../ntp/index.html';
    }
  };

  return (
    <section className="ob-step" data-testid="step-done">
      <div className="ob-copy">
        <span className="ob-success-mark ob-success-mark--lg"><CheckIcon size={28} /></span>
        <h1 className="ob-title">You're set.</h1>
        <p className="ob-lede">ROVAI is ready. These four shortcuts cover most of what you will do.</p>
        <button type="button" onClick={handleOpenNtp} className="rv-btn rv-btn--primary ob-cta" data-testid="btn-open-ntp">
          Start browsing
          <ArrowIcon />
        </button>
      </div>
      <div className="ob-stage">
        <dl className="ob-shortcuts">
          {SHORTCUTS.map((s) => (
            <div key={s.keys}>
              <dt>{s.label}</dt>
              <dd><kbd>{MOD}</kbd><kbd>Shift</kbd><kbd>{s.keys}</kbd></dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
};
