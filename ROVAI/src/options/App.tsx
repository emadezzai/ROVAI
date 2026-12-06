import React, { useState, useEffect } from 'react';
import { useOptionsSettings } from './useOptionsSettings';
import { General } from './sections/General';
import { Model } from './sections/Model';
import { Voice } from './sections/Voice';
import { Agent } from './sections/Agent';
import { Appearance } from './sections/Appearance';
import { Privacy } from './sections/Privacy';
import { Sync } from './sections/Sync';
import { SkillsPage } from './sections/skills/SkillsPage';
import { Mcp } from './sections/Mcp';
import { Shortcuts } from './sections/Shortcuts';
import { Tasks } from './sections/Tasks';
import { Memories } from './sections/Memories';
import { Diagnostics } from './sections/Diagnostics';
import { About } from './sections/About';
import { RovaiLogo } from '../sidecar/components/RovaiLogo';
import './styles/options.css';

export type SectionId =
  | 'general'
  | 'model'
  | 'voice'
  | 'agent'
  | 'appearance'
  | 'privacy'
  | 'sync'
  | 'skills'
  | 'mcp'
  | 'tasks'
  | 'memories'
  | 'shortcuts'
  | 'diagnostics'
  | 'about';

interface NavSection {
  id: SectionId;
  label: string;
  icon: React.ReactNode;
}

const NAV_SECTIONS: NavSection[] = [
  {
    id: 'general',
    label: 'General',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </svg>
    ),
  },
  {
    id: 'model',
    label: 'Model & AI',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 2L15 8L21 9L17 14L18 20L12 17L6 20L7 14L3 9L9 8L12 2Z" />
      </svg>
    ),
  },
  {
    id: 'voice',
    label: 'Voice & Audio',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
        <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
        <line x1="12" y1="19" x2="12" y2="23" />
        <line x1="8" y1="23" x2="16" y2="23" />
      </svg>
    ),
  },
  {
    id: 'agent',
    label: 'Agent',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="4" y="8" width="16" height="12" rx="2" />
        <path d="M12 8V4M8 4h8" />
        <circle cx="9" cy="13" r="1" fill="currentColor" />
        <circle cx="15" cy="13" r="1" fill="currentColor" />
        <path d="M9 17h6" />
      </svg>
    ),
  },
  {
    id: 'appearance',
    label: 'Appearance',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="5" />
        <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
      </svg>
    ),
  },
  {
    id: 'privacy',
    label: 'Privacy & Data',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      </svg>
    ),
  },
  {
    id: 'sync',
    label: 'Sync & Backup',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M21 2v6h-6" />
        <path d="M3 12a9 9 0 0 1 15-6.7L21 8" />
        <path d="M3 22v-6h6" />
        <path d="M21 12a9 9 0 0 1-15 6.7L3 16" />
      </svg>
    ),
  },
  {
    id: 'skills',
    label: 'Skills',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M13 2 3 14h7l-1 8 10-12h-7l1-8Z" />
      </svg>
    ),
  },
  {
    id: 'mcp',
    label: 'MCP Servers',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M4 7h16M4 12h16M4 17h16" />
        <circle cx="8" cy="7" r="1.6" fill="currentColor" />
        <circle cx="16" cy="12" r="1.6" fill="currentColor" />
        <circle cx="10" cy="17" r="1.6" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: 'tasks',
    label: 'Schedules',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 3" />
      </svg>
    ),
  },
  {
    id: 'memories',
    label: 'Memories',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 3a7 7 0 0 0-7 7c0 2.4 1.2 4.1 2.6 5.4.9.9 1.4 1.6 1.4 2.6v1h6v-1c0-1 .5-1.7 1.4-2.6C17.8 14.1 19 12.4 19 10a7 7 0 0 0-7-7z" />
        <path d="M9 21h6" />
      </svg>
    ),
  },
  {
    id: 'shortcuts',
    label: 'Shortcuts',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="2" y="4" width="20" height="16" rx="2" />
        <path d="M6 8h.01M10 8h.01M14 8h.01M18 8h.01M8 12h.01M12 12h.01M16 12h.01M7 16h10" />
      </svg>
    ),
  },
  {
    id: 'diagnostics',
    label: 'Diagnostics',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M9 3h6M10 3v5.5L4.5 18a2 2 0 0 0 1.8 3h11.4a2 2 0 0 0 1.8-3L14 8.5V3" />
        <path d="M7.5 15h9" />
      </svg>
    ),
  },
  {
    id: 'about',
    label: 'About',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="10" />
        <line x1="12" y1="16" x2="12" y2="12" />
        <line x1="12" y1="8" x2="12.01" y2="8" />
      </svg>
    ),
  },
];

