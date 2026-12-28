import { COST_STYLES } from './cost.js';

/**
 * Mount the billing stylesheet once and remove it on plugin unload.
 * @returns {() => void} Cleanup callback that removes the stylesheet.
 */
export function installStyles() {
  const style = document.createElement('style');
  style.dataset.dshPlugin = 'session-billing';
  style.textContent = COST_STYLES;
  document.head.append(style);
  return () => style.remove();
}
