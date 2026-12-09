type Dot = {
   x: number; y: number; r: number; round: boolean; fill: string; stroke: string;
   lineWidth: number; alpha: number; stem?: { y1: number; y2: number; alpha: number; color: string };
};

const number = (el: Element, name: string) => Number(el.getAttribute(name));
const paint = (value: string | null) => value && value !== 'none' ? value : '';

/** Snapshot the chapter glyphs once. No DOM reads or React work in subsequent preview frames. */
function readDots(root: SVGGElement, end: number): Dot[] {
   const colors = new Map<string, string>();
   function color(el: SVGElement, kind: 'fill' | 'stroke') {
      const key = paint(el.getAttribute(kind));
      if (!key) return '';
      const cached = colors.get(key);
      if (cached) return cached;
      const resolved = getComputedStyle(el)[kind];
      colors.set(key, resolved);
      return resolved;
   }
   return Array.from(root.querySelectorAll<SVGElement>('[data-main-pinch-dot]')).flatMap(el => {
      const round = el.localName === 'circle';
      const r = round ? number(el, 'r') : number(el, 'width') / 2;
      const x = round ? number(el, 'cx') : number(el, 'x') + r;
      if (x > end) return []; // The unmoved SVG copy already draws marks in the fixed zones.
      const y = round ? number(el, 'cy') : number(el, 'y') + r;
      const parent = el.parentElement?.firstElementChild as SVGElement | null;
      const base = parent?.localName === 'g' ? parent : null;
      const tip = base?.lastElementChild;
      // The base and point share x, and the main writing axis is stored on the stem group.
      const stem = base && tip ? { y1: number(base, 'data-main-pinch-stem'), y2: number(tip, 'cy'),
         alpha: number(base, 'opacity'), color: color(base, 'stroke') } : undefined;
      return [{ x, y, r, round, fill: color(el, 'fill'), stroke: color(el, 'stroke'),
         lineWidth: number(el, 'stroke-width'), alpha: el.style.opacity ? Number(el.style.opacity) : number(el, 'opacity'), stem }];
   });
}

export function mainPinchDrawing(host: HTMLElement, canvas: HTMLCanvasElement | null, marks: SVGGElement | null,
   width: number, height: number, start: number, end: number) {
   const ctx = marks ? canvas?.getContext('2d') : null;
   const glyphs = Array.from(host.querySelectorAll<SVGGraphicsElement>(
      '[data-window-track] :is(circle, [data-main-pinch-dot], [data-main-pinch-glyph])',
   )).filter(glyph => {
      if (ctx && marks?.contains(glyph)) return false;
      if (glyph.localName === 'circle') return number(glyph, 'cx') <= end;
      if (glyph.localName === 'rect') return number(glyph, 'x') + number(glyph, 'width') / 2 <= end;
      const { x, width } = glyph.getBBox();
      return x + width / 2 <= end;
   });
   let dots: Dot[] = [];
   if (canvas && marks && ctx) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.ceil(width * dpr);
      canvas.height = Math.ceil(height * dpr);
      ctx.scale(dpr, dpr);
      ctx.beginPath();
      ctx.rect(start, 0, end - start, height);
      ctx.clip();
      dots = readDots(marks, end);
      host.setAttribute('data-main-canvas-pinch', '');
   }
   return {
      draw(ratio: number, shift: number) {
         const inverse = `${1 / ratio} 1`;
         for (const glyph of glyphs) glyph.style.scale = inverse;
         if (!ctx) return;
         ctx.clearRect(start, 0, end - start, height);
         for (const { x, y, r, round, fill, stroke, lineWidth, alpha, stem } of dots) {
            const px = x * ratio + shift;
            if (px + r + 4 < start || px - r - 4 > end) continue;
            if (stem) {
               ctx.globalAlpha = stem.alpha;
               ctx.strokeStyle = stem.color;
               ctx.lineWidth = 1;
               ctx.setLineDash([1, 3]);
               ctx.beginPath(); ctx.moveTo(px, stem.y1); ctx.lineTo(px, stem.y2); ctx.stroke();
               ctx.setLineDash([]);
               ctx.beginPath(); ctx.arc(px, stem.y2, 3, 0, Math.PI * 2); ctx.stroke();
            }
            ctx.globalAlpha = alpha;
            if (round) {
               ctx.fillStyle = fill;
               ctx.beginPath(); ctx.arc(px, y, r, 0, Math.PI * 2); ctx.fill();
            } else {
               if (fill) { ctx.fillStyle = fill; ctx.fillRect(px - r, y - r, 2 * r, 2 * r); }
               ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth;
               ctx.strokeRect(px - r, y - r, 2 * r, 2 * r);
            }
         }
      },
      clear() {
         host.removeAttribute('data-main-canvas-pinch');
         if (canvas && ctx) canvas.width = canvas.height = 0;
         for (const glyph of glyphs) glyph.style.removeProperty('scale');
      },
   };
}
