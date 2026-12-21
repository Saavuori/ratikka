import React, { useLayoutEffect, useRef } from 'react';

/**
 * The strip at the bottom of a phone's screen while no sheet is open.
 *
 * What it holds varies in height, and the map's own controls and the ride dock
 * float just above it, so it publishes its height as `--mobile-bar-h` rather
 * than having every one of them guess. Nothing at the bottom means zero.
 */
export const MobileBar: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => {
  const ref = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const bar = ref.current;
    if (!bar) return;
    const root = document.documentElement;
    const publish = () => root.style.setProperty('--mobile-bar-h', `${bar.offsetHeight}px`);
    publish();
    const observer = new ResizeObserver(publish);
    observer.observe(bar);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--mobile-bar-h');
    };
  }, []);

  return (
    <section ref={ref} className="mobile-bar" aria-label={label}>
      {children}
    </section>
  );
};
