import { useEffect, useRef } from 'react';
import { DATA_CHANGED_EVENT } from '../demo/storage';

// Calls `refresh` whenever shop data changes elsewhere in the app (today: a new
// order or delivery in demo mode), so an open page stays current without a reload.
export default function useDataRefresh(refresh) {
  const latest = useRef(refresh);
  useEffect(() => {
    latest.current = refresh;
  });
  useEffect(() => {
    const onChange = () => latest.current();
    window.addEventListener(DATA_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, onChange);
  }, []);
}
