import { listConversations, saveConversation } from './conversations';
import { searchMemories, addMemory } from './memories';
import { getSettings, updateSettings } from './settings';
import { Conversation, Memory, Settings } from './schemas';

export interface ExportDataPayload {
  version: number;
  exportedAt: number;
  settings: Settings;
  conversations: Conversation[];
  memories: Memory[];
}

export async function exportAllData(): Promise<string> {
  const settings = await getSettings();
  const conversations = await listConversations({ limit: 1000 });
  const memories = await searchMemories('', 1000);

  const payload: ExportDataPayload = {
    version: 1,
    exportedAt: Date.now(),
    settings,
    conversations,
    memories,
  };

  return JSON.stringify(payload, null, 2);
}

export async function importData(jsonString: string): Promise<{
  conversations: number;
  memories: number;
  settingsUpdated: boolean;
}> {
  const parsed = JSON.parse(jsonString) as Partial<ExportDataPayload>;

  let importedConversations = 0;
  let importedMemories = 0;
  let settingsUpdated = false;

  if (parsed.settings) {
    await updateSettings(parsed.settings);
    settingsUpdated = true;
  }

  if (Array.isArray(parsed.conversations)) {
    for (const conv of parsed.conversations) {
      await saveConversation(conv);
      importedConversations++;
    }
  }

  if (Array.isArray(parsed.memories)) {
    for (const mem of parsed.memories) {
      await addMemory(mem.content, mem.tags, mem.source);
      importedMemories++;
    }
  }

  return {
    conversations: importedConversations,
    memories: importedMemories,
    settingsUpdated,
  };
}
