import { formatCost, formatTokens } from '../../model/billing.js';
import { getReactDom, h } from '../../runtime.js';
// CoinIcon is a plain element builder; alias it to call it as a render helper.
import { CoinIcon as coinIcon } from '../coinIcon.js';

import { RouteBlock } from './routeBlock.js';

function dialogHeader({ totalUnits, caveatMark, t }) {
  return h(
    'div',
    { className: 'dsh-bill-head' },
    h('span', { className: 'dsh-bill-head-label' }, coinIcon(), t('title')),
    h(
      'span',
      { className: 'dsh-bill-total', 'data-bill-total': '' },
      `≈ ${formatCost(totalUnits)}${caveatMark}`,
    ),
  );
}

function costSummary({ mainUnits, subUnits, subagentCount, t }) {
  return h(
    'dl',
    { className: 'dsh-bill-summary' },
    h('dt', null, t('main')),
    h('dd', { 'data-bill-main': '' }, `≈ ${formatCost(mainUnits)}`),
    h('dt', null, t('subagents')),
    h(
      'dd',
      { 'data-bill-subagents': '' },
      t('subagentValue', { count: subagentCount, amount: formatCost(subUnits) }),
    ),
  );
}

function pendingNotice({ pendingCount, t }) {
  return pendingCount > 0
    ? h(
        'p',
        { className: 'dsh-bill-status', role: 'status', 'aria-live': 'polite' },
        t('pending', { count: pendingCount }),
      )
    : null;
}

function unpricedNotice({ unpricedTokens, t }) {
  return unpricedTokens > 0
    ? h(
        'p',
        {
          className: 'dsh-bill-status',
          role: 'status',
          'aria-live': 'polite',
          'data-bill-unpriced': '',
        },
        t('unpricedNotice', { tokens: formatTokens(unpricedTokens) }),
      )
    : null;
}

function routesSection({ routes, t }) {
  if (routes.length === 0) {
    return h('p', { className: 'dsh-bill-empty' }, t('empty'));
  }
  return [
    h('div', { className: 'dsh-bill-section-title', key: 'section-title' }, t('modelDetails')),
    ...routes.map((route) => h(RouteBlock, { key: route.routeKey, route, t })),
  ];
}

function costNotes({ calendarYear, t }) {
  return h(
    'div',
    { className: 'dsh-bill-notes' },
    h('div', { className: 'dsh-bill-notes-title' }, t('notesTitle')),
    h(
      'ul',
      null,
      h('li', null, t('noteScope')),
      h('li', null, t('notePeriod')),
      h('li', null, t('noteExcluded')),
      h('li', null, t('noteActual')),
      h('li', null, t('noteRounding')),
    ),
    h('div', { className: 'dsh-bill-foot' }, t('calendarNote', { year: calendarYear })),
  );
}

export function CostDialog({
  anchorName,
  panelRef,
  panelId,
  totalUnits,
  unpricedTokens,
  mainUnits,
  subUnits,
  subagentCount,
  pendingCount,
  routes,
  calendarYear,
  t,
}) {
  const caveatMark = pendingCount > 0 || unpricedTokens > 0 ? '*' : '';
  return getReactDom().createPortal(
    h(
      'div',
      {
        ref: panelRef,
        id: panelId,
        tabIndex: -1,
        className: 'dsh-bill-panel',
        role: 'dialog',
        'aria-label': t('title'),
        style: { positionAnchor: anchorName },
        'data-session-billing-dialog': '',
      },
      dialogHeader({ totalUnits, caveatMark, t }),
      h('div', { className: 'dsh-bill-rule', 'aria-hidden': true }),
      costSummary({ mainUnits, subUnits, subagentCount, t }),
      pendingNotice({ pendingCount, t }),
      unpricedNotice({ unpricedTokens, t }),
      routesSection({ routes, t }),
      h('div', { className: 'dsh-bill-rule', 'aria-hidden': true, style: { marginTop: '12px' } }),
      costNotes({ calendarYear, t }),
    ),
    document.body,
  );
}
