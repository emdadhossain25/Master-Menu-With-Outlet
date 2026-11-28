import { useCallback, useEffect, useState } from 'react';

// Loads data when the screen opens and again whenever `deps` change.
// Returns { data, loading, error, reload } - like a ViewModel exposing
// a UI state (Loading / Success / Error) that the screen just renders.
//
//   const { data, loading, error, reload } = useAsync(() => outletsApi.list(), []);
//
// deps must be simple values (ids, strings, numbers).
export function useAsync(fn, deps) {
  const [version, setVersion] = useState(0); // reload() bumps it

  // One string that changes whenever we need a new request.
  const requestKey = JSON.stringify([...deps, version]);

  // Result of the LAST FINISHED request, tagged with the key it was for.
  const [result, setResult] = useState({ key: null, data: null, error: null });

  useEffect(() => {
    // If the key changes before this request finishes (e.g. user switches outlet),
    // its late response must not overwrite the newer screen. Cleanup sets this flag.
    let cancelled = false;

    fn().then(
      (data) => !cancelled && setResult({ key: requestKey, data, error: null }),
      // on error keep the previous data, so the screen doesn't go blank
      (error) => !cancelled && setResult((r) => ({ key: requestKey, data: r.data, error })),
    );

    return () => {
      cancelled = true;
    };
    // fn is a new function every render; requestKey says when it really changed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  return {
    data: result.data, // previous data stays visible while reloading (no flicker)
    loading: result.key !== requestKey, // derived, not stored: no extra state to keep in sync
    error: result.key === requestKey ? result.error : null,
    reload,
  };
}
