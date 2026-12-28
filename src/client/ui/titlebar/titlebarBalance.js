import {
  getReact,
  getReactDom,
  h,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from '../../runtime.js';
import { TITLEBAR_BALANCE_STYLE, TITLEBAR_SPENT_BUTTON_CSS } from '../../styles/titlebar.js';
import { LedgerDialog } from '../ledger/ledgerDialog.js';

import { titlebarBalanceSlot } from './titlebarSlot.js';

function useTitlebarPortalMount(setTarget) {
  useEffect(() => {
    let isCancelled = false;
    let current = titlebarBalanceSlot();
    setTarget(current);
    if (current === null) {
      // The Windows caption menubar mounts after the shell overlay exists;
      // body childList tells us when that host (or a replacement) arrives.
      const observer = new MutationObserver(() => {
        if (isCancelled) {
          return;
        }
        const next = titlebarBalanceSlot();
        if (next === null) {
          return;
        }

        current = next;
        setTarget(next);
        observer.disconnect();
      });
      observer.observe(document.body, { childList: true });
      return () => {
        isCancelled = true;
        observer.disconnect();
        if (current?.parentNode) {
          current.remove();
        }
      };
    }
    return () => {
      isCancelled = true;
      if (current?.parentNode) {
        current.remove();
      }
    };
  }, [setTarget]);
}

function useBalancePolling(balanceRuntime) {
  useEffect(() => {
    let isStopped = false;
    let timer = null;
    const clear = () => {
      if (timer === null) {
        return;
      }

      clearTimeout(timer);
      timer = null;
    };
    function schedule(delay) {
      clear();
      if (!isStopped) {
        timer = setTimeout(run, delay);
      }
    }
    async function run() {
      clear();
      if (isStopped) {
        return;
      }
      try {
        await balanceRuntime.refresh();
        if (!isStopped) {
          schedule(balanceRuntime.pollDelay(document.visibilityState));
        }
      } catch {
        // Best-effort polling; keep the previous snapshot and retry next tick.
      }
    }
    const onFocus = () => run();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        run();
      } else {
        schedule(balanceRuntime.pollDelay(document.visibilityState));
      }
    };
    run();
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      isStopped = true;
      clear();
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [balanceRuntime]);
}

function useTargetVisibility(target, showVisual) {
  useEffect(() => {
    if (target !== null) {
      target.hidden = !showVisual;
    }
  }, [target, showVisual]);
}

function useCloseLedgerWhenUnavailable(status, ledgerOpen, setLedgerOpen) {
  useEffect(() => {
    if (status !== 'ready' && ledgerOpen) {
      setLedgerOpen(false);
    }
  }, [status, ledgerOpen, setLedgerOpen]);
}

function loadingView(t) {
  return {
    visual: h(
      'span',
      { style: TITLEBAR_BALANCE_STYLE, 'data-dsh-balance-text': '' },
      t('balanceLoading'),
    ),
    statusText: t('balanceLoading'),
  };
}

function errorView(t) {
  return {
    visual: h(
      'span',
      { style: TITLEBAR_BALANCE_STYLE, 'data-dsh-balance-text': '' },
      t('balanceUnavailable'),
    ),
    statusText: t('balanceUnavailable'),
  };
}

