export interface HistorySearchParams {
  query: string;
  maxResults?: number;
  since?: string | number | Date;
}

export interface HistorySearchResult {
  id: string;
  url?: string;
  title?: string;
  lastVisitTime?: number;
  visitCount?: number;
  typedCount?: number;
}

export interface VisitDetail {
  url?: string;
  visitId: string;
  visitTime?: number;
  referringVisitId: string;
  transition: chrome.history.TransitionType | string;
}

export async function searchHistory({
  query,
  maxResults = 10,
  since,
}: HistorySearchParams): Promise<HistorySearchResult[]> {
  if (typeof chrome === 'undefined' || !chrome.history?.search) {
    return [];
  }
  const startTime = since ? new Date(since).getTime() : 0;
  const results = await chrome.history.search({
    text: query,
    maxResults,
    startTime,
  });

  return results.map((r) => ({
    id: r.id,
    url: r.url,
    title: r.title,
    lastVisitTime: r.lastVisitTime,
    visitCount: r.visitCount,
    typedCount: r.typedCount,
  }));
}

export async function getMostVisited(urls: string[]): Promise<VisitDetail[]> {
  if (typeof chrome === 'undefined' || !chrome.history?.getVisits) {
    return [];
  }
  const details = await Promise.all(
    urls.map(async (url) => {
      const visits = await chrome.history.getVisits({ url });
      return visits.map((v) => ({
        url,
        visitId: v.visitId,
        visitTime: v.visitTime,
        referringVisitId: v.referringVisitId,
        transition: v.transition,
      }));
    }),
  );
  return details.flat();
}
