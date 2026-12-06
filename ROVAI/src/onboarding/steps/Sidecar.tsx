import React, { useState } from 'react';
import { CheckIcon, PanelIcon } from '../components/Icons';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const MOD = isMac ? '⌘' : 'Ctrl';

export const Sidecar: React.FC = () => {
  const [opened, setOpened] = useState(false);

  const handleOpenSidecar = async () => {
    try {
      if (typeof chrome !== 'undefined' && chrome.sidePanel?.open) {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab?.id != null) {
          // Let the SW record this tab as opted-in (tab-scoped panel)…
          chrome.runtime?.sendMessage({ type: 'ROVAI_OPEN_SIDECAR', payload: { tabId: tab.id } }).catch(() => {});
          // …and enable + open it right now with this button's user gesture.
          // setOptions is not awaited: Chrome drops the gesture across an await
          // and open() would then throw.
          chrome.sidePanel.setOptions({ tabId: tab.id, path: 'src/sidecar/index.html', enabled: true }).catch(() => {});
          await chrome.sidePanel.open({ tabId: tab.id });
        }
      }
      setOpened(true);
    } catch {
      setOpened(true);
    }
  };

  return (
    <section className="ob-step" data-testid="step-sidecar">
      <div className="ob-copy">
        <h1 className="ob-title">Keep it beside the page.</h1>
        <p className="ob-lede">
          The side panel stays next to whatever you are reading. Summarize a long PDF, pull a table out of a page or hand off a repetitive task without switching tabs.
        </p>
      </div>
      <div className="ob-stage">
        <div className="ob-keys" aria-label={`Shortcut ${MOD} Shift Y`}>
          <kbd>{MOD}</kbd><kbd>Shift</kbd><kbd>Y</kbd>
        </div>
        <p className="ob-list-text ob-center">Press this anywhere to open or close the panel.</p>
        <button type="button" onClick={handleOpenSidecar} className="rv-btn rv-btn--primary ob-wide" data-testid="btn-try-sidecar">
          {opened ? (<><CheckIcon /> Panel opened</>) : (<><PanelIcon /> Try it now</>)}
        </button>
      </div>
    </section>
  );
};
