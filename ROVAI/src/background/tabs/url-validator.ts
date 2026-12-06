const ALLOWED_PROTOCOLS = ['http:', 'https:', 'file:'];

export function isValidUrl(urlString: string): boolean {
  if (!urlString || typeof urlString !== 'string') {
    return false;
  }
  try {
    const url = new URL(urlString);
    return ALLOWED_PROTOCOLS.includes(url.protocol);
  } catch {
    return false;
  }
}

export function isBlockedDomain(urlString: string, blockedDomains: string[] = []): boolean {
  if (!urlString || typeof urlString !== 'string') {
    return true;
  }
  try {
    const url = new URL(urlString);
    const hostname = url.hostname.toLowerCase();
    return blockedDomains.some((domain) => {
      const cleanDomain = domain.toLowerCase().trim();
      return hostname === cleanDomain || hostname.endsWith(`.${cleanDomain}`);
    });
  } catch {
    return true;
  }
}
