import aesjs from 'aes-js';

// No React Native imports on purpose: backends are injected so node can test this.
export interface SecureBackend {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}
export interface PlainBackend {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

// aes-js utf8 helpers drop astral chars (emoji), hence TextEncoder/Decoder (Expo polyfills TextDecoder).
// shortcut: a kill between the two writes loses the session (user logs in again); upgrade if it shows up in practice
// SecureStore caps values (~2KB), so the AES key goes there and the ciphertext in AsyncStorage.
export class LargeSecureStore {
  private secure: SecureBackend;
  private plain: PlainBackend;

  constructor(secure: SecureBackend, plain: PlainBackend) {
    this.secure = secure;
    this.plain = plain;
  }

  async getItem(key: string): Promise<string | null> {
    try {
      const [keyHex, cipherHex] = await Promise.all([this.secure.getItemAsync(key), this.plain.getItem(key)]);
      if (!keyHex || !cipherHex) return null;
      const ctr = new aesjs.ModeOfOperation.ctr(aesjs.utils.hex.toBytes(keyHex), new aesjs.Counter(1));
      return new TextDecoder('utf-8', { fatal: true }).decode(ctr.decrypt(aesjs.utils.hex.toBytes(cipherHex)));
    } catch {
      return null;
    }
  }

  async setItem(key: string, value: string): Promise<void> {
    // Fresh key per write: CTR with a fixed counter must never reuse a key.
    const aesKey = globalThis.crypto.getRandomValues(new Uint8Array(32));
    const ctr = new aesjs.ModeOfOperation.ctr(aesKey, new aesjs.Counter(1));
    const cipher = ctr.encrypt(new TextEncoder().encode(value));
    await this.plain.setItem(key, aesjs.utils.hex.fromBytes(cipher));
    await this.secure.setItemAsync(key, aesjs.utils.hex.fromBytes(aesKey));
  }

  async removeItem(key: string): Promise<void> {
    await Promise.all([this.secure.deleteItemAsync(key), this.plain.removeItem(key)]);
  }
}
