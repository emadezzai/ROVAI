import type { TranslationMessages } from './types';
import { en } from './en';

// Spanish — partial; missing keys fall back to English via t().
export const es: TranslationMessages = {
  ...en,
  tagline: 'Asistente de navegación con IA',
  welcomeTitle: '¿Cómo puedo ayudarte hoy?',
  welcomeSubtitle: 'Pregunta sobre la página activa, investiga temas o automatiza el navegador.',
  inputPlaceholder: 'Responde a ROVAI o escribe / para skills...',
  send: 'Enviar',
  stop: 'Detener',
  newChat: 'Nueva conversación',
  sources: 'Fuentes',
  running: 'Ejecutando...',
  complete: 'Completado',
  failed: 'Falló',
  copy: 'Copiar',
  copied: '¡Copiado!',
};
