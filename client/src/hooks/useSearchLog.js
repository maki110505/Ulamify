import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';

export function useSearchLog(pantry, enabled) {
  const key = JSON.stringify([...pantry].sort());
  const event = useRef(null);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (key === '[]') {event.current = null; setError(null); return;}
    if (event.current?.key !== key) event.current = {key, id: crypto.randomUUID(), complete: false};
    if (!enabled) return;
    const current = event.current;
    if (current.complete) return;
    const controller = new AbortController();
    // Count the settled pantry once. Filter and sort changes reuse this event.
    const timer = setTimeout(() => {
      setError(null);
      api('/searches', {method: 'POST', signal: controller.signal,
        body: JSON.stringify({id: current.id, ingredients: JSON.parse(key)}),
      }).then(() => {current.complete = true;}).catch(error => {
        if (!controller.signal.aborted) setError(error);
      });
    }, 600);
    return () => {clearTimeout(timer); controller.abort();};
  }, [key, enabled, attempt]);
  return {error, retry: () => setAttempt(v => v + 1)};
}
