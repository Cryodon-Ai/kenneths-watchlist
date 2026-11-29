import { useEffect, useState } from 'react';
/** Detect the on-screen keyboard via visualViewport (iOS) or input focus fallback. */
export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const vv = window.visualViewport;
    const touch = matchMedia('(pointer: coarse)').matches;
    const check = () => {
      const a = document.activeElement as HTMLElement | null;
      const typing = !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable) && !['checkbox', 'range', 'radio', 'file'].includes((a as HTMLInputElement).type);
      const shrunk = vv ? window.innerHeight - vv.height > 120 : false;
      setOpen(touch && typing && (shrunk || !vv || true));
    };
    vv?.addEventListener('resize', check); addEventListener('focusin', check); addEventListener('focusout', () => setTimeout(check, 50));
    return () => { vv?.removeEventListener('resize', check); removeEventListener('focusin', check); };
  }, []);
  return open;
}
