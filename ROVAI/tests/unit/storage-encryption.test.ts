import { describe, it, expect } from 'vitest';
import {
  deriveKey,
  encrypt,
  decrypt,
} from '../../src/shared/storage/encryption';

describe('14.T4 — Unit test: Storage Encryption (AES-GCM 256)', () => {
  it('encrypts and decrypts secret string roundtrip', async () => {
    const key = await deriveKey('strong-user-passphrase-1234');
    const secret = 'sk-minimax-super-secret-api-key-999';

    const encrypted = await encrypt(secret, key);
    expect(encrypted).not.toBe(secret);
    expect(typeof encrypted).toBe('string');

    const decrypted = await decrypt(encrypted, key);
    expect(decrypted).toBe(secret);
  });

  it('fails decryption with wrong key', async () => {
    const key1 = await deriveKey('password-A');
    const key2 = await deriveKey('password-B');

    const encrypted = await encrypt('sensitive-auth-token', key1);
    await expect(decrypt(encrypted, key2)).rejects.toThrow();
  });

  it('fails decryption on corrupted ciphertext', async () => {
    const key = await deriveKey('password');
    const encrypted = await encrypt('some data', key);

    // Corrupt base64 string
    const corrupted = encrypted.slice(0, 10) + 'A' + encrypted.slice(11);
    await expect(decrypt(corrupted, key)).rejects.toThrow();
  });
});
