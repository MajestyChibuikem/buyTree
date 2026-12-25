import { useEffect, useState } from 'react';

/**
 * Loads data for an admin page and reloads it when `query` changes. An answer that
 * arrives after a newer request was made is ignored, so fast typing can't show old results.
 */
export default function useAdminData(load, query = {}) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const [attempt, setAttempt] = useState(0);
  const key = JSON.stringify(query);

  useEffect(() => {
    let stale = false;
    setState((prev) => ({ ...prev, error: null, loading: true }));
    load(JSON.parse(key))
      .then((data) => !stale && setState({ data, error: null, loading: false }))
      .catch((error) => {
        console.error('Admin request failed:', error);
        const message = error.response?.data?.message || 'Please check your connection and try again.';
        if (!stale) setState({ data: null, error: message, loading: false });
      });
    return () => {
      stale = true;
    };
  }, [load, key, attempt]);

  return { ...state, reload: () => setAttempt((n) => n + 1) };
}
