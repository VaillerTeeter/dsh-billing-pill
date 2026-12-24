import { decimalToFixed, decimalToPlainString, parseUserAmount } from '../../money/decimal.js';
import { getReactDOM, h, useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from '../../runtime.js';
import { makeLedgerId } from '../../storage/spent-ledger.js';
import { CoinIcon } from '../CoinIcon.js';

export function LedgerDialog({ t, balanceRuntime, anchor, triggerRef, onClose }) {
  const snapshot = useSyncExternalStore(balanceRuntime.subscribe, balanceRuntime.getSnapshot, balanceRuntime.getSnapshot);
  const cny = snapshot.status === 'ready'
    ? snapshot.currencies.find(item => item.currency === 'CNY')
    : undefined;
  const liveDeepseek = cny === undefined ? '0' : decimalToFixed(cny.deepseekSpentDecimal, 2).replace(/,/g, '');
  const [deepseekText, setDeepseekText] = useState(liveDeepseek);
  const [deepseekDirty, setDeepseekDirty] = useState(false);
  const [items, setItems] = useState(() => balanceRuntime.getLedgerItems().map(item => ({
    id: item.id,
    name: item.name,
    amount: decimalToPlainString(item.amount),
  })));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const panelRef = useRef(null);
  const titleId = useId();
  const deepseekInputId = useId();

  useEffect(() => { panelRef.current?.focus(); }, []);
  // While untouched, the DeepSeek field follows automatic balance-driven
  // updates so the form stays consistent with the live total in the header.
  useEffect(() => {
    if (!deepseekDirty) setDeepseekText(liveDeepseek);
  }, [liveDeepseek, deepseekDirty]);

  const close = useCallback(() => {
    if (busy) return;
    onClose();
    const trigger = triggerRef.current;
    if (trigger && typeof trigger.focus === 'function') requestAnimationFrame(() => trigger.focus());
  }, [busy, onClose, triggerRef]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      close();
    };
    const onPointerDown = (event) => {
      if (busy) return;
      const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
      if (panelRef.current && (path.includes(panelRef.current) || panelRef.current.contains(event.target))) return;
      if (triggerRef.current && (path.includes(triggerRef.current) || triggerRef.current.contains(event.target))) return;
      close();
    };
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [busy, close, triggerRef]);

  const updateItem = (id, field, value) => {
    if (error !== '') setError('');
    setItems(previous => previous.map(item => item.id === id ? { ...item, [field]: value } : item));
  };
  const removeItem = (id) => {
    if (error !== '') setError('');
    setItems(previous => previous.filter(item => item.id !== id));
  };
  const addItem = () => {
    if (error !== '') setError('');
    setItems(previous => [...previous, { id: makeLedgerId(), name: '', amount: '' }]);
  };

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    const deepseekChanged = deepseekDirty;
    let deepseekTotal = null;
    if (deepseekChanged) {
      deepseekTotal = parseUserAmount(deepseekText);
      if (deepseekTotal === null) {
        setError(t('ledgerErrorAmount'));
        return;
      }
    }
    const parsedItems = [];
    for (const item of items) {
      const name = item.name.trim();
      if (name === '' || name.length > 60) {
        setError(t('ledgerErrorName'));
        return;
      }
      const amount = parseUserAmount(item.amount);
      if (amount === null) {
        setError(t('ledgerErrorAmount'));
        return;
      }
      parsedItems.push({ id: item.id, name, amount });
    }
    setError('');
    setBusy(true);
    let result;
    try {
      result = await balanceRuntime.saveLedger(deepseekTotal, parsedItems);
    } catch (_error) {
      result = { ok: false, reason: 'save-failed' };
    }
    setBusy(false);
    if (!result || !result.ok) {
      setError(t(result && result.reason === 'balance-unavailable' ? 'ledgerErrorBalance' : 'ledgerErrorSave'));
      return;
    }
    onClose();
    const trigger = triggerRef.current;
    if (trigger && typeof trigger.focus === 'function') requestAnimationFrame(() => trigger.focus());
  };

  const headerTotal = cny === undefined ? '' : `≈ ${cny.spentText}`;
  return getReactDOM().createPortal(
    h('div', {
      ref: panelRef,
      role: 'dialog',
      'aria-labelledby': titleId,
      tabIndex: -1,
      className: 'dsh-bill-ledger',
      style: { top: `${anchor.top}px`, left: `${anchor.left}px` },
      'data-session-billing-ledger': '',
    },
      h('div', { className: 'dsh-bill-ledger-head' },
        h('span', { className: 'dsh-bill-ledger-title' }, CoinIcon(), h('span', { id: titleId }, t('ledgerTitle'))),
        h('span', { className: 'dsh-bill-total', 'data-ledger-total': '' }, headerTotal),
      ),
      h('div', { className: 'dsh-bill-rule', 'aria-hidden': true }),
      h('form', { onSubmit: submit, noValidate: true },
        h('label', { className: 'dsh-bill-ledger-label', htmlFor: deepseekInputId }, t('ledgerDeepseek')),
        h('input', {
          id: deepseekInputId,
          type: 'text',
          inputMode: 'decimal',
          autoComplete: 'off',
          spellCheck: false,
          value: deepseekText,
          disabled: busy,
          'aria-label': t('ledgerDeepseekField'),
          onChange: (event) => {
            if (error !== '') setError('');
            setDeepseekDirty(true);
            setDeepseekText(event.target.value);
          },
        }),
        h('p', { className: 'dsh-bill-ledger-hint' }, t('ledgerDeepseekHint')),
        h('div', { className: 'dsh-bill-ledger-others-head' },
          h('span', { className: 'dsh-bill-ledger-label' }, t('ledgerOthers')),
          h('button', { type: 'button', className: 'dsh-bill-btn', disabled: busy, onClick: addItem }, t('ledgerAdd')),
        ),
        items.length === 0
          ? h('p', { className: 'dsh-bill-ledger-empty' }, t('ledgerEmptyOthers'))
          : null,
        items.map(item => h('div', { className: 'dsh-bill-ledger-row', key: item.id },
          h('input', {
            type: 'text',
            value: item.name,
            placeholder: t('ledgerNamePlaceholder'),
            'aria-label': t('ledgerNameField'),
            maxLength: 60,
            autoComplete: 'off',
            spellCheck: false,
            disabled: busy,
            onChange: (event) => updateItem(item.id, 'name', event.target.value),
          }),
          h('input', {
            type: 'text',
            inputMode: 'decimal',
            value: item.amount,
            placeholder: t('ledgerAmountPlaceholder'),
            'aria-label': t('ledgerAmountField'),
            autoComplete: 'off',
            spellCheck: false,
            disabled: busy,
            onChange: (event) => updateItem(item.id, 'amount', event.target.value),
          }),
          h('button', {
            type: 'button',
            className: 'dsh-bill-btn dsh-bill-icon-btn',
            'aria-label': `${t('ledgerDelete')} ${item.name}`.trim(),
            title: t('ledgerDelete'),
            disabled: busy,
            onClick: () => removeItem(item.id),
          }, '×'),
        )),
        error === ''
          ? null
          : h('p', { className: 'dsh-bill-ledger-error', role: 'alert' }, error),
        h('div', { className: 'dsh-bill-ledger-footer' },
          h('button', { type: 'button', className: 'dsh-bill-btn', disabled: busy, onClick: close }, t('ledgerCancel')),
          h('button', { type: 'submit', className: 'dsh-bill-btn', disabled: busy }, busy ? t('ledgerSaving') : t('ledgerSave')),
        ),
      ),
    ),
    document.body,
  );
}
