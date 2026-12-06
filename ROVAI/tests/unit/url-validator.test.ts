import { describe, it, expect } from 'vitest';
import { isValidUrl, isBlockedDomain } from '../../src/background/tabs/url-validator';

describe('11.T1 — URL Validator', () => {
  it('validates http, https, and file protocol URLs as valid', () => {
    expect(isValidUrl('https://example.com')).toBe(true);
    expect(isValidUrl('http://localhost:3000')).toBe(true);
    expect(isValidUrl('file:///etc/passwd')).toBe(true);
    expect(isValidUrl('https://github.com/rovai/repo?query=1#hash')).toBe(true);
  });

  it('rejects dangerous protocols like javascript: and data:', () => {
    expect(isValidUrl('javascript:alert(1)')).toBe(false);
    expect(isValidUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isValidUrl('vbscript:msgbox(1)')).toBe(false);
  });

  it('rejects malformed or empty URLs', () => {
    expect(isValidUrl('not-a-url')).toBe(false);
    expect(isValidUrl('')).toBe(false);
    expect(isValidUrl(null as unknown as string)).toBe(false);
    expect(isValidUrl(undefined as unknown as string)).toBe(false);
  });

  it('correctly detects blocked domains including subdomains', () => {
    const blocked = ['evil.com', 'malware.net'];
    expect(isBlockedDomain('https://evil.com/page', blocked)).toBe(true);
    expect(isBlockedDomain('https://sub.evil.com/path?q=1', blocked)).toBe(true);
    expect(isBlockedDomain('https://deep.sub.malware.net', blocked)).toBe(true);
    expect(isBlockedDomain('https://good.com', blocked)).toBe(false);
    expect(isBlockedDomain('https://notevil.com', blocked)).toBe(false);
  });

  it('handles empty blocked domains list and invalid input', () => {
    expect(isBlockedDomain('https://example.com', [])).toBe(false);
    expect(isBlockedDomain('invalid-url', ['evil.com'])).toBe(true);
    expect(isBlockedDomain('', ['evil.com'])).toBe(true);
  });
});
