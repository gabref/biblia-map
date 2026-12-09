import { useId, type CSSProperties, type ReactNode } from 'react';

/** Only the dated drawing moves during a drag. Preserve the unmoved portions beyond the main axis. */
export function WindowTrack({ width, start, end, keepRight = false, children }: {
   width: number; start: number; end: number; keepRight?: boolean; children: ReactNode;
}) {
   const id = useId();
   const style = windowClip(width, start, end);
   return <>
      <g data-window-clip="" style={style}>
         <g data-window-track="">
            {keepRight ? <g id={id} data-window-fixed-source="">{children}</g> : children}
         </g>
      </g>
      {keepRight && <g data-window-fixed-edge="" style={style} aria-hidden="true" pointerEvents="none" />}
   </>;
}

export function windowClip(width: number, start: number, end: number): CSSProperties {
   return { '--window-left': `${start / width * 100}%`, '--window-right': `${(width - end) / width * 100}%` } as CSSProperties;
}
