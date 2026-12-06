export type TabGroupColor = `${chrome.tabGroups.Color}`;

export interface CreateGroupOptions {
  title?: string;
  color?: TabGroupColor;
}

export interface GroupDetails {
  id: number;
  title?: string;
  color?: TabGroupColor;
  windowId: number;
  tabs: chrome.tabs.Tab[];
}

export class TabGroupManager {
  async createGroup(tabIds: number[], { title, color = 'grey' }: CreateGroupOptions = {}): Promise<number> {
    if (typeof chrome === 'undefined' || !chrome.tabs?.group) {
      return 1;
    }
    const groupId = (await chrome.tabs.group({
      tabIds: tabIds as [number, ...number[]],
    })) as number;

    if (chrome.tabGroups?.update && (title || color)) {
      const updateObj: chrome.tabGroups.UpdateProperties = {};
      if (title) updateObj.title = title;
      if (color) updateObj.color = color;
      await chrome.tabGroups.update(groupId, updateObj);
    }
    return groupId;
  }

  async addToGroup(tabIds: number[], groupId: number): Promise<void> {
    if (typeof chrome === 'undefined' || !chrome.tabs?.group) {
      return;
    }
    await chrome.tabs.group({
      tabIds: tabIds as [number, ...number[]],
      groupId,
    });
  }

  async removeFromGroup(tabIds: number[]): Promise<void> {
    if (typeof chrome === 'undefined' || !chrome.tabs?.ungroup) {
      return;
    }
    await chrome.tabs.ungroup(tabIds as [number, ...number[]]);
  }

  async listGroups(): Promise<GroupDetails[]> {
    if (typeof chrome === 'undefined' || !chrome.tabGroups?.query) {
      return [];
    }
    const groups = await chrome.tabGroups.query({});
    const allTabs = chrome.tabs?.query ? await chrome.tabs.query({}) : [];

    return groups.map((g) => ({
      id: g.id,
      title: g.title,
      color: g.color,
      windowId: g.windowId,
      tabs: allTabs.filter((t) => t.groupId === g.id),
    }));
  }
}

export const tabGroupManager = new TabGroupManager();
