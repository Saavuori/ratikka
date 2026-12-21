import { useRef } from 'react';
import type React from 'react';

/** How far a finger must travel up or down before it counts as a pull. */
const PULL_THRESHOLD = 40;

/** Which way a touch pulled the sheet, or null for a tap or a sideways swipe. */
export function pullDirection(dx: number, dy: number): 'up' | 'down' | null {
  if (Math.abs(dy) < PULL_THRESHOLD || Math.abs(dy) <= Math.abs(dx)) return null;
  return dy < 0 ? 'up' : 'down';
}

/**
 * Pull a phone's sheet up to open it, or down to put it away. Spread the
 * result onto the part that is meant to be held, never onto a scrolling list.
 */
export function useSheetSwipe({ onUp, onDown }: { onUp?: () => void; onDown?: () => void }): Pick<
  React.DOMAttributes<HTMLElement>, 'onTouchStart' | 'onTouchEnd'
> {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart: (e) => {
      start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    },
    onTouchEnd: (e) => {
      if (!start.current) return;
      const touch = e.changedTouches[0];
      const direction = pullDirection(touch.clientX - start.current.x, touch.clientY - start.current.y);
      start.current = null;
      if (direction === 'up') onUp?.();
      if (direction === 'down') onDown?.();
    },
  };
}
