import { getReact, getReactDOM, h, useCallback, useEffect, useRef, useState, useSyncExternalStore } from '../../runtime.js';
import { TITLEBAR_BALANCE_STYLE, TITLEBAR_SPENT_BUTTON_CSS } from '../../styles/titlebar.js';
import { LedgerDialog } from '../ledger/LedgerDialog.js';
import { titlebarBalanceSlot } from './titlebar-slot.js';

export function TitlebarBalance({ t, balanceRuntime }) {
  const snapshot = useSyncExternalStore(balanceRuntime.subscribe, balanceRuntime.getSnapshot, balanceRuntime.getSnapshot);
  const [target, setTarget] = useState(null);
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [ledgerAnchor, setLedgerAnchor] = useState({ top: 0, left: 12 });
  const spentButtonRef = useRef(null);
  const closeLedger = useCallback(() => setLedgerOpen(false), []);
  const onSpentClick = useCallback((event) => {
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
  }, [ledgerOpen]);

  useEffect(() => {
    let cancelled = false;
    let current = titlebarBalanceSlot();
    setTarget(current);
    if (current === null) {
      // The Windows caption menubar mounts after the shell overlay exists;
      // body childList tells us when that host (or a replacement) arrives.
      const observer = new MutationObserver(() => {
        if (cancelled) return;
        const next = titlebarBalanceSlot();
        if (next !== null) {
          current = next;
          setTarget(next);
          observer.disconnect();
        }
      });
      observer.observe(document.body, { childList: true });
      return () => {
        cancelled = true;
        observer.disconnect();
        if (current && current.parentNode) current.parentNode.removeChild(current);
      };
    }
    return () => {
      cancelled = true;
      if (current && current.parentNode) current.parentNode.removeChild(current);
    };
  }, []);

  useEffect(() => {
    let stopped = false;
    let timer = null;
    const clear = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    };
    const schedule = (delay) => {
      clear();
      if (!stopped) timer = setTimeout(run, delay);
    };
    const run = () => {
      clear();
      if (stopped) return;
      void balanceRuntime.refresh().then(() => {
        if (!stopped) schedule(balanceRuntime.pollDelay(document.visibilityState));
      });
    };
    const onFocus = () => run();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') run();
      else schedule(balanceRuntime.pollDelay(document.visibilityState));
    };
    run();
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stopped = true;
      clear();
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [balanceRuntime]);

  const showVisual = snapshot.status !== 'signed-out';
  useEffect(() => {
    if (target !== null) target.hidden = !showVisual;
  }, [target, showVisual]);
  useEffect(() => {
    if (snapshot.status !== 'ready' && ledgerOpen) setLedgerOpen(false);
  }, [snapshot.status, ledgerOpen]);

  if (target === null) return null;

  let visual = null;
  let statusText = '';
  if (snapshot.status === 'loading') {
    visual = h('span', { style: TITLEBAR_BALANCE_STYLE, 'data-dsh-balance-text': '' }, t('balanceLoading'));
    statusText = t('balanceLoading');
  } else if (snapshot.status === 'error') {
    visual = h('span', { style: TITLEBAR_BALANCE_STYLE, 'data-dsh-balance-text': '' }, t('balanceUnavailable'));
    statusText = t('balanceUnavailable');
  } else if (snapshot.status === 'ready') {
    const amounts = snapshot.currencies.map(item => item.totalText).join(' · ');
    const display = `${t('balanceLabel')} ${amounts}`;
    const spentAmounts = snapshot.currencies.map(item => item.spentText).join(' · ');
    const spentDisplay = `${t('spentLabel')} ${spentAmounts}`;
    const rows = snapshot.currencies.map(item =>
      `${t('balanceRecharge')} ${item.rechargeText} + ${t('balanceBonus')} ${item.bonusText} = ${t('balanceTotal')} ${item.totalText}`,
    ).join('\n');
    let timeText = '';
    try {
      timeText = new Date(snapshot.fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch (_error) {
      timeText = '';
    }
    const tooltip = `${t('balanceTitle', { scope: t('balanceTooltipScope'), rows })}\n${t('spentTooltipScope')}\n${spentAmounts}\n${t('balanceUpdated', { time: timeText })}`;
    visual = h(getReact().Fragment, null,
      h('style', null, TITLEBAR_SPENT_BUTTON_CSS),
      h('span', {
        style: TITLEBAR_BALANCE_STYLE,
        title: tooltip,
        'data-dsh-balance-text': '',
      },
        h('span', { 'data-dsh-balance-value': '' }, display),
        h('button', {
          ref: spentButtonRef,
          type: 'button',
          'data-dsh-spent-button': '',
          'data-dsh-spent-value': '',
          'aria-haspopup': 'dialog',
          'aria-expanded': ledgerOpen,
          'aria-label': t('ledgerAriaOpen', { amount: spentAmounts }),
          title: `${spentDisplay}\n${t('spentClickHint')}`,
          onClick: onSpentClick,
        }, spentDisplay),
      ),
    );
    statusText = `${display}，${t('balanceTooltipScope')}：${rows.replace(/\n/g, '；')}；${spentDisplay}`;
  }

  return h(getReact().Fragment, null,
    visual === null ? null : getReactDOM().createPortal(visual, target),
    h('span', {
      className: 'dsh-bill-sr',
      role: 'status',
      'aria-live': 'polite',
      'aria-atomic': 'true',
      'data-dsh-balance-status': '',
    }, statusText),
    ledgerOpen && snapshot.status === 'ready'
      ? h(LedgerDialog, {
        t,
        balanceRuntime,
        anchor: ledgerAnchor,
        triggerRef: spentButtonRef,
        onClose: closeLedger,
      })
      : null,
  );
}
