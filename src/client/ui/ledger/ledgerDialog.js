import { decimalToFixed } from '../../money/decimal.js';
import {
  getReactDom,
  h,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from '../../runtime.js';
import { makeLedgerId } from '../../storage/spentLedger.js';
import { CoinIcon } from '../coinIcon.js';

import {
  initialLedgerItems,
  saveFailureKey,
  saveLedgerOrFailure,
  validateLedgerDraft,
} from './ledgerForm.js';

const BUTTON_CLASS = 'dsh-bill-btn';
const ICON_BUTTON_CLASS = `${BUTTON_CLASS} dsh-bill-icon-btn`;

function useLedgerSnapshot(balanceRuntime) {
  const snapshot = useSyncExternalStore(
    balanceRuntime.subscribe,
    balanceRuntime.getSnapshot,
    balanceRuntime.getSnapshot,
  );
  const cny =
    snapshot.status === 'ready'
      ? snapshot.currencies.find((item) => item.currency === 'CNY')
      : undefined;
  const liveDeepseek =
    cny === undefined ? '0' : decimalToFixed(cny.deepseekSpentDecimal, 2).replaceAll(',', '');
  return { cny, liveDeepseek };
}

function useLedgerDeepseek(liveDeepseek) {
  const [deepseekText, setDeepseekText] = useState(liveDeepseek);
  const [deepseekDirty, setDeepseekDirty] = useState(false);
  return { deepseekText, deepseekDirty, setDeepseekText, setDeepseekDirty };
}

function useLedgerEntries(balanceRuntime) {
  const [items, setItems] = useState(() => initialLedgerItems(balanceRuntime));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const clearError = () => {
    if (error !== '') {
      setError('');
    }
  };
  const updateItem = (id, field, value) => {
    clearError();
    setItems((previous) =>
      previous.map((item) => (item.id === id ? { ...item, [field]: value } : item)),
    );
  };
  const removeItem = (id) => {
    clearError();
    setItems((previous) => previous.filter((item) => item.id !== id));
  };
  const addItem = () => {
    clearError();
    setItems((previous) => [...previous, { id: makeLedgerId(), name: '', amount: '' }]);
  };
  return { items, error, setError, busy, setBusy, updateItem, removeItem, addItem };
}

function usePanelFocus(panelRef) {
  useEffect(() => {
    panelRef.current?.focus();
  }, []);
}

// While untouched, the DeepSeek field follows automatic balance-driven
// updates so the form stays consistent with the live total in the header.
function useLiveDeepseekSync(liveDeepseek, deepseekDirty, setDeepseekText) {
  useEffect(() => {
    if (!deepseekDirty) {
      setDeepseekText(liveDeepseek);
    }
  }, [liveDeepseek, deepseekDirty]);
}

function pointerEventPath(event) {
  return typeof event.composedPath === 'function' ? event.composedPath() : [];
}

function isDismissTargetInside(element, target, path) {
  return element ? path.includes(element) || element.contains(target) : false;
}

function useLedgerDismiss({ busy, close, panelRef, triggerRef }) {
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      close();
    };
    const onPointerDown = (event) => {
      if (busy) {
        return;
      }
      const path = pointerEventPath(event);
      if (
        isDismissTargetInside(panelRef.current, event.target, path) ||
        isDismissTargetInside(triggerRef.current, event.target, path)
      ) {
        return;
      }
      close();
    };
    document.addEventListener('keydown', onKeyDown, { capture: true });
    document.addEventListener('pointerdown', onPointerDown, { capture: true });
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [busy, close, triggerRef]);
}

function focusTrigger(triggerRef) {
  const trigger = triggerRef.current;
  if (trigger && typeof trigger.focus === 'function') {
    requestAnimationFrame(() => trigger.focus());
  }
}

function ledgerHeader(t, titleId, headerTotal) {
  const title = t('ledgerTitle');
  return h(
    'div',
    { className: 'dsh-bill-ledger-head' },
    h(
      'span',
      { className: 'dsh-bill-ledger-title' },
      h(CoinIcon),
      h('span', { id: titleId }, title),
    ),
    h('span', { className: 'dsh-bill-total', 'data-ledger-total': '' }, headerTotal),
  );
}

function ledgerDeepseekFields(options) {
  const { t, inputId, text, busy, error, setError, setDirty, setText } = options;
  return [
    h('label', { className: 'dsh-bill-ledger-label', htmlFor: inputId }, t('ledgerDeepseek')),
    h('input', {
      id: inputId,
      type: 'text',
      inputMode: 'decimal',
      autoComplete: 'off',
      spellCheck: false,
      value: text,
      disabled: busy,
      'aria-label': t('ledgerDeepseekField'),
      onChange: (event) => {
        if (error !== '') {
          setError('');
        }
        setDirty(true);
        setText(event.target.value);
      },
    }),
    h('p', { className: 'dsh-bill-ledger-hint' }, t('ledgerDeepseekHint')),
  ];
}

