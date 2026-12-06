export interface NavigationEventDetails {
  tabId: number;
  url: string;
  timeStamp: number;
  transitionType: chrome.webNavigation.TransitionType | string;
}

export function trackNavigation(onNavigate: (details: NavigationEventDetails) => void): () => void {
  if (typeof chrome === 'undefined' || !chrome.webNavigation?.onCommitted) {
    return () => {};
  }

  const listener = (details: chrome.webNavigation.WebNavigationTransitionCallbackDetails) => {
    if (details.frameType === 'outermost_frame') {
      onNavigate({
        tabId: details.tabId,
        url: details.url,
        timeStamp: details.timeStamp,
        transitionType: details.transitionType,
      });
    }
  };

  chrome.webNavigation.onCommitted.addListener(listener);
  return () => {
    if (chrome.webNavigation?.onCommitted) {
      chrome.webNavigation.onCommitted.removeListener(listener);
    }
  };
}
