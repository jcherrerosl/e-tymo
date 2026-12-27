import { useCallback, useEffect, useState } from 'react';

/** `load` debe ser estable (useCallback); al cambiar, se vuelve a cargar. */
export function useAsync<T>(load: () => Promise<T>) {
  const [state, setState] = useState<{ load?: () => Promise<T>; data?: T; error?: string }>({});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    load().then(
      (data) => live && setState({ load, data }),
      (e: Error) => live && setState({ load, error: e.message }),
    );
    return () => {
      live = false;
    };
  }, [load, attempt]);
  const retry = useCallback(() => {
    setState({});
    setAttempt((n) => n + 1);
  }, []);
  const current = state.load === load ? state : {};
  return { data: current.data, error: current.error, loading: state.load !== load, retry };
}
