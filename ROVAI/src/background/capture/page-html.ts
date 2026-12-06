export async function getPageHtml(tabId: number): Promise<string> {
  if (typeof chrome === 'undefined') {
    return typeof document !== 'undefined' ? document.documentElement.outerHTML : '<html></html>';
  }

  // Use chrome.scripting first so reading HTML never triggers Chrome's debugger infobar.
  if (chrome.scripting?.executeScript) {
    try {
      const [res] = await chrome.scripting.executeScript({
        target: { tabId },
        func: () => document.documentElement.outerHTML,
      });
      if (typeof res?.result === 'string' && res.result.length > 0) {
        return res.result;
      }
    } catch {
      // ignore
    }
  }

  return '';
}

export async function getPageText(tabId: number): Promise<string> {
  if (typeof chrome === 'undefined') {
    return typeof document !== 'undefined' ? document.body?.innerText || '' : '';
  }

  if (chrome.scripting?.executeScript) {
    try {
      const [res] = await chrome.scripting.executeScript({
        target: { tabId },
        func: () => document.body?.innerText || document.documentElement.innerText || '',
      });
      return (res?.result as string) || '';
    } catch {
      return '';
    }
  }

  return '';
}
