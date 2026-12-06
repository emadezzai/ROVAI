import type { TranslationMessages } from './types';
import { en } from './en';

// German — partial; missing keys fall back to English via t().
export const de: TranslationMessages = {
  ...en,
  tagline: 'KI-Browser-Assistent',
  welcomeTitle: 'Wie kann ich Ihnen helfen?',
  welcomeSubtitle: 'Fragen Sie zur aktiven Seite, recherchieren Sie oder automatisieren Sie den Browser.',
  inputPlaceholder: 'Antworten Sie ROVAI oder tippen Sie / für Skills...',
  send: 'Senden',
  stop: 'Stopp',
  newChat: 'Neuer Chat',
  sources: 'Quellen',
  running: 'Läuft...',
  complete: 'Fertig',
  failed: 'Fehlgeschlagen',
  copy: 'Kopieren',
  copied: 'Kopiert!',
};