function ledgerOthersHead(t, busy, onAdd) {
  return h(
    'div',
    { className: 'dsh-bill-ledger-others-head' },
    h('span', { className: 'dsh-bill-ledger-label' }, t('ledgerOthers')),
    h(
      'button',
      { type: 'button', className: BUTTON_CLASS, disabled: busy, onClick: onAdd },
      t('ledgerAdd'),
    ),
  );
}

function ledgerItemRow(t, item, busy, updateItem, removeItem) {
  return h(
    'div',
    { className: 'dsh-bill-ledger-row', key: item.id },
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
    h(
      'button',
      {
        type: 'button',
        className: ICON_BUTTON_CLASS,
        'aria-label': `${t('ledgerDelete')} ${item.name}`.trim(),
        title: t('ledgerDelete'),
        disabled: busy,
        onClick: () => removeItem(item.id),
      },
      '×',
    ),
  );
}

function ledgerFooter(t, busy, onCancel) {
  return h(
    'div',
    { className: 'dsh-bill-ledger-footer' },
    h(
      'button',
      { type: 'button', className: BUTTON_CLASS, disabled: busy, onClick: onCancel },
      t('ledgerCancel'),
    ),
    h(
      'button',
      { type: 'submit', className: BUTTON_CLASS, disabled: busy },
      t(busy ? 'ledgerSaving' : 'ledgerSave'),
    ),
  );
}

function ledgerForm(options) {
  const { t, deepseekInputId, deepseek, entries, onSubmit, onCancel } = options;
  const { deepseekText, setDeepseekText, setDeepseekDirty } = deepseek;
  const { items, error, setError, busy, updateItem, removeItem, addItem } = entries;
  return h(
    'form',
    { onSubmit, noValidate: true },
    ...ledgerDeepseekFields({
      t,
      inputId: deepseekInputId,
      text: deepseekText,
      busy,
      error,
      setError,
      setDirty: setDeepseekDirty,
      setText: setDeepseekText,
    }),
    ledgerOthersHead(t, busy, addItem),
    items.length === 0
      ? h('p', { className: 'dsh-bill-ledger-empty' }, t('ledgerEmptyOthers'))
      : null,
    items.map((item) => ledgerItemRow(t, item, busy, updateItem, removeItem)),
    error === '' ? null : h('p', { className: 'dsh-bill-ledger-error', role: 'alert' }, error),
    ledgerFooter(t, busy, onCancel),
  );
}

function ledgerPortal({ anchor, panelRef, titleId, header, form }) {
  return getReactDom().createPortal(
    h(
      'div',
      {
        ref: panelRef,
        role: 'dialog',
        'aria-labelledby': titleId,
        tabIndex: -1,
        className: 'dsh-bill-ledger',
        style: { top: `${anchor.top}px`, left: `${anchor.left}px` },
        'data-session-billing-ledger': '',
      },
      header,
      h('div', { className: 'dsh-bill-rule', 'aria-hidden': true }),
      form,
    ),
    document.body,
  );
}

export function LedgerDialog({ t, balanceRuntime, anchor, triggerRef, onClose }) {
  const { cny, liveDeepseek } = useLedgerSnapshot(balanceRuntime);
  const deepseek = useLedgerDeepseek(liveDeepseek);
  const entries = useLedgerEntries(balanceRuntime);
  const panelRef = useRef(null);
  const titleId = useId();
  const deepseekInputId = useId();

  usePanelFocus(panelRef);
  useLiveDeepseekSync(liveDeepseek, deepseek.deepseekDirty, deepseek.setDeepseekText);

  const close = useCallback(() => {
    if (entries.busy) {
      return;
    }
    onClose();
    focusTrigger(triggerRef);
  }, [entries.busy, onClose, triggerRef]);

  useLedgerDismiss({ busy: entries.busy, close, panelRef, triggerRef });

  const submit = async (event) => {
    event.preventDefault();
    if (entries.busy) {
      return;
    }
    const draft = validateLedgerDraft({ ...deepseek, items: entries.items });
    if (!draft.ok) {
      entries.setError(t(draft.errorKey));
      return;
    }
    entries.setError('');
    entries.setBusy(true);
    const result = await saveLedgerOrFailure(
      balanceRuntime,
      draft.deepseekTotal,
      draft.parsedItems,
    );
    entries.setBusy(false);
    if (!result?.ok) {
      entries.setError(t(saveFailureKey(result)));
      return;
    }
    onClose();
    focusTrigger(triggerRef);
  };

  const headerTotal = cny === undefined ? '' : `≈ ${cny.spentText}`;

  return ledgerPortal({
    anchor,
    panelRef,
    titleId,
    header: ledgerHeader(t, titleId, headerTotal),
    form: ledgerForm({
      t,
      deepseekInputId,
      deepseek,
      entries,
      onSubmit: submit,
      onCancel: close,
    }),
  });
}
