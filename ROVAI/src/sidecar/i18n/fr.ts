import type { TranslationMessages } from './types';
import { en } from './en';

// French — partial; missing keys fall back to English via t().
export const fr: TranslationMessages = {
  ...en,
  tagline: "Assistant de navigation IA",
  welcomeTitle: "Comment puis-je vous aider ?",
  welcomeSubtitle: "Posez une question sur la page active, lancez une recherche ou automatisez le navigateur.",
  inputPlaceholder: 'Répondez à ROVAI ou tapez / pour les compétences...',
  send: 'Envoyer',
  stop: 'Arrêter',
  newChat: 'Nouvelle discussion',
  sources: 'Sources',
  running: 'En cours...',
  complete: 'Terminé',
  failed: 'Échec',
  copy: 'Copier',
  copied: 'Copié !',
};
