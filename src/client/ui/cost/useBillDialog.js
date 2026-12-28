import { useCallback, useEffect, useId, useRef, useState } from '../../runtime.js';

// Cleanup handle used while the dialog is closed, so the effect always returns
// a function and the listener teardown stays symmetric with the open branch.
const noop = () => null;

export function useBillDialog() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const panelRef = useRef(null);
  const id = useId().replaceAll(/[^\w-]/g, '');
  const anchorName = `--dsh-bill-${id}`;
  const panelId = `dsh-bill-dialog-${id}`;
  useEffect(() => {
    if (!open) {
      return noop;
    }
    const dismissOutside = (event) => {
      const { target } = event;
      if (rootRef.current?.contains(target) || panelRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') {
        return;
      }
      setOpen(false);
      const trigger = rootRef.current?.querySelector('button');
      if (trigger && typeof trigger.focus === 'function') {
        trigger.focus();
      }
    };
    document.addEventListener('pointerdown', dismissOutside, { capture: true });
    document.addEventListener('click', dismissOutside, { capture: true });
    document.addEventListener('keydown', onKeyDown, { capture: true });
    return () => {
      document.removeEventListener('pointerdown', dismissOutside, true);
      document.removeEventListener('click', dismissOutside, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);
  useEffect(() => {
    if (!open) {
      return;
    }
    panelRef.current?.focus();
  }, [open]);
  const toggle = useCallback(() => setOpen((value) => !value), []);
  return { open, toggle, rootRef, panelRef, anchorName, panelId };
}
