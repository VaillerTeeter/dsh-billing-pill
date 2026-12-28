import { h } from '../runtime.js';

export function CoinIcon() {
  return h(
    'svg',
    {
      viewBox: '0 0 16 16',
      width: 14,
      height: 14,
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.25,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': true,
      focusable: 'false',
    },
    h('circle', { cx: 8, cy: 8, r: 6.1 }),
    h('path', { d: 'M5.3 4.7 8 7.6l2.7-2.9 M8 7.6v4.3 M5.8 8.6h4.4 M5.8 10.3h4.4' }),
  );
}
