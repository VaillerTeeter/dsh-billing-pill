import { NS } from './constants.js';
import { EN, ZH } from './i18n/index.js';
import { createBalanceRuntime } from './state/balance-runtime.js';
import { installStyles } from './styles/install-styles.js';
import { SessionCostPill } from './ui/cost/sessionCostPill.js';
import { TitlebarBalance } from './ui/titlebar/titlebarBalance.js';

/** Client plugin API returned from the DSH loader factory. */
export const inject = ['slots', 'locale', 'sessions', 'remote', 'remote.account', 'accountUi'];

function disposeBalanceRuntime(balanceRuntime) {
  return () => {
    balanceRuntime.dispose();
  };
}

export function apply(ctx) {
  ctx.effect(() => ctx.locale.register(NS, { zh: ZH, en: EN }), 'session-billing: copy');
  ctx.effect(() => installStyles(), 'session-billing: styles');
  const balanceRuntime = createBalanceRuntime(ctx);
  ctx.effect(() => disposeBalanceRuntime(balanceRuntime), 'session-billing: balance runtime');
  ctx.effect(
    () =>
      ctx.on('account-ui/change', () => {
        void balanceRuntime.refresh();
      }),
    'session-billing: account refresh',
  );
  ctx.slots.inject('conversation.composer.dock', () =>
    ctx.slots.register(
      {
        name: 'conversation.composer.dock',
        id: 'cost',
        order: 2,
        locale: NS,
        inject: () => ({ sessionsService: ctx.sessions, balanceRuntime }),
      },
      SessionCostPill,
    ),
  );
  ctx.slots.inject('shell.overlay', () =>
    ctx.slots.register(
      {
        name: 'shell.overlay',
        id: 'session-billing-balance',
        order: 20,
        locale: NS,
        inject: () => ({ balanceRuntime }),
      },
      TitlebarBalance,
    ),
  );
}
