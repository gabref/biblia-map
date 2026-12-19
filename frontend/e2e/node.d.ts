// Only the Node APIs used by the browser tests and Playwright config. Replace with @types/node when available.
declare module 'node:fs/promises' {
   export function readFile(path: string | URL, encoding: 'utf8'): Promise<string>;
}

declare module 'node:crypto' {
   interface Hash {
      update(data: string): this;
      digest(encoding: 'hex'): string;
   }

   export function createHash(algorithm: 'sha256'): Hash;
}

declare module 'node:child_process' {
   export function execFileSync(file: string, args: readonly string[], options: { encoding: 'utf8' }): string;
}

declare const process: {
   execPath: string;
   env: Record<string, string | undefined>;
};
