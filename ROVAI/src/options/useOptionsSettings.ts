import { useState, useEffect, useCallback } from 'react';
import { getSettings, updateSettings, subscribeToSettings } from '../shared/storage/settings';
import { Settings, SettingsSchema } from '../shared/storage/schemas';

export function useOptionsSettings() {
  const [settings, setSettings] = useState<Settings>(() => SettingsSchema.parse({}));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    getSettings().then((s) => {
      setSettings(s);
      setLoading(false);
    });

    const unsubscribe = subscribeToSettings((next) => {
      setSettings(next);
    });

    return () => {
      unsubscribe();
    };
  }, []);

  const update = useCallback(async (partial: Partial<Settings>) => {
    setSaving(true);
    try {
      const next = await updateSettings(partial);
      setSettings(next);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2000);
    } catch (err) {
      console.error('Failed to update settings:', err);
    } finally {
      setSaving(false);
    }
  }, []);

  return {
    settings,
    loading,
    saving,
    saveSuccess,
    update,
  };
}
