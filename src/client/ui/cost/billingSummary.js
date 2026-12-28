import { billingViewOf, combineRoutes, formatPill, isBillingView } from '../../model/billing.js';

function fingerprintPart(view) {
  return view ? `${view.totalUnits}:${view.totalTokens}:${view.unpricedTokens}` : '-';
}

// Builds the usage fingerprint used to detect when a settled model call
// changed any main or subagent billing view.
export function usageFingerprintOf(mainView, sessionsState, childIds) {
  const parts = [isBillingView(mainView) ? fingerprintPart(mainView) : '-'];
  for (const childId of childIds) {
    parts.push(fingerprintPart(billingViewOf(sessionsState, childId)));
  }
  return parts.join('|');
}

// Splits child Sessions into available billing views and not-yet-arrived ids.
export function collectChildViews(sessionsState, childIds) {
  const views = [];
  let pendingCount = 0;
  for (const childId of childIds) {
    const view = billingViewOf(sessionsState, childId);
    if (view) {
      views.push(view);
    } else {
      pendingCount += 1;
    }
  }
  return { views, pendingCount };
}

function calendarYearFor(mainView, mainBilling, views) {
  return mainBilling ? mainView.holidayCalendarThrough : (views[0]?.holidayCalendarThrough ?? 2027);
}

// Aggregates the main and subagent billing views shown by the pill and dialog.
export function summarizeViews({ mainView, childViews, pendingCount, childCount }) {
  const mainBilling = isBillingView(mainView);
  const views = mainBilling ? [mainView, ...childViews] : [...childViews];
  if (views.length === 0) {
    return null;
  }
  const totalUnits = views.reduce((sum, view) => sum + (view.totalUnits || 0), 0);
  const totalTokens = views.reduce((sum, view) => sum + (view.totalTokens || 0), 0);
  if (totalTokens === 0 && pendingCount === 0 && childCount === 0) {
    return null;
  }
  const unpricedTokens = views.reduce((sum, view) => sum + (view.unpricedTokens || 0), 0);
  const mainUnits = mainBilling ? mainView.totalUnits : 0;
  const subUnits = childViews.reduce((sum, view) => sum + (view.totalUnits || 0), 0);
  const calendarYear = calendarYearFor(mainView, mainBilling, views);
  return {
    totalUnits,
    totalTokens,
    unpricedTokens,
    mainUnits,
    subUnits,
    calendarYear,
    routes: combineRoutes(views),
  };
}

function ariaLabelFor({ t, amount, pendingCount, unpricedTokens, allUnpriced }) {
  if (pendingCount > 0) {
    return t('ariaButtonPending', { amount: `≈ ${amount}` });
  }
  if (allUnpriced) {
    return t('ariaButtonUnpriced');
  }
  if (unpricedTokens > 0) {
    return t('ariaButtonPartial', { amount: `≈ ${amount}*` });
  }
  return t('ariaButton', { amount });
}

// Derives the visible pill text and accessible label from the aggregated amounts.
export function pillPresentation({ t, totalUnits, unpricedTokens, pendingCount }) {
  const amount = formatPill(totalUnits);
  const isAllUnpriced = totalUnits === 0 && unpricedTokens > 0;
  const hasCaveat = pendingCount > 0 || unpricedTokens > 0;
  const caveatSuffix = hasCaveat ? '*' : '';
  const pillText = isAllUnpriced ? t('pillUnpriced') : `≈ ${amount}${caveatSuffix}`;
  const aria = ariaLabelFor({
    t,
    amount,
    pendingCount,
    unpricedTokens,
    allUnpriced: isAllUnpriced,
  });
  return { pillText, aria };
}
