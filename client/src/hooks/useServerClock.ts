import { useCallback, useEffect, useRef, useState } from 'react';

export function useServerClock(serverNow: number | undefined): () => number {
  const offsetRef = useRef(0);
  const [, rerender] = useState(0);

  useEffect(() => {
    if (serverNow !== undefined) offsetRef.current = serverNow - Date.now();
    rerender((value) => value + 1);
  }, [serverNow]);

  return useCallback(() => Date.now() + offsetRef.current, []);
}
