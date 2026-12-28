import { BUCKETS, PERIODS, RATE_TEXT, formatCost, formatTokens } from '../../model/billing.js';
import { h } from '../../runtime.js';

import { BucketRow } from './bucketRow.js';

// Normalize the display-rate table to Map lookups so dynamic model, period,
// and bucket keys never index a plain object.
const RATE_BY_MODEL = new Map(
  Object.entries(RATE_TEXT).map(([model, byPeriod]) => [
    model,
    new Map(
      Object.entries(byPeriod).map(([period, byBucket]) => [
        period,
        new Map(Object.entries(byBucket)),
      ]),
    ),
  ]),
);

function rateTextFor(route, periodKey, bucket) {
  return route.priced && route.priceModel
    ? RATE_BY_MODEL.get(route.priceModel)?.get(periodKey)?.get(bucket)
    : undefined;
}

function periodBuckets({ route, periodKey, period, t }) {
  const tokensByBucket = new Map(Object.entries(period.tokens));
  const unitsByBucket = new Map(Object.entries(period.units));
  return BUCKETS.map(([bucket, labelKey]) =>
    h(BucketRow, {
      key: bucket,
      bucket,
      label: labelKey,
      tokens: tokensByBucket.get(bucket),
      units: unitsByBucket.get(bucket),
      rateText: rateTextFor(route, periodKey, bucket),
      t,
    }),
  );
}

function periodBlock({ route, periodKey, periodLabel, period, t }) {
  const periodTitle = t(periodLabel);
  const periodCost = route.priced ? `≈ ${formatCost(period.totalUnits)}` : null;
  return h(
    'div',
    { className: 'dsh-bill-period', key: periodKey, 'data-period': periodKey },
    h(
      'div',
      { className: 'dsh-bill-period-head' },
      h('span', null, periodTitle),
      periodCost === null ? null : h('span', null, periodCost),
    ),
    h('div', { className: 'dsh-bill-buckets' }, periodBuckets({ route, periodKey, period, t })),
  );
}

export function RouteBlock({ route, t }) {
  const heading = route.label || route.routeKey;
  const routeCost = route.priced
    ? `≈ ${formatCost(route.totalUnits)}`
    : t('unpriced', { tokens: formatTokens(route.totalTokens) });
  const routePeriods = new Map(Object.entries(route.periods));
  const periods = [];
  for (const [periodKey, periodLabel] of PERIODS) {
    const period = routePeriods.get(periodKey);
    if (!period || period.totalTokens === 0) {
      continue;
    }
    periods.push(periodBlock({ route, periodKey, periodLabel, period, t }));
  }
  return h(
    'section',
    { className: 'dsh-bill-route', 'data-route': route.routeKey },
    h(
      'div',
      { className: 'dsh-bill-route-head' },
      h('span', { className: 'dsh-bill-route-name' }, heading),
      h('span', { className: 'dsh-bill-route-cost' }, routeCost),
    ),
    h('div', { className: 'dsh-bill-route-key' }, `${route.provider} / ${route.model}`),
    route.priced ? periods : h('p', { className: 'dsh-bill-empty' }, t('unpricedRoute')),
  );
}
