import { useLayoutEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

// A single-page app keeps the scroll position when the route changes, so a new
// page would open wherever the last one was scrolled to. Start new pages at the
// top; Back and Forward keep the browser's own scroll restoration. Runs before
// paint (and before pages set up smooth scrolling) so there's no visible jump.
export default function ScrollToTop() {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();

  useLayoutEffect(() => {
    if (navigationType !== 'POP') window.scrollTo(0, 0);
  }, [pathname, navigationType]);

  return null;
}
