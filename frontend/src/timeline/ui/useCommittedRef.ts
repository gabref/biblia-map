import { useLayoutEffect, useRef } from 'react';

/** Stable access to current event handlers from an SVG layer whose geometry did not change. */
export function useCommittedRef<T>(value: T) {
   const ref = useRef(value);
   useLayoutEffect(() => { ref.current = value; }, [value]);
   return ref;
}
