import { formatWalletAmount, sumDecimals } from './decimal.js';

export function currencySymbol(currency) {
  return currency === 'CNY' ? '¥' : currency === 'USD' ? '$' : `${currency} `;
}

/** Add normal (top-up) and bonus wallets per currency for the caption row. */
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
