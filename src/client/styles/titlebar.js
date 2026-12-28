// ---------------------------------------------------------------------
// Remaining account balance in the Windows caption row.
// The caption menubar is owned by the Desktop preload (outside the React
// tree and without a Slot), so the balance is a small portal appended to
// that menubar immediately after its last button (the "Edit" / "编辑"
// item). It stays aria-hidden visually inside the preload's shadow root
// and exposes a status text in the light DOM for assistive technology.
// ---------------------------------------------------------------------

export const TITLEBAR_BALANCE_STYLE = Object.fromEntries([
  ['display', 'inline-flex'],
  ['alignItems', 'center'],
  ['boxSizing', 'border-box'],
  ['height', '28px'],
  ['padding', '0 10px'],
  ['gap', '12px'],
  ['color', 'var(--dsw-alias-label-secondary)'],
  ['font', 'inherit'],
  ['fontSize', '14px'],
  ['fontVariantNumeric', 'tabular-nums'],
  ['whiteSpace', 'nowrap'],
  ['userSelect', 'none'],
  ['cursor', 'default'],
  ['WebkitAppRegion', 'no-drag'],
]);

export const TITLEBAR_SPENT_BUTTON_CSS = `
      [data-dsh-spent-button] {
        appearance: none;
        display: inline-flex;
        align-items: center;
        height: 28px;
        margin: 0 -6px;
        padding: 0 6px;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: inherit;
        font: inherit;
        font-size: 14px;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
        cursor: pointer;
      }
      [data-dsh-spent-button]:hover {
        background: var(--dsw-alias-interactive-bg-hover);
        color: var(--dsw-alias-label-primary);
      }
      [data-dsh-spent-button]:focus-visible {
        outline: 2px solid var(--dsw-alias-brand-primary);
        outline-offset: -2px;
      }
    `;
