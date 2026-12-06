import { tabManager } from '../tabs/manager';

export class TaskTabTracker {
  private taskTabs = new Map<string, Set<number>>();

  trackTab(taskId: string, tabId: number): void {
    if (!this.taskTabs.has(taskId)) {
      this.taskTabs.set(taskId, new Set());
    }
    this.taskTabs.get(taskId)!.add(tabId);
  }

  untrackTab(taskId: string, tabId: number): void {
    const tabs = this.taskTabs.get(taskId);
    if (tabs) {
      tabs.delete(tabId);
      if (tabs.size === 0) {
        this.taskTabs.delete(taskId);
      }
    }
  }

  getTabs(taskId: string): number[] {
    const tabs = this.taskTabs.get(taskId);
    return tabs ? Array.from(tabs) : [];
  }

  async closeAll(taskId: string): Promise<number[]> {
    const tabs = this.getTabs(taskId);
    if (tabs.length > 0) {
      await tabManager.closeTabs(tabs);
      this.taskTabs.delete(taskId);
    }
    return tabs;
  }

  cleanup(taskId: string): void {
    this.taskTabs.delete(taskId);
  }

  async onTaskAbort(taskId: string, closeTabs = true): Promise<void> {
    if (closeTabs) {
      await this.closeAll(taskId);
    } else {
      this.cleanup(taskId);
    }
  }

  async onTaskComplete(taskId: string, closeTabs = false): Promise<void> {
    if (closeTabs) {
      await this.closeAll(taskId);
    } else {
      this.cleanup(taskId);
    }
  }
}

export const taskTabTracker = new TaskTabTracker();
