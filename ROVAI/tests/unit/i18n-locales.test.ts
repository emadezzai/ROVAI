import { describe, it, expect } from 'vitest';
import { t, isRTL, translations } from '../../src/sidecar/i18n';

describe('i18n', () => {
  it('has en/ar/fr/de/es dictionaries', () => {
    for (const l of ['en', 'ar', 'fr', 'de', 'es']) {
      expect(translations[l], l).toBeDefined();
    }
  });

  it('fr/de/es translate the basics and fall back to en for missing keys', () => {
    expect(t('send', 'fr')).toBe('Envoyer');
    expect(t('send', 'de')).toBe('Senden');
    expect(t('send', 'es')).toBe('Enviar');
    expect(t('themeToggle', 'fr')).toBe('Toggle theme'); // falls back to en
  });

  it('unknown locale falls back to English', () => {
    expect(t('send', 'xx')).toBe('Send');
  });

  it('only ar is RTL', () => {
    expect(isRTL('ar')).toBe(true);
    expect(isRTL('fr')).toBe(false);
  });
});
