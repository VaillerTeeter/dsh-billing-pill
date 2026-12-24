import { COST_STYLES } from './cost.js';

/** Mount the billing stylesheet once and remove it on plugin unload. */
export function installStyles() {
  const style = document.createElement('style');
  style.setAttribute('data-dsh-plugin', 'session-billing');
  style.textContent = COST_STYLES;
  document.head.appendChild(style);
  return () => style.remove();
}
