import { useCallback, useEffect, useId, useRef, useState } from '../../runtime.js';

export function useBillDialog() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const panelRef = useRef(null);
  const id = useId().replace(/[^\w-]/g, '');
  const anchorName = `--dsh-bill-${id}`;
  const panelId = `dsh-bill-dialog-${id}`;
  useEffect(() => {
    if (!open) return undefined;
    const dismissOutside = (event) => {
      const target = event.target;
      if (rootRef.current && rootRef.current.contains(target)) return;
      if (panelRef.current && panelRef.current.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      const trigger = rootRef.current?.querySelector('button');
      if (trigger && typeof trigger.focus === 'function') trigger.focus();
    };
    document.addEventListener('pointerdown', dismissOutside, true);
    document.addEventListener('click', dismissOutside, true);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside, true);
      document.removeEventListener('click', dismissOutside, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    panelRef.current?.focus();
  }, [open]);
  const toggle = useCallback(() => setOpen(value => !value), []);
  return { open, toggle, rootRef, panelRef, anchorName, panelId };
}
