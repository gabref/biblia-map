/** FNV-1a over UTF-8 bytes, with unsigned 32-bit wraparound. */
export function fnv1a32(text: string): number {
   let hash = 0x811c9dc5;
   for (const byte of new TextEncoder().encode(text)) hash = Math.imul(hash ^ byte, 0x01000193);
   return hash >>> 0;
}

export function passageBucket(id: string, buckets: number): string {
   return (fnv1a32(id) % buckets).toString(16).padStart(2, '0');
}
