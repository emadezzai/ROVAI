import React from 'react';

export interface LanguageOption {
  code: string;
  name: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'en-US', name: 'English (US)' },
  { code: 'en-GB', name: 'English (UK)' },
  { code: 'ar-SA', name: 'Arabic (العربية)' },
  { code: 'es-ES', name: 'Spanish (Español)' },
  { code: 'fr-FR', name: 'French (Français)' },
  { code: 'de-DE', name: 'German (Deutsch)' },
  { code: 'zh-CN', name: 'Chinese (Simplified 中文)' },
  { code: 'ja-JP', name: 'Japanese (日本語)' },
  { code: 'ko-KR', name: 'Korean (한국어)' },
  { code: 'pt-BR', name: 'Portuguese (Português)' },
  { code: 'ru-RU', name: 'Russian (Русский)' },
  { code: 'it-IT', name: 'Italian (Italiano)' },
  { code: 'hi-IN', name: 'Hindi (हिन्दी)' },
  { code: 'tr-TR', name: 'Turkish (Türkçe)' },
  { code: 'nl-NL', name: 'Dutch (Nederlands)' },
  { code: 'pl-PL', name: 'Polish (Polski)' },
  { code: 'id-ID', name: 'Indonesian (Bahasa Indonesia)' },
];

export interface LanguageSelectorProps {
  selectedLanguage: string;
  onSelectLanguage: (lang: string) => void;
  disabled?: boolean;
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  selectedLanguage,
  onSelectLanguage,
  disabled = false,
}) => {
  return (
    <select
      className="voice-language-select"
      value={selectedLanguage}
      disabled={disabled}
      onChange={(e) => onSelectLanguage(e.target.value)}
      aria-label="Select Voice Recognition Language"
      style={{
        padding: '6px 10px',
        borderRadius: '6px',
        border: '1px solid var(--border, #334155)',
        background: 'var(--bg-secondary, #1e293b)',
        color: 'var(--fg-primary, #f8fafc)',
        fontSize: '12.5px',
        outline: 'none',
        cursor: 'pointer',
      }}
    >
      {SUPPORTED_LANGUAGES.map((lang) => (
        <option key={lang.code} value={lang.code}>
          {lang.name}
        </option>
      ))}
    </select>
  );
};
