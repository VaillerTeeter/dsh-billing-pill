import { BUCKETS, PERIODS, RATE_TEXT, formatCost, formatTokens } from '../../model/billing.js';
import { h } from '../../runtime.js';
import { BucketRow } from './BucketRow.js';

export function RouteBlock({ route, t }) {
  const heading = route.label || route.routeKey;
  const routeCost = route.priced ? `≈ ${formatCost(route.totalUnits)}` : t('unpriced', { tokens: formatTokens(route.totalTokens) });
  const periods = [];
  for (const [periodKey, periodLabel] of PERIODS) {
    const period = route.periods[periodKey];
    if (!period || period.totalTokens === 0) continue;
    periods.push(h('div', { className: 'dsh-bill-period', key: periodKey, 'data-period': periodKey },
      h('div', { className: 'dsh-bill-period-head' },
        h('span', null, t(periodLabel)),
        route.priced ? h('span', null, `≈ ${formatCost(period.totalUnits)}`) : null,
      ),
      h('div', { className: 'dsh-bill-buckets' },
        BUCKETS.map(([bucket, labelKey]) => h(BucketRow, {
          key: bucket,
          bucket,
          label: labelKey,
          tokens: period.tokens[bucket],
          units: period.units[bucket],
          rateText: route.priced && route.priceModel
            ? RATE_TEXT[route.priceModel]?.[periodKey]?.[bucket]
            : undefined,
          t,
        })),
      ),
    ));
  }
  return h('section', { className: 'dsh-bill-route', 'data-route': route.routeKey },
    h('div', { className: 'dsh-bill-route-head' },
      h('span', { className: 'dsh-bill-route-name' }, heading),
      h('span', { className: 'dsh-bill-route-cost' }, routeCost),
    ),
    h('div', { className: 'dsh-bill-route-key' }, `${route.provider} / ${route.model}`),
    route.priced ? periods : h('p', { className: 'dsh-bill-empty' }, t('unpricedRoute')),
  );
}
