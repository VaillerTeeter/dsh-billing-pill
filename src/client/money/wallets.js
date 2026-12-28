import { formatWalletAmount, sumDecimals } from './decimal.js';

const CURRENCY_SYMBOLS = new Map([
  ['CNY', '¥'],
  ['USD', '$'],
]);

/**
 * Return the display symbol for a wallet currency code.
 * @param {string} currency - Wallet currency code such as CNY or USD.
 * @returns {string} Currency symbol, or the currency code followed by a space when unknown.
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

/**
 * Add normal (top-up) and bonus wallets per currency for the caption row.
 * @param {object} balance - Account balance snapshot with top-up and bonus wallet lists.
 * @returns {Array<object>} Non-empty currency groups with BigInt totals and display text, sorted for captions.
 */
export function summarizeWallets(balance) {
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
    if (wallet && typeof wallet.currency === 'string') {
      groupOf(wallet.currency).recharge.push(wallet.balance);
    }
  }
  for (const wallet of Array.isArray(balance.bonusWallets) ? balance.bonusWallets : []) {
    if (wallet && typeof wallet.currency === 'string') {
      groupOf(wallet.currency).bonus.push(wallet.balance);
    }
  }
  const order = { CNY: 0, USD: 1 };
  return [...groups.values()]
    .map((group) => summarizeCurrency(group))
    .filter((item) => item.hasRechargeWallet || item.totalUnits !== 0n)
    .sort(
      (a, b) =>
        (order[a.currency] ?? 9) - (order[b.currency] ?? 9) || a.currency.localeCompare(b.currency),
    );
}