function formatUpdatedTime(fetchedAt) {
  try {
    return new Date(fetchedAt).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function balanceRows(t, currencies) {
  return currencies
    .map(
      (item) =>
        `${t('balanceRecharge')} ${item.rechargeText} + ${t('balanceBonus')} ${item.bonusText} = ${t('balanceTotal')} ${item.totalText}`,
    )
    .join('\n');
}

function balanceTooltip(t, rows, spentAmounts, timeText) {
  return `${t('balanceTitle', { scope: t('balanceTooltipScope'), rows })}\n${t('spentTooltipScope')}\n${spentAmounts}\n${t('balanceUpdated', { time: timeText })}`;
}

function spentButton(options) {
  const { t, ledgerOpen, spentAmounts, spentDisplay, onSpentClick, spentButtonRef } = options;
  return h(
    'button',
    {
      ref: spentButtonRef,
      type: 'button',
      'data-dsh-spent-button': '',
      'data-dsh-spent-value': '',
      'aria-haspopup': 'dialog',
      'aria-expanded': ledgerOpen,
      'aria-label': t('ledgerAriaOpen', { amount: spentAmounts }),
      title: `${spentDisplay}\n${t('spentClickHint')}`,
      onClick: onSpentClick,
    },
    spentDisplay,
  );
}

function readyView(options) {
  const { t, snapshot, ledgerOpen, spentButtonRef, onSpentClick } = options;
  const amounts = snapshot.currencies.map((item) => item.totalText).join(' · ');
  const display = `${t('balanceLabel')} ${amounts}`;
  const spentAmounts = snapshot.currencies.map((item) => item.spentText).join(' · ');
  const spentDisplay = `${t('spentLabel')} ${spentAmounts}`;
  const rows = balanceRows(t, snapshot.currencies);
  const timeText = formatUpdatedTime(snapshot.fetchedAt);
  const tooltip = balanceTooltip(t, rows, spentAmounts, timeText);
  const visual = h(
    getReact().Fragment,
    null,
    h('style', null, TITLEBAR_SPENT_BUTTON_CSS),
    h(
      'span',
      {
        style: TITLEBAR_BALANCE_STYLE,
        title: tooltip,
        'data-dsh-balance-text': '',
      },
      h('span', { 'data-dsh-balance-value': '' }, display),
      spentButton({ t, ledgerOpen, spentAmounts, spentDisplay, onSpentClick, spentButtonRef }),
    ),
  );
  const statusText = `${display}，${t('balanceTooltipScope')}：${rows.replaceAll('\n', '；')}；${spentDisplay}`;
  return { visual, statusText };
}

function buildTitlebarView(options) {
  const { t, snapshot } = options;
  switch (snapshot.status) {
    case 'loading': {
      return loadingView(t);
    }
    case 'error': {
      return errorView(t);
    }
    case 'ready': {
      return readyView(options);
    }
    default: {
      return { visual: null, statusText: '' };
    }
  }
}

function titlebarLiveRegion(statusText) {
  return h(
    'span',
    {
      className: 'dsh-bill-sr',
      role: 'status',
      'aria-live': 'polite',
      'aria-atomic': 'true',
      'data-dsh-balance-status': '',
    },
    statusText,
  );
}

function titlebarLedger(options) {
  const { t, balanceRuntime, ledgerOpen, snapshot, ledgerAnchor, spentButtonRef, closeLedger } =
    options;
  if (!ledgerOpen || snapshot.status !== 'ready') {
    return null;
  }
  return h(LedgerDialog, {
    t,
    balanceRuntime,
    anchor: ledgerAnchor,
    triggerRef: spentButtonRef,
    onClose: closeLedger,
  });
}

function titlebarFrame(options) {
  const {
    t,
    balanceRuntime,
    target,
    snapshot,
    ledgerOpen,
    ledgerAnchor,
    spentButtonRef,
    closeLedger,
    view,
  } = options;
  return h(
    getReact().Fragment,
    null,
    view.visual === null ? null : getReactDom().createPortal(view.visual, target),
    titlebarLiveRegion(view.statusText),
    titlebarLedger({
      t,
      balanceRuntime,
      ledgerOpen,
      snapshot,
      ledgerAnchor,
      spentButtonRef,
      closeLedger,
    }),
  );
}

export function TitlebarBalance({ t, balanceRuntime }) {
  const snapshot = useSyncExternalStore(
    balanceRuntime.subscribe,
    balanceRuntime.getSnapshot,
    balanceRuntime.getSnapshot,
  );
  const [target, setTarget] = useState(null);
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [ledgerAnchor, setLedgerAnchor] = useState({ top: 0, left: 12 });
  const spentButtonRef = useRef(null);
  const closeLedger = useCallback(() => setLedgerOpen(false), []);
  const onSpentClick = useCallback(
    (event) => {
      if (ledgerOpen) {
        setLedgerOpen(false);
        return;
      }
      const rect = event.currentTarget.getBoundingClientRect();
      setLedgerAnchor({
        top: rect.bottom + 8,
        left: Math.max(12, Math.min(rect.left, window.innerWidth - 432)),
      });
      setLedgerOpen(true);
    },
    [ledgerOpen],
  );

  useTitlebarPortalMount(setTarget);
  useBalancePolling(balanceRuntime);
  const isShowVisual = snapshot.status !== 'signed-out';
  useTargetVisibility(target, isShowVisual);
  useCloseLedgerWhenUnavailable(snapshot.status, ledgerOpen, setLedgerOpen);

  if (target === null) {
    return null;
  }

  const view = buildTitlebarView({ t, snapshot, ledgerOpen, spentButtonRef, onSpentClick });
  return titlebarFrame({
    t,
    balanceRuntime,
    target,
    snapshot,
    ledgerOpen,
    ledgerAnchor,
    spentButtonRef,
    closeLedger,
    view,
  });
}
