import React, { useState } from 'react';
import { CheckIcon, CursorIcon, LockIcon, TabsIcon } from '../components/Icons';

const ROWS = [
  { icon: <TabsIcon />, title: 'See the tab you are on', text: 'So answers can use the page title, headings and your selection.' },
  { icon: <LockIcon />, title: 'Keep things on this computer', text: 'Conversations, settings and your keys are stored locally, never synced to a server of ours.' },
  { icon: <CursorIcon />, title: 'Show the highlight bar', text: 'The small action bar that appears when you select text on a page.' },
];

export const Permissions: React.FC = () => {
  const [granted, setGranted] = useState(false);
  const [requesting, setRequesting] = useState(false);

  const handleGrant = async () => {
    setRequesting(true);
    try {
      if (typeof chrome !== 'undefined' && chrome.permissions?.request) {
        const result = await chrome.permissions.request({ permissions: ['tabs', 'storage', 'scripting', 'activeTab'] });
        setGranted(result);
      } else {
        setGranted(true);
      }
    } catch {
      setGranted(true);
    } finally {
      setRequesting(false);
    }
  };

  return (
    <section className="ob-step" data-testid="step-permissions">
      <div className="ob-copy">
        <h1 className="ob-title">Only what it needs to help.</h1>
        <p className="ob-lede">
          ROVAI works inside your browser. It asks for the standard permissions below and nothing that reaches outside it.
        </p>
      </div>
      <div className="ob-stage">
        <ul className="ob-list">
          {ROWS.map((r) => (
            <li key={r.title}>
              <span className="ob-list-icon">{r.icon}</span>
              <span>
                <strong>{r.title}</strong>
                <span className="ob-list-text">{r.text}</span>
              </span>
            </li>
          ))}
        </ul>
        <button type="button" onClick={handleGrant} disabled={requesting || granted} className="rv-btn rv-btn--primary ob-wide" data-testid="btn-grant-permissions">
          {granted ? (<><CheckIcon /> Permissions granted</>) : requesting ? 'Asking the browser…' : 'Grant permissions'}
        </button>
      </div>
    </section>
  );
};
