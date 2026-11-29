import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
export function useResource(path) {
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion(v => v + 1), []);
  const [state, setState] = useState({data: null, loading: true, error: null});
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    setState({data: null, loading: true, error: null});
    api(path, {signal: controller.signal}).then(data => {if (!controller.signal.aborted) setState({path, version, data, loading: false, error: null});}).catch(error => {if (!controller.signal.aborted) setState({path, version, data: null, loading: false, error});});
    return () => controller.abort();
  }, [path, version]);
  const current = state.path === path && state.version === version;
  if (!path) return {data: null, loading: false, error: null, reload};
  return {...(current ? state : {data: null, loading: true, error: null}), reload};
}
