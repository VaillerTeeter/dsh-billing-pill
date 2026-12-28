import { formatWalletAmount, sumDecimals } from './decimal.js';

const CURRENCY_SYMBOLS = new Map([
  ['CNY', '¥'],
  ['USD', '$'],
]);

const CURRENCY_ORDER = new Map([
  ['CNY', 0],
  ['USD', 1],
]);

/**
Return the display symbol for a wallet currency code.
@param {string} currency - Wallet currency code such as CNY or USD.
@returns {string} Currency symbol, or the currency code followed by a space when unknown.
*/
export function currencySymbol(currency) {
  return CURRENCY_SYMBOLS.get(currency) ?? `${currency} `;
}

function summarizeCurrency(group) {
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
}

function groupForCurrency(groups, currency) {
  let group = groups.get(currency);
  if (group === undefined) {
    group = { currency, recharge: [], bonus: [] };
    groups.set(currency, group);
  }
  return group;
}

function collectWalletGroups(groups, wallets, selectList) {
  const walletList = Array.isArray(wallets) ? wallets : [];
  for (const wallet of walletList) {
    if (wallet && typeof wallet.currency === 'string') {
      selectList(groupForCurrency(groups, wallet.currency)).push(wallet.balance);
    }
  }
}

function compareCurrencyGroups(a, b) {
  return (
    (CURRENCY_ORDER.get(a.currency) ?? 9) - (CURRENCY_ORDER.get(b.currency) ?? 9) ||
    a.currency.localeCompare(b.currency)
  );
}

/**
Add normal (top-up) and bonus wallets per currency for the caption row.
@param {object} balance - Account balance snapshot with top-up and bonus wallet lists.
@returns {Array<object>} Non-empty currency groups with BigInt totals and display text, sorted for captions.
*/
export function summarizeWallets(balance) {
  const groups = new Map();
  collectWalletGroups(groups, balance.value, (group) => group.recharge);
  collectWalletGroups(groups, balance.bonusWallets, (group) => group.bonus);
  return groups
    .values()
    .map((group) => summarizeCurrency(group))
    .filter((item) => item.hasRechargeWallet || item.totalUnits !== 0n)
    .toArray()
    .toSorted(compareCurrencyGroups);
}
