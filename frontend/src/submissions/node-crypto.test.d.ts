// The frontend has no Node typings. Declare just the built-in APIs used by the PoW test.
declare module 'node:crypto' {
   export function createHash(algorithm: 'sha256'): {
      update(data: string): { digest(encoding: 'hex'): string };
   };
   export const webcrypto: Pick<Crypto, 'subtle'>;
}
