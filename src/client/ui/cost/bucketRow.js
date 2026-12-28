import { formatCost, formatTokens } from '../../model/billing.js';
import { h } from '../../runtime.js';

export function BucketRow({ bucket, label, tokens, units, rateText, t }) {
  if (!tokens) {
    return null;
  }
  const cost = formatCost(units);
  return h(
    'div',
    { className: 'dsh-bill-bucket', 'data-bucket': bucket },
    h('span', { className: 'dsh-bill-bucket-name' }, t(label)),
    h(
      'span',
      { className: 'dsh-bill-bucket-calc' },
      `${formatTokens(tokens)} tok × ${rateText || '—'}/M`,
    ),
    rateText === undefined
      ? h('span', { className: 'dsh-bill-bucket-cost' }, '—')
      : h('span', { className: 'dsh-bill-bucket-cost' }, `= ${cost}`),
  );
}
