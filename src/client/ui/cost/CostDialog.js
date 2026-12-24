import { formatCost, formatTokens } from '../../model/billing.js';
import { getReactDOM, h } from '../../runtime.js';
import { CoinIcon } from '../CoinIcon.js';
import { RouteBlock } from './RouteBlock.js';

export function CostDialog({ anchorName, panelRef, panelId, totalUnits, unpricedTokens, mainUnits, subUnits, subagentCount, pendingCount, routes, calendarYear, t }) {
  const caveatMark = pendingCount > 0 || unpricedTokens > 0 ? '*' : '';
  return getReactDOM().createPortal(
    h('div', {
      ref: panelRef,
      id: panelId,
      tabIndex: -1,
      className: 'dsh-bill-panel',
      role: 'dialog',
      'aria-label': t('title'),
      style: { positionAnchor: anchorName },
      'data-session-billing-dialog': '',
    },
      h('div', { className: 'dsh-bill-head' },
        h('span', { className: 'dsh-bill-head-label' }, CoinIcon(), t('title')),
        h('span', { className: 'dsh-bill-total', 'data-bill-total': '' }, `≈ ${formatCost(totalUnits)}${caveatMark}`),
      ),
      h('div', { className: 'dsh-bill-rule', 'aria-hidden': true }),
      h('dl', { className: 'dsh-bill-summary' },
        h('dt', null, t('main')),
        h('dd', { 'data-bill-main': '' }, `≈ ${formatCost(mainUnits)}`),
        h('dt', null, t('subagents')),
        h('dd', { 'data-bill-subagents': '' }, t('subagentValue', { count: subagentCount, amount: formatCost(subUnits) })),
      ),
      pendingCount > 0
        ? h('p', { className: 'dsh-bill-status', role: 'status', 'aria-live': 'polite' }, t('pending', { count: pendingCount }))
        : null,
      unpricedTokens > 0
        ? h('p', { className: 'dsh-bill-status', role: 'status', 'aria-live': 'polite', 'data-bill-unpriced': '' },
          t('unpricedNotice', { tokens: formatTokens(unpricedTokens) }))
        : null,
      routes.length === 0
        ? h('p', { className: 'dsh-bill-empty' }, t('empty'))
        : [
          h('div', { className: 'dsh-bill-section-title', key: 'section-title' }, t('modelDetails')),
          ...routes.map(route => h(RouteBlock, { key: route.routeKey, route, t })),
        ],
      h('div', { className: 'dsh-bill-rule', 'aria-hidden': true, style: { marginTop: '12px' } }),
      h('div', { className: 'dsh-bill-notes' },
        h('div', { className: 'dsh-bill-notes-title' }, t('notesTitle')),
        h('ul', null,
          h('li', null, t('noteScope')),
          h('li', null, t('notePeriod')),
          h('li', null, t('noteExcluded')),
          h('li', null, t('noteActual')),
          h('li', null, t('noteRounding')),
        ),
        h('div', { className: 'dsh-bill-foot' }, t('calendarNote', { year: calendarYear })),
      ),
    ),
    document.body,
  );
}
