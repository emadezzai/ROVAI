export interface BookmarkItem {
  id: string;
  title: string;
  url?: string;
  parentId?: string;
  dateAdded?: number;
}

export interface CreateBookmarkParams {
  url: string;
  title: string;
  parentId?: string;
}

export async function searchBookmarks(query: string): Promise<BookmarkItem[]> {
  if (typeof chrome === 'undefined' || !chrome.bookmarks?.getTree) {
    return [];
  }
  const tree = await chrome.bookmarks.getTree();
  const results: BookmarkItem[] = [];
  const q = query.toLowerCase();

  function walk(node: chrome.bookmarks.BookmarkTreeNode) {
    if (node.url) {
      const matchTitle = node.title && node.title.toLowerCase().includes(q);
      const matchUrl = node.url && node.url.toLowerCase().includes(q);
      if (matchTitle || matchUrl) {
        results.push({
          id: node.id,
          title: node.title,
          url: node.url,
          parentId: node.parentId,
          dateAdded: node.dateAdded,
        });
      }
    }
    if (node.children) {
      node.children.forEach(walk);
    }
  }

  tree.forEach(walk);
  return results;
}

export async function listAllBookmarks(maxResults = 200): Promise<BookmarkItem[]> {
  if (typeof chrome === 'undefined' || !chrome.bookmarks?.getTree) {
    return [];
  }
  const tree = await chrome.bookmarks.getTree();
  const results: BookmarkItem[] = [];

  function walk(node: chrome.bookmarks.BookmarkTreeNode) {
    if (node.url) {
      results.push({
        id: node.id,
        title: node.title,
        url: node.url,
        parentId: node.parentId,
        dateAdded: node.dateAdded,
      });
    }
    node.children?.forEach(walk);
  }

  tree.forEach(walk);
  return results.slice(0, maxResults);
}

export async function getRecentBookmarks(maxResults = 10): Promise<BookmarkItem[]> {
  if (typeof chrome === 'undefined' || !chrome.bookmarks?.getRecent) {
    return [];
  }
  const recent = await chrome.bookmarks.getRecent(maxResults);
  return recent.map((b) => ({
    id: b.id,
    title: b.title,
    url: b.url,
    parentId: b.parentId,
    dateAdded: b.dateAdded,
  }));
}

export async function createBookmark({
  url,
  title,
  parentId,
}: CreateBookmarkParams): Promise<chrome.bookmarks.BookmarkTreeNode | undefined> {
  if (typeof chrome === 'undefined' || !chrome.bookmarks?.create) {
    return undefined;
  }
  const createDetails: chrome.bookmarks.CreateDetails = { url, title };
  if (parentId !== undefined) {
    createDetails.parentId = parentId;
  }
  return await chrome.bookmarks.create(createDetails);
}
