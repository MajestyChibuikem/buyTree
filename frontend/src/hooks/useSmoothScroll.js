import { useEffect } from 'react';
import Lenis from 'lenis';

// Lenis smooth scrolling for the page that calls this. Stops its animation loop
// when the page unmounts (the loop used to keep running, one more per visit).
export default function useSmoothScroll(duration = 1.2) {
  useEffect(() => {
    const lenis = new Lenis({
      duration,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });
    let frame = requestAnimationFrame(function raf(time) {
      lenis.raf(time);
      frame = requestAnimationFrame(raf);
    });
    return () => {
      cancelAnimationFrame(frame);
      lenis.destroy();
    };
  }, [duration]);
}
