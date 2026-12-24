/**
 * Browser half of the Session billing bundle.
 *
 * Adds a `cost` entry to `conversation.composer.dock`, beside the built-in
 * statistics pills. It reads the host's `sessionBilling` projection for the
 * current Session and rolls up client-visible `sessionBilling` summaries of
 * descendant subagent Sessions. No money is computed from raw events here.
 */
window.__ModuleLoader__.load({
  id: '@local/session-billing',
  factory(require) {
    const React = require('react');
    const ReactDOM = require('react-dom');
    const h = React.createElement;
    const { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } = React;

    const NS = 'sessionBilling';
    const PROJECTION = 'sessionBilling';
    const COST_UNIT = 1e8;

    const ZH = {
      title: '会话费用（估算）',
      main: '主会话',
      subagents: '子代理',
      subagentValue: '{count} 个 · ≈ {amount}',
      modelDetails: '模型明细（主会话 + 子代理合计）',
      periodOff: '空闲时段',
      periodPeak: '高峰时段',
      bucketUncachedInput: '未缓存输入',
      bucketCacheRead: '缓存命中输入',
      bucketCacheWrite: '缓存写入',
      bucketOutput: '输出',
      pending: '{count} 个子代理的费用仍在同步，当前合计暂未包含它们。',
      unpriced: '{tokens} tok 未定价，未计入费用',
      unpricedRoute: '不在官方 DeepSeek 价目表中，未计价',
      notesTitle: '说明',
      noteScope: '只统计主会话及其子代理的对话模型 token 用量；图片 token 已包含在输入 token 中。',
      notePeriod: '高峰：周一至周五 09:00–12:00、14:00–18:00（法定节假日除外）；周末、法定节假日全天空闲，空闲价为高峰的一半（北京时间）。',
      noteExcluded: '不含自动标题生成、服务端联网搜索的辅助模型 token，也不含 Search / Fetch API、文件解析 / OCR、语音等独立计费项。',
      noteActual: '按 DeepSeek 官方人民币价估算，按每次尝试的开始时间判定峰谷；实际扣费以官方账单为准。',
      noteRounding: '各分项金额分别四舍五入到 4 位小数，直接相加可能与合计相差末位；合计以未舍入值为准。',
      calendarNote: '节假日表覆盖至 {year} 年 · 时区为北京时间',
      ariaButton: '当前会话估算费用 {amount}，点击查看明细',
      ariaButtonPending: '当前会话估算费用 {amount}，还有子代理费用加载中，点击查看明细',
      ariaButtonPartial: '当前会话估算费用 {amount}，部分用量未定价，点击查看明细',
      ariaButtonUnpriced: '当前会话有未定价用量，无法估算费用，点击查看明细',
      unpricedNotice: '另有 {tokens} tok 未定价，未计入上方合计。',
      pillUnpriced: '未计价',
      balanceLabel: '余额',
      balanceLoading: '余额 读取中…',
      balanceUnavailable: '余额 暂不可用',
      balanceTooltipScope: '剩余余额（充值余额 + 赠金余额）',
      balanceRecharge: '充值余额',
      balanceBonus: '赠金余额',
      balanceTotal: '合计',
      balanceUpdated: '更新于 {time}',
      balanceTitle: '{scope}\n{rows}',
      spentLabel: '总花费',
      spentTooltipScope: '总花费（DeepSeek 已花费 + 其他条目）',
      spentClickHint: '点击“总花费”查看或编辑明细',
      ledgerTitle: '总花费明细',
      ledgerTotal: '合计',
      ledgerDeepseek: 'DeepSeek 已花费',
      ledgerDeepseekHint: '填入官网最新的“累计消费”；保存后余额每下降仍会自动累加。',
      ledgerOthers: '其他条目',
      ledgerEmptyOthers: '还没有其他条目。',
      ledgerAdd: '添加其他条目',
      ledgerNamePlaceholder: '名称，例如 Copilot',
      ledgerAmountPlaceholder: '金额（元）',
      ledgerDelete: '删除条目',
      ledgerCancel: '取消',
      ledgerSave: '保存',
      ledgerSaving: '保存中…',
      ledgerErrorName: '请给每个条目填写名称（最多 60 个字）。',
      ledgerErrorAmount: '金额请填写非负数字，最多 8 位小数。',
      ledgerErrorBalance: '余额刷新失败，DeepSeek 已花费尚未校准，请稍后重试。',
      ledgerErrorSave: '保存失败，请重试。',
      ledgerAriaOpen: '总花费 {amount}，点击查看或编辑明细',
      ledgerNameField: '名称',
      ledgerAmountField: '金额',
      ledgerDeepseekField: 'DeepSeek 官网累计已花费',
      empty: '暂无已结算的模型用量',
      subagentEmpty: '0 个',
    };

    const EN = {
      title: 'Session cost (estimated)',
      main: 'Main Session',
      subagents: 'Subagents',
      subagentValue: '{count} · ≈ {amount}',
      modelDetails: 'Model breakdown (main + subagents)',
      periodOff: 'Off-peak',
      periodPeak: 'Peak',
      bucketUncachedInput: 'Uncached input',
      bucketCacheRead: 'Cache-hit input',
      bucketCacheWrite: 'Cache write',
      bucketOutput: 'Output',
      pending: 'Cost for {count} subagent(s) is still syncing and is not included yet.',
      unpriced: '{tokens} tok unpriced, not included in cost',
      unpricedRoute: 'Not in the official DeepSeek price table; not priced',
      notesTitle: 'Notes',
      noteScope: 'Conversation-model tokens of the main Session and its subagents only; image tokens are already included in input tokens.',
      notePeriod: 'Peak: Monday–Friday 09:00–12:00 and 14:00–18:00 Beijing time, excluding statutory holidays. Weekends and statutory holidays are off-peak all day; off-peak is half the peak price.',
      noteExcluded: 'Excludes auxiliary model tokens for automatic titles and server-side web search, and separate charges for Search / Fetch API, file parsing / OCR, and speech.',
      noteActual: 'Estimated with DeepSeek official CNY list prices by each attempt start time; the official bill is authoritative.',
      noteRounding: 'Each line is rounded to 4 decimal places, so lines may not add up to the total in the last digit; the total uses unrounded values.',
      calendarNote: 'Holiday calendar through {year} · Beijing time',
      ariaButton: 'Estimated cost of this Session {amount}; open details',
      ariaButtonPending: 'Estimated cost of this Session {amount}; some subagent costs are still loading; open details',
      ariaButtonPartial: 'Estimated cost of this Session {amount}; some usage is unpriced; open details',
      ariaButtonUnpriced: 'This Session has unpriced usage; cost cannot be estimated; open details',
      unpricedNotice: '{tokens} more tok are unpriced and not included in the total above.',
      pillUnpriced: 'Unpriced',
      balanceLabel: 'Balance',
      balanceLoading: 'Balance loading…',
      balanceUnavailable: 'Balance unavailable',
      balanceTooltipScope: 'Remaining balance (top-up + granted)',
      balanceRecharge: 'Top-up balance',
      balanceBonus: 'Granted balance',
      balanceTotal: 'Total',
      balanceUpdated: 'Updated at {time}',
      balanceTitle: '{scope}\n{rows}',
      spentLabel: 'Total spent',
      spentTooltipScope: 'Total spent (DeepSeek spend + other entries)',
      spentClickHint: 'Click “Total spent” to view or edit the breakdown',
      ledgerTitle: 'Total spent breakdown',
      ledgerTotal: 'Total',
      ledgerDeepseek: 'DeepSeek spent',
      ledgerDeepseekHint: 'Enter the latest official “total consumed”. After saving, further balance decreases keep accumulating automatically.',
      ledgerOthers: 'Other entries',
      ledgerEmptyOthers: 'No other entries yet.',
      ledgerAdd: 'Add another entry',
      ledgerNamePlaceholder: 'Name, e.g. Copilot',
      ledgerAmountPlaceholder: 'Amount (CNY)',
      ledgerDelete: 'Delete entry',
      ledgerCancel: 'Cancel',
      ledgerSave: 'Save',
      ledgerSaving: 'Saving…',
      ledgerErrorName: 'Give every entry a name (up to 60 characters).',
      ledgerErrorAmount: 'Enter a non-negative amount with at most 8 decimal places.',
      ledgerErrorBalance: 'Could not refresh the balance; DeepSeek spend was not recalibrated. Please try again.',
      ledgerErrorSave: 'Save failed. Please try again.',
      ledgerAriaOpen: 'Total spent {amount}; open to view or edit the breakdown',
      ledgerNameField: 'Name',
      ledgerAmountField: 'Amount',
      ledgerDeepseekField: 'DeepSeek official cumulative spend',
      empty: 'No settled model usage yet',
      subagentEmpty: '0',
    };

    // Display rates per million tokens, matching the host table. Only used to
    // render the calculation text; all amounts come from the host projection.
    const RATE_TEXT = {
      'deepseek-flash': {
        off: { uncachedInput: '¥1', cacheRead: '¥0.02', cacheWrite: '¥0', output: '¥4' },
        peak: { uncachedInput: '¥2', cacheRead: '¥0.04', cacheWrite: '¥0', output: '¥8' },
      },
      'deepseek-v4-pro': {
        off: { uncachedInput: '¥4.5', cacheRead: '¥0.15', cacheWrite: '¥0', output: '¥13.5' },
        peak: { uncachedInput: '¥9', cacheRead: '¥0.3', cacheWrite: '¥0', output: '¥27' },
      },
    };
    const BUCKETS = [
      ['uncachedInput', 'bucketUncachedInput'],
      ['cacheRead', 'bucketCacheRead'],
      ['cacheWrite', 'bucketCacheWrite'],
      ['output', 'bucketOutput'],
    ];
    const PERIODS = [
      ['off', 'periodOff'],
      ['peak', 'periodPeak'],
    ];

    const CSS = `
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

    function installStyles() {
      const style = document.createElement('style');
      style.setAttribute('data-dsh-plugin', 'session-billing');
      style.textContent = CSS;
      document.head.appendChild(style);
      return () => style.remove();
    }

    function CoinIcon() {
      return h('svg', {
        viewBox: '0 0 16 16', width: 14, height: 14, fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.25, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true, focusable: 'false',
      },
        h('circle', { cx: 8, cy: 8, r: 6.1 }),
        h('path', { d: 'M5.3 4.7 8 7.6l2.7-2.9 M8 7.6v4.3 M5.8 8.6h4.4 M5.8 10.3h4.4' }),
      );
    }

    function formatTokens(value) {
      return Number(value || 0).toLocaleString('en-US');
    }

    function formatCost(units, digits = 4) {
      const value = Number(units || 0) / COST_UNIT;
      if (value > 0 && value < 0.00005) return '< ¥0.0001';
      return `¥${value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
    }

    function formatPill(units) {
      const value = Number(units || 0) / COST_UNIT;
      if (value === 0) return '¥0.00';
      if (value < 0.005) return '<¥0.01';
      return `¥${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }

    function isBillingView(value) {
      return value !== null && typeof value === 'object'
        && typeof value.totalUnits === 'number' && typeof value.totalTokens === 'number'
        && Array.isArray(value.routes);
    }

    /** All descendant subagent Session ids of `rootId`, using Session-list rows and the parent's catalog. */
    function collectSubagentIds(rootId, byId, catalog) {
      const childrenByParent = new Map();
      if (byId && typeof byId === 'object') {
        for (const row of Object.values(byId)) {
          if (!row || typeof row.id !== 'string' || typeof row.parentId !== 'string') continue;
          if (row.origin !== 'subagent') continue;
          let bucket = childrenByParent.get(row.parentId);
          if (bucket === undefined) { bucket = []; childrenByParent.set(row.parentId, bucket); }
          if (!bucket.includes(row.id)) bucket.push(row.id);
        }
      }
      if (Array.isArray(catalog)) {
        let bucket = childrenByParent.get(rootId);
        if (bucket === undefined) { bucket = []; childrenByParent.set(rootId, bucket); }
        for (const entry of catalog) {
          if (entry && typeof entry.id === 'string' && !bucket.includes(entry.id)) bucket.push(entry.id);
        }
      }
      const visited = new Set([rootId]);
      const result = [];
      const queue = [rootId];
      for (let head = 0; head < queue.length; head += 1) {
        const parent = queue[head];
        const children = childrenByParent.get(parent) || [];
        for (const childId of children) {
          if (visited.has(childId)) continue;
          visited.add(childId);
          result.push(childId);
          queue.push(childId);
        }
      }
      return result;
    }

    /** Prefer the opened Session's live projections, then the list row's summary block. */
    function billingViewOf(sessionsState, sessionId) {
      const opened = sessionsState?.projectionsBySession?.[sessionId]?.values?.[PROJECTION];
      if (isBillingView(opened)) return opened;
      const summary = sessionsState?.byId?.[sessionId]?.projectionValues?.[PROJECTION];
      return isBillingView(summary) ? summary : undefined;
    }

    function emptyBucket() {
      return { tokens: 0, units: 0 };
    }

    function emptyPeriod() {
      return {
        tokens: { uncachedInput: 0, cacheRead: 0, cacheWrite: 0, output: 0 },
        units: { uncachedInput: 0, cacheRead: 0, cacheWrite: 0, output: 0 },
        totalUnits: 0,
        totalTokens: 0,
      };
    }

    /** Sum route breakdowns from the main Session and its subagent Sessions by route. */
    function combineRoutes(views) {
      const combined = new Map();
      for (const view of views) {
        for (const route of view.routes) {
          let target = combined.get(route.routeKey);
          if (target === undefined) {
            target = {
              routeKey: route.routeKey,
              provider: route.provider,
              model: route.model,
              priced: route.priced,
              label: route.label,
              priceModel: route.priceModel,
              totalUnits: 0,
              totalTokens: 0,
              periods: { off: emptyPeriod(), peak: emptyPeriod() },
            };
            combined.set(route.routeKey, target);
          }
          target.totalUnits += route.totalUnits || 0;
          target.totalTokens += route.totalTokens || 0;
          for (const [periodKey] of PERIODS) {
            const source = route.periods?.[periodKey];
            if (!source) continue;
            const dest = target.periods[periodKey];
            dest.totalUnits += source.totalUnits || 0;
            dest.totalTokens += source.totalTokens || 0;
            for (const [bucket] of BUCKETS) {
              dest.tokens[bucket] += source.tokens?.[bucket] || 0;
              dest.units[bucket] += source.bucketUnits?.[bucket] || 0;
            }
          }
        }
      }
      return Array.from(combined.values());
    }

    function useBillDialog() {
      const [open, setOpen] = useState(false);
      const rootRef = useRef(null);
      const panelRef = useRef(null);
      const id = useId().replace(/[^\w-]/g, '');
      const anchorName = `--dsh-bill-${id}`;
      const panelId = `dsh-bill-dialog-${id}`;
      useEffect(() => {
        if (!open) return undefined;
        const dismissOutside = (event) => {
          const target = event.target;
          if (rootRef.current && rootRef.current.contains(target)) return;
          if (panelRef.current && panelRef.current.contains(target)) return;
          setOpen(false);
        };
        const onKeyDown = (event) => {
          if (event.key !== 'Escape') return;
          setOpen(false);
          const trigger = rootRef.current?.querySelector('button');
          if (trigger && typeof trigger.focus === 'function') trigger.focus();
        };
        document.addEventListener('pointerdown', dismissOutside, true);
        document.addEventListener('click', dismissOutside, true);
        document.addEventListener('keydown', onKeyDown, true);
        return () => {
          document.removeEventListener('pointerdown', dismissOutside, true);
          document.removeEventListener('click', dismissOutside, true);
          document.removeEventListener('keydown', onKeyDown, true);
        };
      }, [open]);
      useEffect(() => {
        if (!open) return;
        panelRef.current?.focus();
      }, [open]);
      const toggle = useCallback(() => setOpen(value => !value), []);
      return { open, toggle, rootRef, panelRef, anchorName, panelId };
    }

    function BucketRow({ bucket, label, tokens, units, rateText, t }) {
      if (!tokens) return null;
      const cost = formatCost(units);
      return h('div', { className: 'dsh-bill-bucket', 'data-bucket': bucket },
        h('span', { className: 'dsh-bill-bucket-name' }, t(label)),
        h('span', { className: 'dsh-bill-bucket-calc' },
          `${formatTokens(tokens)} tok × ${rateText || '—'}/M`),
        rateText === undefined
          ? h('span', { className: 'dsh-bill-bucket-cost' }, '—')
          : h('span', { className: 'dsh-bill-bucket-cost' }, `= ${cost}`),
      );
    }

    function RouteBlock({ route, t }) {
      const heading = route.label || route.routeKey;
      const routeCost = route.priced ? `≈ ${formatCost(route.totalUnits)}` : t('unpriced', { tokens: formatTokens(route.totalTokens) });
      const periods = [];
      for (const [periodKey, periodLabel] of PERIODS) {
        const period = route.periods[periodKey];
        if (!period || period.totalTokens === 0) continue;
        periods.push(h('div', { className: 'dsh-bill-period', key: periodKey, 'data-period': periodKey },
          h('div', { className: 'dsh-bill-period-head' },
            h('span', null, t(periodLabel)),
            route.priced ? h('span', null, `≈ ${formatCost(period.totalUnits)}`) : null,
          ),
          h('div', { className: 'dsh-bill-buckets' },
            BUCKETS.map(([bucket, labelKey]) => h(BucketRow, {
              key: bucket,
              bucket,
              label: labelKey,
              tokens: period.tokens[bucket],
              units: period.units[bucket],
              rateText: route.priced && route.priceModel
                ? RATE_TEXT[route.priceModel]?.[periodKey]?.[bucket]
                : undefined,
              t,
            })),
          ),
        ));
      }
      return h('section', { className: 'dsh-bill-route', 'data-route': route.routeKey },
        h('div', { className: 'dsh-bill-route-head' },
          h('span', { className: 'dsh-bill-route-name' }, heading),
          h('span', { className: 'dsh-bill-route-cost' }, routeCost),
        ),
        h('div', { className: 'dsh-bill-route-key' }, `${route.provider} / ${route.model}`),
        route.priced ? periods : h('p', { className: 'dsh-bill-empty' }, t('unpricedRoute')),
      );
    }

    function CostDialog({ anchorName, panelRef, panelId, totalUnits, unpricedTokens, mainUnits, subUnits, subagentCount, pendingCount, routes, calendarYear, t }) {
      const caveatMark = pendingCount > 0 || unpricedTokens > 0 ? '*' : '';
      return ReactDOM.createPortal(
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

    function SessionCostPill({ useProjection, useSessions, sessionId, sessionsService, balanceRuntime, t }) {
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

      return h(React.Fragment, null,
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

    // ---------------------------------------------------------------------
    // Remaining account balance in the Windows caption row.
    // The caption menubar is owned by the Desktop preload (outside the React
    // tree and without a Slot), so the balance is a small portal appended to
    // that menubar immediately after its last button (the "Edit" / "编辑"
    // item). It stays aria-hidden visually inside the preload's shadow root
    // and exposes a status text in the light DOM for assistive technology.
    // ---------------------------------------------------------------------

    const TITLEBAR_BALANCE_STYLE = {
      display: 'inline-flex',
      alignItems: 'center',
      boxSizing: 'border-box',
      height: '28px',
      padding: '0 10px',
      gap: '12px',
      color: 'var(--dsw-alias-label-secondary)',
      font: 'inherit',
      fontSize: '14px',
      fontVariantNumeric: 'tabular-nums',
      whiteSpace: 'nowrap',
      userSelect: 'none',
      cursor: 'default',
      WebkitAppRegion: 'no-drag',
    };
    const TITLEBAR_SPENT_BUTTON_CSS = `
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
    const BALANCE_POLL_VISIBLE_MS = 4000;
    const BALANCE_POLL_HIDDEN_MS = 60000;
    const BALANCE_REFRESH_SOON_MS = 1500;
    const BALANCE_BACKOFF_MAX_MS = 60000;

    function parseDecimal(value) {
      if (typeof value !== 'string') return null;
      const text = value.trim();
      if (!/^-?\d+(?:\.\d+)?$/.test(text)) return null;
      const negative = text.startsWith('-');
      const unsigned = negative ? text.slice(1) : text;
      const dot = unsigned.indexOf('.');
      const whole = dot < 0 ? unsigned : unsigned.slice(0, dot);
      const fraction = dot < 0 ? '' : unsigned.slice(dot + 1);
      let units = BigInt(whole + fraction);
      if (negative) units = -units;
      return { units, scale: fraction.length };
    }

    function sumDecimals(values) {
      const parsed = [];
      for (const value of values) {
        const decimal = parseDecimal(value);
        if (decimal !== null) parsed.push(decimal);
      }
      if (parsed.length === 0) return { units: 0n, scale: 0 };
      const scale = Math.max(...parsed.map(item => item.scale));
      let units = 0n;
      for (const item of parsed) units += item.units * (10n ** BigInt(scale - item.scale));
      return { units, scale };
    }

    function alignedUnits(decimal, scale) {
      return decimal.units * (10n ** BigInt(scale - decimal.scale));
    }

    function compareDecimals(left, right) {
      const scale = Math.max(left.scale, right.scale);
      const a = alignedUnits(left, scale);
      const b = alignedUnits(right, scale);
      return a === b ? 0 : a < b ? -1 : 1;
    }

    function subtractDecimals(left, right) {
      const scale = Math.max(left.scale, right.scale);
      return { units: alignedUnits(left, scale) - alignedUnits(right, scale), scale };
    }

    function addDecimals(left, right) {
      const scale = Math.max(left.scale, right.scale);
      return { units: alignedUnits(left, scale) + alignedUnits(right, scale), scale };
    }

    /** Truncate toward zero to `digits` decimal places and add digit grouping. */
    function decimalToFixed(decimal, digits) {
      let scaled;
      if (decimal.scale > digits) scaled = decimal.units / (10n ** BigInt(decimal.scale - digits));
      else scaled = decimal.units * (10n ** BigInt(digits - decimal.scale));
      const negative = scaled < 0n;
      const absolute = negative ? -scaled : scaled;
      const base = 10n ** BigInt(digits);
      const whole = absolute / base;
      const fraction = (absolute % base).toString().padStart(digits, '0');
      const grouped = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      return `${negative ? '-' : ''}${grouped}.${fraction}`;
    }

    function formatWalletAmount(decimal, symbol) {
      if (decimal.units === 0n) return `${symbol}0.00`;
      if (decimal.units > 0n && decimal.units * 100n < 10n ** BigInt(decimal.scale)) return `<${symbol}0.01`;
      return `${symbol}${decimalToFixed(decimal, 2)}`;
    }

    /** Plain editable number (no currency symbol or grouping), e.g. 1234.50 → "1234.5". */
    function decimalToPlainString(decimal) {
      const negative = decimal.units < 0n;
      const absolute = negative ? -decimal.units : decimal.units;
      const digits = absolute.toString().padStart(decimal.scale + 1, '0');
      const whole = decimal.scale === 0 ? digits : digits.slice(0, -decimal.scale);
      const fraction = decimal.scale === 0 ? '' : digits.slice(-decimal.scale).replace(/0+$/, '');
      return `${negative ? '-' : ''}${whole}${fraction === '' ? '' : `.${fraction}`}`;
    }

    /** Parse a user-typed non-negative CNY amount (commas and spaces ignored, max 8 decimals). */
    function parseUserAmount(value) {
      if (typeof value !== 'string') return null;
      const normalized = value.trim().replace(/[,\s，]/g, '');
      if (!/^\d+(?:\.\d{1,8})?$/.test(normalized)) return null;
      const dot = normalized.indexOf('.');
      const whole = dot < 0 ? normalized : normalized.slice(0, dot);
      const fraction = dot < 0 ? '' : normalized.slice(dot + 1);
      try {
        return { units: BigInt(whole + fraction), scale: fraction.length };
      } catch (_error) {
        return null;
      }
    }

    function currencySymbol(currency) {
      return currency === 'CNY' ? '¥' : currency === 'USD' ? '$' : `${currency} `;
    }

    /** Add normal (top-up) and bonus wallets per currency for the caption row. */
    function summarizeWallets(balance) {
      const groups = new Map();
      const groupOf = (currency) => {
        let group = groups.get(currency);
        if (group === undefined) {
          group = { currency, recharge: [], bonus: [] };
          groups.set(currency, group);
        }
        return group;
      };
      for (const wallet of Array.isArray(balance.value) ? balance.value : []) {
        if (wallet && typeof wallet.currency === 'string') groupOf(wallet.currency).recharge.push(wallet.balance);
      }
      for (const wallet of Array.isArray(balance.bonusWallets) ? balance.bonusWallets : []) {
        if (wallet && typeof wallet.currency === 'string') groupOf(wallet.currency).bonus.push(wallet.balance);
      }
      const order = { CNY: 0, USD: 1 };
      return Array.from(groups.values())
        .map((group) => {
          const recharge = sumDecimals(group.recharge);
          const bonus = sumDecimals(group.bonus);
          const total = sumDecimals([...group.recharge, ...group.bonus]);
          const symbol = currencySymbol(group.currency);
          return {
            currency: group.currency,
            symbol,
            hasRechargeWallet: group.recharge.length > 0,
            totalDecimal: total,
            totalUnits: total.units,
            totalText: formatWalletAmount(total, symbol),
            rechargeText: formatWalletAmount(recharge, symbol),
            bonusText: formatWalletAmount(bonus, symbol),
          };
        })
        .filter(item => item.hasRechargeWallet || item.totalUnits !== 0n)
        .sort((a, b) => (order[a.currency] ?? 9) - (order[b.currency] ?? 9) || a.currency.localeCompare(b.currency));
    }

    // Local, per-browser-origin tracker. Each refresh compares the raw wallet
    // totals with the previous observation: only a decrease becomes spend;
    // an increase (top-up / new grant) resets the comparison baseline without
    // changing the accumulated total. Raw decimal strings are stored so the
    // accumulation does not inherit the display's two-decimal rounding.
    const BALANCE_TRACKER_KEY = 'dsh-session-billing:balance-tracker:v1';

    function serializeDecimal(decimal) {
      return { units: decimal.units.toString(), scale: decimal.scale };
    }

    function reviveDecimal(value) {
      if (value === null || typeof value !== 'object') return null;
      if (typeof value.units !== 'string' || !/^-?\d+$/.test(value.units)) return null;
      if (!Number.isInteger(value.scale) || value.scale < 0 || value.scale > 18) return null;
      try {
        return { units: BigInt(value.units), scale: value.scale };
      } catch (_error) {
        return null;
      }
    }

    function readBalanceTracker() {
      const tracker = new Map();
      try {
        const raw = window.localStorage.getItem(BALANCE_TRACKER_KEY);
        if (raw === null) return tracker;
        const parsed = JSON.parse(raw);
        if (parsed === null || typeof parsed !== 'object' || parsed.version !== 1) return tracker;
        if (parsed.currencies === null || typeof parsed.currencies !== 'object') return tracker;
        for (const [currency, entry] of Object.entries(parsed.currencies)) {
          if (entry === null || typeof entry !== 'object') continue;
          const spent = reviveDecimal(entry.spent);
          const last = reviveDecimal(entry.last);
          if (spent !== null && last !== null) tracker.set(currency, { spent, last });
        }
      } catch (_error) {
        // Storage can be disabled or corrupted; tracking still works in memory.
      }
      return tracker;
    }

    function writeBalanceTracker(tracker) {
      try {
        const currencies = {};
        for (const [currency, entry] of tracker) {
          currencies[currency] = { spent: serializeDecimal(entry.spent), last: serializeDecimal(entry.last) };
        }
        window.localStorage.setItem(BALANCE_TRACKER_KEY, JSON.stringify({ version: 1, currencies }));
      } catch (_error) {
        // Keep the in-memory total if persistence is unavailable.
      }
    }

    // Manual ledger: a CNY DeepSeek calibration offset plus arbitrary
    // "name + amount" entries (all CNY). The displayed DeepSeek spend stays
    // autoSpent + offset, so future balance decreases keep accumulating on
    // top of a value copied from the official website.
    const SPENT_LEDGER_KEY = 'dsh-session-billing:spent-ledger:v1';
    let ledgerIdCounter = 0;

    function makeLedgerId() {
      ledgerIdCounter += 1;
      return `ledger-${Date.now().toString(36)}-${ledgerIdCounter}-${Math.random().toString(36).slice(2, 7)}`;
    }

    function readSpentLedger() {
      const ledger = { offsets: new Map(), items: [] };
      try {
        const raw = window.localStorage.getItem(SPENT_LEDGER_KEY);
        if (raw === null) return ledger;
        const parsed = JSON.parse(raw);
        if (parsed === null || typeof parsed !== 'object' || parsed.version !== 1) return ledger;
        if (parsed.offsets !== null && typeof parsed.offsets === 'object') {
          for (const [currency, value] of Object.entries(parsed.offsets)) {
            const offset = reviveDecimal(value);
            if (offset !== null) ledger.offsets.set(currency, offset);
          }
        }
        if (Array.isArray(parsed.items)) {
          for (const entry of parsed.items) {
            if (entry === null || typeof entry !== 'object') continue;
            if (typeof entry.id !== 'string' || typeof entry.name !== 'string') continue;
            const name = entry.name.trim();
            if (name === '' || name.length > 60) continue;
            const amount = reviveDecimal(entry.amount);
            if (amount === null || amount.units < 0n) continue;
            ledger.items.push({ id: entry.id, name, amount });
          }
        }
      } catch (_error) {
        // Corrupt or unavailable storage starts from an empty ledger.
      }
      return ledger;
    }

    function writeSpentLedger(ledger) {
      try {
        const offsets = {};
        for (const [currency, offset] of ledger.offsets) offsets[currency] = serializeDecimal(offset);
        const items = ledger.items.map(item => ({
          id: item.id,
          name: item.name,
          amount: serializeDecimal(item.amount),
        }));
        window.localStorage.setItem(SPENT_LEDGER_KEY, JSON.stringify({ version: 1, offsets, items }));
      } catch (_error) {
        // Keep the in-memory ledger if persistence is unavailable.
      }
    }

    /** Single owner for the balance snapshot; the caption row and status seat share it. */
    function createBalanceRuntime(ctx) {
      let snapshot = { status: 'loading', currencies: [], fetchedAt: 0, stale: false };
      const listeners = new Set();
      let inflight;
      let failures = 0;
      let soonTimer = null;
      const tracker = readBalanceTracker();
      const ledger = readSpentLedger();
      const emit = () => {
        for (const listener of listeners) listener();
      };
      const zero = () => ({ units: 0n, scale: 0 });
      const manualSpent = () => ledger.items.reduce((sum, item) => addDecimals(sum, item.amount), zero());
      const decorate = (currencies) => {
        const manual = manualSpent();
        for (const item of currencies) {
          const tracked = tracker.get(item.currency);
          const autoSpent = tracked === undefined ? zero() : tracked.spent;
          const offset = ledger.offsets.get(item.currency);
          const deepseekSpent = addDecimals(autoSpent, offset === undefined ? zero() : offset);
          const other = item.currency === 'CNY' ? manual : zero();
          const totalSpent = addDecimals(deepseekSpent, other);
          item.deepseekSpentDecimal = deepseekSpent;
          item.deepseekSpentText = formatWalletAmount(deepseekSpent, item.symbol);
          item.manualSpentDecimal = other;
          item.manualSpentText = formatWalletAmount(other, item.symbol);
          item.spentDecimal = totalSpent;
          item.spentText = formatWalletAmount(totalSpent, item.symbol);
        }
      };
      const publishLedger = () => {
        if (snapshot.status !== 'ready') return;
        const currencies = snapshot.currencies.map(item => ({ ...item }));
        decorate(currencies);
        snapshot = { ...snapshot, currencies };
        emit();
      };
      const refresh = () => {
        if (inflight !== undefined) return inflight;
        inflight = (async () => {
          try {
            const metadata = ctx.accountUi.clientMetadata(ctx.locale.getSnapshot().active);
            const result = await ctx.remote.account.getBalance(metadata);
            if (!result.ok) throw new Error('account balance request failed');
            const value = result.value;
            if (value === null) {
              failures = 0;
              snapshot = { status: 'signed-out', currencies: [], fetchedAt: 0, stale: false };
            } else if (value.status !== 'ready') {
              failures += 1;
              snapshot = snapshot.status === 'ready'
                ? { ...snapshot, stale: true }
                : { status: 'error', currencies: [], fetchedAt: 0, stale: false };
            } else {
              failures = 0;
              const currencies = summarizeWallets(value);
              for (const item of currencies) {
                const previous = tracker.get(item.currency);
                if (previous === undefined) {
                  tracker.set(item.currency, { spent: { units: 0n, scale: 0 }, last: item.totalDecimal });
                } else {
                  if (compareDecimals(item.totalDecimal, previous.last) < 0) {
                    previous.spent = addDecimals(previous.spent, subtractDecimals(previous.last, item.totalDecimal));
                  }
                  previous.last = item.totalDecimal;
                }
              }
              writeBalanceTracker(tracker);
              decorate(currencies);
              snapshot = currencies.length === 0
                ? { status: 'signed-out', currencies: [], fetchedAt: 0, stale: false }
                : { status: 'ready', currencies, fetchedAt: Date.now(), stale: false };
            }
          } catch (_error) {
            failures += 1;
            snapshot = snapshot.status === 'ready'
              ? { ...snapshot, stale: true }
              : { status: 'error', currencies: [], fetchedAt: 0, stale: false };
          } finally {
            inflight = undefined;
            emit();
          }
        })();
        return inflight;
      };
      const subscribe = (listener) => {
        listeners.add(listener);
        return () => { listeners.delete(listener); };
      };
      /** Debounced follow-up after a settled model call; replaces a pending short timer. */
      const refreshSoon = (delay = BALANCE_REFRESH_SOON_MS) => {
        if (soonTimer !== null) clearTimeout(soonTimer);
        soonTimer = setTimeout(() => {
          soonTimer = null;
          void refresh();
        }, Math.max(0, delay));
      };
      /** Next regular poll delay: 4s while visible, 60s hidden, capped exponential backoff on failures. */
      const pollDelay = (visibilityState) => {
        if (visibilityState !== 'visible') return BALANCE_POLL_HIDDEN_MS;
        return Math.min(BALANCE_BACKOFF_MAX_MS, BALANCE_POLL_VISIBLE_MS * (2 ** Math.min(failures, 4)));
      };
      const dispose = () => {
        if (soonTimer !== null) {
          clearTimeout(soonTimer);
          soonTimer = null;
        }
      };
      const getLedgerItems = () => ledger.items.map(item => ({
        id: item.id,
        name: item.name,
        amount: { units: item.amount.units, scale: item.amount.scale },
      }));
      /**
       * Save the manual CNY ledger. A non-null DeepSeek total is an explicit
       * recalibration: read a fresh balance first, then set the offset so that
       * DeepSeek spend equals the supplied total at that moment. Future balance
       * decreases still add to autoSpent and therefore to DeepSeek spend.
       */
      const saveLedger = async (deepseekTotal, items) => {
        if (deepseekTotal !== null) {
          const cny = snapshot.status === 'ready'
            ? snapshot.currencies.find(item => item.currency === 'CNY')
            : undefined;
          const current = cny === undefined ? zero() : cny.deepseekSpentDecimal;
          if (compareDecimals(deepseekTotal, current) !== 0) {
            await refresh();
            if (snapshot.status !== 'ready' || snapshot.stale) {
              return { ok: false, reason: 'balance-unavailable' };
            }
            const tracked = tracker.get('CNY');
            const autoSpent = tracked === undefined ? zero() : tracked.spent;
            ledger.offsets.set('CNY', subtractDecimals(deepseekTotal, autoSpent));
          }
        }
        ledger.items = items.map(item => ({
          id: item.id,
          name: item.name.trim(),
          amount: { units: item.amount.units, scale: item.amount.scale },
        }));
        writeSpentLedger(ledger);
        publishLedger();
        return { ok: true };
      };
      return {
        refresh, refreshSoon, pollDelay, dispose, subscribe,
        getSnapshot: () => snapshot,
        getLedgerItems,
        saveLedger,
      };
    }

    function titlebarBalanceSlot() {
      const host = document.querySelector('[data-windows-menu]');
      const shadow = host && host.shadowRoot;
      const bar = shadow ? shadow.querySelector('[role="menubar"]') : null;
      if (!shadow || !bar) return null;
      let target = shadow.querySelector('[data-dsh-billing-balance]');
      if (target !== null) {
        target.removeAttribute('aria-hidden');
        if (target.parentNode !== shadow) shadow.append(target);
        return target;
      }
      target = document.createElement('span');
      target.setAttribute('data-dsh-billing-balance', '');
      shadow.append(target);
      return target;
    }

    function LedgerDialog({ t, balanceRuntime, anchor, triggerRef, onClose }) {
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
      return ReactDOM.createPortal(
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

    function TitlebarBalance({ t, balanceRuntime }) {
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
        visual = h(React.Fragment, null,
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

      return h(React.Fragment, null,
        visual === null ? null : ReactDOM.createPortal(visual, target),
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

    return {
      inject: ['slots', 'locale', 'sessions', 'remote', 'remote.account', 'accountUi'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh: ZH, en: EN }), 'session-billing: copy');
        ctx.effect(() => installStyles(), 'session-billing: styles');
        const balanceRuntime = createBalanceRuntime(ctx);
        ctx.effect(() => () => { balanceRuntime.dispose(); }, 'session-billing: balance runtime');
        ctx.effect(() => ctx.on('account-ui/change', () => { void balanceRuntime.refresh(); }), 'session-billing: account refresh');
        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock',
          id: 'cost',
          order: 2,
          locale: NS,
          inject: () => ({ sessionsService: ctx.sessions, balanceRuntime }),
        }, SessionCostPill));
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'session-billing-balance',
          order: 20,
          locale: NS,
          inject: () => ({ balanceRuntime }),
        }, TitlebarBalance));
      },
    };
  },
});
