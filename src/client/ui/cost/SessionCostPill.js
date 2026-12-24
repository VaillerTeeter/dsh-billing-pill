import { PROJECTION } from '../../constants.js';
import { billingViewOf, collectSubagentIds, combineRoutes, formatPill, isBillingView } from '../../model/billing.js';
import { getReact, h, useEffect, useMemo, useRef } from '../../runtime.js';
import { CoinIcon } from '../CoinIcon.js';
import { CostDialog } from './CostDialog.js';
import { useBillDialog } from './use-bill-dialog.js';

export function SessionCostPill({ useProjection, useSessions, sessionId, sessionsService, balanceRuntime, t }) {
  const mainView = useProjection(PROJECTION);
  const catalog = useProjection('subagentCatalog');
  const sessionsState = useSessions(state => state);
  const { open, toggle, rootRef, panelRef, anchorName, panelId } = useBillDialog();

  const byId = sessionsState?.byId;
  const childIds = useMemo(
    () => collectSubagentIds(sessionId, byId, Array.isArray(catalog) ? catalog : []),
    [sessionId, byId, catalog],
  );
  const childViews = [];
  let pendingCount = 0;
  for (const childId of childIds) {
    const view = billingViewOf(sessionsState, childId);
    if (view) childViews.push(view);
    else pendingCount += 1;
  }
  // Sessions opened before this bundle existed keep the projection store
  // seeded from their old summary/baseline. Ask the Host for an exact
  // projection baseline once when our key is absent, for this Session and
  // for any subagent whose cost summary has not arrived yet.
  useEffect(() => {
    if (sessionsService === undefined || typeof sessionsService.refreshProjections !== 'function') return;
    if (!isBillingView(mainView)) {
      void sessionsService.refreshProjections(sessionId).catch(() => {});
    }
    for (const childId of childIds) {
      if (billingViewOf(sessionsState, childId) === undefined) {
        void sessionsService.refreshProjections(childId).catch(() => {});
      }
    }
  }, [sessionId, mainView, childIds, sessionsState, sessionsService]);

  // A settled model call changes the billing view. Ask the balance reader
  // to take a fresh account reading shortly afterwards so the titlebar
  // follows actual usage without waiting for the regular poll.
  const usageFingerprint = [
    isBillingView(mainView) ? `${mainView.totalUnits}:${mainView.totalTokens}:${mainView.unpricedTokens}` : '-',
    ...childIds.map((childId) => {
      const view = billingViewOf(sessionsState, childId);
      return view ? `${view.totalUnits}:${view.totalTokens}:${view.unpricedTokens}` : '-';
    }),
  ].join('|');
  const lastUsageFingerprint = useRef(null);
  useEffect(() => {
    const previous = lastUsageFingerprint.current;
    lastUsageFingerprint.current = usageFingerprint;
    if (previous !== null && previous !== usageFingerprint && balanceRuntime !== undefined) {
      balanceRuntime.refreshSoon();
    }
  }, [usageFingerprint, balanceRuntime]);

  const views = [];
  if (isBillingView(mainView)) views.push(mainView);
  views.push(...childViews);
  if (views.length === 0) return null;

  const totalUnits = views.reduce((sum, view) => sum + (view.totalUnits || 0), 0);
  const totalTokens = views.reduce((sum, view) => sum + (view.totalTokens || 0), 0);
  const unpricedTokens = views.reduce((sum, view) => sum + (view.unpricedTokens || 0), 0);
  const mainUnits = isBillingView(mainView) ? mainView.totalUnits : 0;
  const subUnits = childViews.reduce((sum, view) => sum + (view.totalUnits || 0), 0);
  const calendarYear = isBillingView(mainView) ? mainView.holidayCalendarThrough : (views[0]?.holidayCalendarThrough ?? 2027);
  const routes = combineRoutes(views);
  if (totalTokens === 0 && pendingCount === 0 && childIds.length === 0) return null;

  const amount = formatPill(totalUnits);
  const allUnpriced = totalUnits === 0 && unpricedTokens > 0;
  const hasCaveat = pendingCount > 0 || unpricedTokens > 0;
  const pillText = allUnpriced ? t('pillUnpriced') : `≈ ${amount}${hasCaveat ? '*' : ''}`;
  const aria = pendingCount > 0
    ? t('ariaButtonPending', { amount: `≈ ${amount}` })
    : allUnpriced
      ? t('ariaButtonUnpriced')
      : unpricedTokens > 0
        ? t('ariaButtonPartial', { amount: `≈ ${amount}*` })
        : t('ariaButton', { amount });

  return h(getReact().Fragment, null,
    h('span', { ref: rootRef, style: { anchorName }, className: 'dsh-bill-anchor' },
      h('button', {
        type: 'button',
        className: 'dsh-bill-pill',
        'data-composer-stat': 'cost',
        'aria-haspopup': 'dialog',
        'aria-expanded': open,
        'aria-controls': open ? panelId : undefined,
        'aria-label': aria,
        title: aria,
        onClick: toggle,
      },
        CoinIcon(),
        h('span', { className: 'dsh-bill-label', 'data-bill-cost': '' }, pillText),
      ),
    ),
    open ? h(CostDialog, {
      anchorName,
      panelRef,
      panelId,
      totalUnits,
      unpricedTokens,
      mainUnits,
      subUnits,
      subagentCount: childIds.length,
      pendingCount,
      routes,
      calendarYear,
      t,
    }) : null,
  );
}
