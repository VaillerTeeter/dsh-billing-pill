export function titlebarBalanceSlot() {
  const host = document.querySelector('[data-windows-menu]');
  const shadow = host && host.shadowRoot;
  const bar = shadow ? shadow.querySelector('[role="menubar"]') : null;
  if (!shadow || !bar) {
    return null;
  }
  let target = shadow.querySelector('[data-dsh-billing-balance]');
  if (target !== null) {
    target.removeAttribute('aria-hidden');
    if (target.parentNode !== shadow) {
      shadow.append(target);
    }
    return target;
  }
  target = document.createElement('span');
  target.dataset.dshBillingBalance = '';
  shadow.append(target);
  return target;
}
