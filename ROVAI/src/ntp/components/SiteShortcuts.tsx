import React from 'react';

interface Shortcut {
  label: string;
  url: string;
  /** Bundled logo under public/icons/logos/ (MV3 CSP allows self images only). */
  icon: string;
  /** Show the artwork full-bleed instead of inside a white tile. */
  full?: boolean;
}

// Pinned launch row on the NTP. Rovlingo stays first — the user's own product.
const SHORTCUTS: Shortcut[] = [
  { label: 'Rovlingo', url: 'https://rovlingo.com/', icon: 'icons/logos/rovlingo.png' },
  { label: 'YouTube', url: 'https://www.youtube.com/', icon: 'icons/logos/youtube.svg' },
  { label: 'Gemini', url: 'https://gemini.google.com/', icon: 'icons/logos/googlegemini.svg' },
  { label: 'Claude', url: 'https://claude.ai/', icon: 'icons/logos/claude.svg' },
  { label: 'ChatGPT', url: 'https://chatgpt.com/', icon: 'icons/logos/chatgpt.svg', full: true },
];

const iconUrl = (path: string) =>
  typeof chrome !== 'undefined' && chrome.runtime?.getURL
    ? chrome.runtime.getURL(path)
    : `/${path}`;

export const SiteShortcuts: React.FC = () => (
  <nav className="cc-ntp-shortcuts" aria-label="Site shortcuts">
    {SHORTCUTS.map((s) => (
      <a key={s.url} className="cc-ntp-shortcut" href={s.url}>
        <span
          className={`cc-ntp-shortcut-icon${s.full ? ' cc-ntp-shortcut-icon--full' : ''}`}
          aria-hidden="true"
        >
          <img src={iconUrl(s.icon)} alt="" draggable={false} />
        </span>
        <span className="cc-ntp-shortcut-label">{s.label}</span>
      </a>
    ))}
  </nav>
);
