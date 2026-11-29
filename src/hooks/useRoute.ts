import { useEffect, useState } from 'react';
export function useRoute(): string[] {
  const get = () => (location.hash.replace(/^#\/?/, '') || 'discover').split('/').map(decodeURIComponent);
  const [r, setR] = useState(get);
  useEffect(() => { const f = () => setR(get()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return r;
}
export const go = (path: string) => { location.hash = `#/${path}`; };
