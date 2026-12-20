import { useEffect, useRef } from 'react';

// Calls onEscape when Escape is pressed while `active` is true. Used by popups
// and menus so the keyboard can close them like the backdrop and × button do.
export default function useEscapeKey(active, onEscape) {
  const handler = useRef(onEscape);
  useEffect(() => {
    handler.current = onEscape;
  });

  useEffect(() => {
    if (!active) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !event.defaultPrevented) handler.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active]);
}
