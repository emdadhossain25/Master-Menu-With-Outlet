import { useCallback, useState } from 'react';

// For buttons/forms that CHANGE data (create, update, delete).
// run(apiCall) tracks "saving" (to disable buttons), keeps the error to show,
// calls onSuccess (usually the list's reload) and returns true/false.
//
//   const { run, saving, error } = useAction(reload);
//   const ok = await run(() => outletsApi.create(body));
export function useAction(onSuccess) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const run = useCallback(
    async (action) => {
      setError(null);
      setSaving(true);
      try {
        await action();
        onSuccess?.();
        return true;
      } catch (err) {
        setError(err);
        return false;
      } finally {
        setSaving(false);
      }
    },
    [onSuccess],
  );

  return { run, saving, error };
}
