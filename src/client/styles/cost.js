export const COST_STYLES = `
.dsh-bill-anchor {
  display: inline-flex;
  min-width: 0;
  font-size: calc(var(--dsh-content-font-size-secondary, 13px) - 1px);
  line-height: calc(20px + var(--dsh-content-font-delta-secondary, 0px));
}
.dsh-bill-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  box-sizing: border-box;
  max-width: 100%;
  padding: 1px 8px;
  border: none;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-tertiary);
  font: inherit;
  font-variant-numeric: tabular-nums;
  line-height: inherit;
  white-space: nowrap;
  cursor: pointer;
}
.dsh-bill-pill svg { width: 14px; height: 14px; flex: none; }
.dsh-bill-pill[aria-expanded='true'] {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-secondary);
}
@media (hover: hover) {
  .dsh-bill-pill:hover {
    background: var(--dsw-alias-interactive-bg-hover);
    color: var(--dsw-alias-label-secondary);
  }
}
.dsh-bill-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.dsh-bill-panel {
  position: fixed;
  z-index: 1100;
  box-sizing: border-box;
  width: max-content;
  min-width: min(340px, calc(100vw - 24px));
  max-width: min(460px, calc(100vw - 24px));
  padding: 16px;
  border: 0;
  border-radius: var(--dsw-radius-lg);
  background: var(--dsw-alias-bg-overlay);
  backdrop-filter: var(--dsw-menu-backdrop-filter);
  --dsw-elevation-stroke-color: var(--dsw-alias-border-l1);
  box-shadow: var(--dsw-elevation-prominent);
  font-size: calc(var(--dsh-content-font-size-secondary, 13px) - 1px);
  line-height: calc(18px + var(--dsh-content-font-delta-secondary, 0px));
  color: var(--dsw-alias-label-primary);
  cursor: default;
  max-height: calc(100dvh - 12px - max(12px, var(--dsh-frame-overlay-top, 12px)));
  overflow-x: hidden;
  overflow-y: auto;
  --dsh-scrollbar-thumb: var(--dsw-alias-scrollbar-bg-l2);
  --dsh-scrollbar-thumb-hover: var(--dsw-alias-scrollbar-hover-l2);
  position-area: none;
  top: max(12px, var(--dsh-frame-overlay-top, 12px));
  bottom: calc(anchor(top) + 8px);
  left: anchor(left);
  right: 12px;
  position-try-fallbacks: --dsh-bill-window, --dsh-bill-opposite, --dsh-bill-wide-opposite, --dsh-bill-tall, --dsh-bill-viewport;
  align-self: end;
  justify-self: start;
  height: fit-content;
  min-height: 0;
  margin: 0;
}
.dsh-bill-panel:focus { outline: none; }
.dsh-bill-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 16px;
  margin-bottom: 8px;
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
}
.dsh-bill-head-label { display: inline-flex; align-items: center; gap: 6px; min-width: 0; }
.dsh-bill-head-label svg { width: 14px; height: 14px; flex: none; }
.dsh-bill-total { font-variant-numeric: tabular-nums; white-space: nowrap; }
.dsh-bill-rule { margin-bottom: 10px; border-top: 0.5px solid var(--dsw-alias-border-l2); }
.dsh-bill-summary {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 6px 16px;
  margin: 0 0 12px;
  color: var(--dsw-alias-label-primary);
}
.dsh-bill-summary dt, .dsh-bill-summary dd { margin: 0; min-width: 0; }
.dsh-bill-summary dd {
  color: var(--dsw-alias-label-primary);
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.dsh-bill-status {
  margin: 0 0 10px;
  color: var(--dsw-alias-state-warn-primary);
  font-size: 0.92em;
  line-height: 1.5;
}
.dsh-bill-section-title {
  margin: 0 0 8px;
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
}
.dsh-bill-route { margin: 0 0 12px; }
.dsh-bill-route:last-of-type { margin-bottom: 0; }
.dsh-bill-route-head {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
}
.dsh-bill-route-name { overflow-wrap: anywhere; }
.dsh-bill-route-cost { font-variant-numeric: tabular-nums; white-space: nowrap; }
.dsh-bill-route-key {
  margin-top: 1px;
  color: var(--dsw-alias-label-primary);
  font-size: 0.92em;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.dsh-bill-period { margin-top: 8px; }
.dsh-bill-period-head {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 3px 6px;
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}
.dsh-bill-buckets { margin: 4px 0 0; padding: 0 6px; }
.dsh-bill-bucket {
  display: grid;
  grid-template-columns: minmax(84px, auto) minmax(0, 1fr) auto;
  column-gap: 12px;
  align-items: baseline;
  padding: 2px 0;
  color: var(--dsw-alias-label-primary);
}
.dsh-bill-bucket-name { min-width: 0; overflow-wrap: anywhere; }
.dsh-bill-bucket-calc {
  min-width: 0;
  color: var(--dsw-alias-label-primary);
  font-size: 0.92em;
  font-variant-numeric: tabular-nums;
  text-align: right;
  overflow-wrap: anywhere;
}
.dsh-bill-bucket-cost {
  color: var(--dsw-alias-label-primary);
  font-variant-numeric: tabular-nums;
  text-align: right;
  white-space: nowrap;
}
.dsh-bill-notes {
  color: var(--dsw-alias-label-primary);
  font-size: 0.92em;
  line-height: 1.5;
}
.dsh-bill-notes-title { color: var(--dsw-alias-label-primary); margin-bottom: 4px; }
.dsh-bill-notes ul { margin: 0; padding-left: 16px; }
.dsh-bill-notes li { margin: 2px 0; }
.dsh-bill-foot { margin-top: 8px; }
.dsh-bill-empty { margin: 4px 0 0; color: var(--dsw-alias-label-primary); }
.dsh-bill-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
.dsh-bill-ledger {
  position: fixed;
  z-index: 1200;
  box-sizing: border-box;
  width: min(420px, calc(100vw - 24px));
  padding: 16px;
  border: 0;
  border-radius: var(--dsw-radius-lg);
  background: var(--dsw-alias-bg-overlay);
  box-shadow: var(--dsw-elevation-prominent);
  color: var(--dsw-alias-label-primary);
  font-size: calc(var(--dsh-content-font-size-secondary, 13px) - 1px);
  line-height: calc(18px + var(--dsh-content-font-delta-secondary, 0px));
  max-height: calc(100dvh - 24px);
  overflow-x: hidden;
  overflow-y: auto;
  cursor: default;
}
.dsh-bill-ledger:focus { outline: none; }
.dsh-bill-ledger-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 16px;
  margin-bottom: 8px;
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
}
.dsh-bill-ledger-title { display: inline-flex; align-items: center; gap: 6px; min-width: 0; }
.dsh-bill-ledger-title svg { width: 14px; height: 14px; flex: none; }
.dsh-bill-ledger-label {
  display: block;
  margin: 0 0 6px;
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
}
.dsh-bill-ledger input {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  height: 30px;
  padding: 0 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-variant-numeric: tabular-nums;
}
.dsh-bill-ledger input:focus {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: -1px;
}
.dsh-bill-ledger input::placeholder { color: var(--dsw-alias-label-secondary); }
.dsh-bill-ledger input:disabled { opacity: 0.6; }
.dsh-bill-ledger-ds-row { margin-bottom: 0; }
.dsh-bill-ledger-hint {
  margin: 6px 0 0;
  color: var(--dsw-alias-label-primary);
  font-size: 0.92em;
  line-height: 1.5;
}
.dsh-bill-ledger-others-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin: 14px 0 8px;
}
.dsh-bill-ledger-others-head .dsh-bill-ledger-label { margin: 0; }
.dsh-bill-ledger-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 104px 30px;
  gap: 8px;
  align-items: center;
  margin-bottom: 8px;
}
.dsh-bill-ledger-empty {
  margin: 0 0 8px;
  color: var(--dsw-alias-label-primary);
  font-size: 0.92em;
  line-height: 1.5;
}
.dsh-bill-btn {
  box-sizing: border-box;
  height: 30px;
  padding: 0 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  white-space: nowrap;
  cursor: pointer;
}
.dsh-bill-btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.dsh-bill-btn:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: -1px;
}
.dsh-bill-btn:disabled { opacity: 0.6; cursor: default; }
.dsh-bill-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  padding: 0;
  font-size: 16px;
  line-height: 1;
}
.dsh-bill-ledger-error {
  margin: 8px 0 0;
  color: var(--dsw-alias-state-error-primary);
  font-size: 0.92em;
  line-height: 1.5;
}
.dsh-bill-ledger-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 14px;
}
@position-try --dsh-bill-window {
  position-area: none;
  top: max(12px, var(--dsh-frame-overlay-top, 12px));
  bottom: calc(anchor(top) + 8px);
  left: 12px;
  right: 12px;
  margin: 0;
  align-self: safe end;
  justify-self: safe end;
}
@position-try --dsh-bill-opposite { top: calc(anchor(bottom) + 8px); bottom: 12px; align-self: start; }
@position-try --dsh-bill-wide-opposite {
  top: calc(anchor(bottom) + 8px);
  bottom: 12px;
  left: 12px;
  right: 12px;
  align-self: start;
  justify-self: safe end;
}
@position-try --dsh-bill-tall {
  position-area: none;
  top: max(12px, var(--dsh-frame-overlay-top, 12px));
  bottom: 12px;
  left: anchor(left);
  right: 12px;
  margin: 0;
  align-self: safe start;
  justify-self: start;
}
@position-try --dsh-bill-viewport {
  position-area: none;
  inset: max(12px, var(--dsh-frame-overlay-top, 12px)) 12px 12px;
  margin: 0;
  align-self: safe start;
  justify-self: safe end;
}
`;