export function App() {
  const { settings, loading, saveSuccess, update } = useOptionsSettings();

  // Apply the chosen theme to the options page, following the OS while on "system".
  useEffect(() => {
    const root = document.documentElement;
    const mode = settings.theme || 'system';
    if (mode !== 'system') {
      root.setAttribute('data-theme', mode);
      return;
    }
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const apply = () => root.setAttribute('data-theme', mq?.matches ? 'dark' : 'light');
    apply();
    if (!mq) return;
    if (mq.addEventListener) {
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
    mq.addListener(apply);
    return () => mq.removeListener(apply);
  }, [settings.theme]);

  const [activeSection, setActiveSection] = useState<SectionId>(() => {
    const hash = window.location.hash.replace('#', '') as SectionId;
    return NAV_SECTIONS.some((s) => s.id === hash) ? hash : 'general';
  });

  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace('#', '') as SectionId;
      if (NAV_SECTIONS.some((s) => s.id === hash)) {
        setActiveSection(hash);
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const handleSelectSection = (id: SectionId) => {
    setActiveSection(id);
    window.location.hash = id;
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <span>Loading settings...</span>
      </div>
    );
  }

  return (
    <div className="options-layout cc-options">
      {/* Sidebar */}
      <aside className="options-sidebar">
        <div className="sidebar-header">
          <div className="brand-icon">
            <RovaiLogo size={30} animated />
          </div>
          <div>
            <div className="brand-title">ROVAI</div>
            <div style={{ fontSize: '11px', color: 'var(--fg-secondary)' }}>AI Web Assistant</div>
          </div>
        </div>

        <nav className="sidebar-nav">
          {NAV_SECTIONS.map((section) => (
            <button
              key={section.id}
              type="button"
              className={`nav-item ${activeSection === section.id ? 'active' : ''}`}
              onClick={() => handleSelectSection(section.id)}
            >
              {section.icon}
              <span>{section.label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <span>Open Source</span>
          <span>v0.0.1</span>
        </div>
      </aside>

      {/* Main Content */}
      <main className="options-main">
        {activeSection === 'general' && <General settings={settings} update={update} />}
        {activeSection === 'model' && <Model settings={settings} update={update} />}
        {activeSection === 'voice' && <Voice settings={settings} update={update} />}
        {activeSection === 'agent' && <Agent settings={settings} update={update} />}
        {activeSection === 'appearance' && <Appearance settings={settings} update={update} />}
        {activeSection === 'privacy' && <Privacy settings={settings} update={update} />}
        {activeSection === 'sync' && <Sync settings={settings} update={update} />}
        {activeSection === 'skills' && <SkillsPage />}
        {activeSection === 'mcp' && <Mcp />}
        {activeSection === 'tasks' && <Tasks />}
        {activeSection === 'memories' && <Memories />}
        {activeSection === 'shortcuts' && <Shortcuts />}
        {activeSection === 'diagnostics' && <Diagnostics settings={settings} />}
        {activeSection === 'about' && <About />}
      </main>

      {/* Toast */}
      {saveSuccess && (
        <div className="save-toast" role="status">
          <span style={{ color: 'var(--success, #10b981)' }}>✓</span>
          <span>Settings saved</span>
        </div>
      )}
    </div>
  );
}

export default App;
