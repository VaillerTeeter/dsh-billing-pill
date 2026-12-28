import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const noop = () => null;
const identity = (key) => key;

function createLocalStorage(values) {
  return {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
    removeItem(key) {
      values.delete(key);
    },
  };
}

// The bundle mounts its stylesheet with `style.dataset.dshPlugin = ...` and
// `document.head.append(style)`, so the DOM mock exposes those browser APIs.
function createDocument(appendedStyles) {
  return {
    createElement(tag) {
      const element = {
        tagName: tag.toUpperCase(),
        dataset: {},
        textContent: '',
      };
      element.remove = () => {
        element.removed = true;
      };
      return element;
    },
    head: {
      append(element) {
        appendedStyles.push(element);
      },
      appendChild(element) {
        appendedStyles.push(element);
      },
    },
  };
}

function createReact() {
  const react = {
    createElement(type, props = {}, ...children) {
      return { type, props, children };
    },
    useCallback(fn) {
      return fn;
    },
    useEffect() {
      return null;
    },
    useId() {
      return ':r0:';
    },
    useMemo(factory) {
      return factory();
    },
    useRef(value) {
      return { current: value };
    },
    useState(initial) {
      return [typeof initial === 'function' ? initial() : initial, () => null];
    },
    useSyncExternalStore(_subscribe, getSnapshot) {
      return getSnapshot();
    },
  };
  Object.defineProperty(react, 'Fragment', {
    enumerable: true,
    value: Symbol.for('react.fragment'),
  });
  return react;
}

function createReactDom() {
  return {
    createPortal(node, target) {
      return { node, target };
    },
  };
}

async function loadClientBundle() {
  const source = await readFile(path.join(root, 'lib', 'client.js'), 'utf8');
  const registrations = [];
  const appendedStyles = [];
  const localValues = new Map();
  const sandbox = {
    document: createDocument(appendedStyles),
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    AbortController,
    localStorage: createLocalStorage(localValues),
  };
  Object.defineProperty(sandbox, '__ModuleLoader__', {
    enumerable: true,
    value: {
      load(definition) {
        registrations.push(definition);
      },
    },
  });
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  // The freshly built bundle is trusted local output executed in an isolated VM sandbox.
  // eslint-disable-next-line sonarjs/code-eval -- intentional isolated-VM execution of the built bundle
  runInNewContext(source, sandbox, { filename: 'lib/client.js' });
  return { source, registrations, appendedStyles, localValues };
}

function createContext({ effects, slots }) {
  const state = { locale: null };
  const ctx = {
    effect(callback, label) {
      const dispose = callback();
      effects.push({ label, dispose });
      return dispose;
    },
    on() {
      return noop;
    },
    locale: {
      register(ns, messages) {
        state.locale = { ns, messages };
        return noop;
      },
      getSnapshot() {
        return { active: 'zh' };
      },
      bind() {
        return identity;
      },
    },
    remote: {
      account: {
        // The real account RPC returns a promise; keep that contract without an async keyword.
        getBalance() {
          return Promise.resolve({ ok: true, value: null });
        },
      },
    },
    accountUi: {
      clientMetadata() {
        return {};
      },
    },
    sessions: {
      // The real sessions service returns a promise; keep that contract without an async keyword.
      refreshProjections() {
        return Promise.resolve(null);
      },
    },
    slots: {
      inject(_owner, callback) {
        return callback();
      },
      register(options, component) {
        slots.push({ options, component });
        return noop;
      },
    },
  };
  return { ctx, state };
}

function assertSlotRegistrations(slots) {
  assert.equal(slots.length, 2);
  assert.equal(slots[0].options.name, 'conversation.composer.dock');
  assert.equal(slots[0].options.id, 'cost');
  assert.equal(slots[0].options.order, 2);
  assert.equal(slots[0].options.locale, 'sessionBilling');
  assert.equal(slots[1].options.name, 'shell.overlay');
  assert.equal(slots[1].options.id, 'session-billing-balance');
  assert.equal(slots[1].options.order, 20);
  assert.equal(typeof slots[0].component, 'function');
  assert.equal(typeof slots[1].component, 'function');
}

function assertRuntime(runtime) {
  assert.equal(typeof runtime.refresh, 'function');
  assert.equal(typeof runtime.refreshSoon, 'function');
  assert.equal(typeof runtime.pollDelay, 'function');
  assert.equal(typeof runtime.dispose, 'function');
  assert.equal(typeof runtime.subscribe, 'function');
  assert.equal(typeof runtime.getSnapshot, 'function');
  assert.equal(typeof runtime.getLedgerItems, 'function');
  assert.equal(typeof runtime.saveLedger, 'function');
  assert.equal(runtime.getSnapshot().status, 'loading');
  assert.equal(runtime.getLedgerItems().length, 0);
  assert.equal(runtime.pollDelay('visible'), 4000);
  assert.equal(runtime.pollDelay('hidden'), 60_000);
}

function assertPluginMounted({ state, effects, slots, appendedStyles }) {
  assert.equal(state.locale.ns, 'sessionBilling');
  assert.equal(state.locale.messages.zh.title, '会话费用（估算）');
  assert.equal(state.locale.messages.en.title, 'Session cost (estimated)');
  assert.deepEqual(
    effects.map((entry) => entry.label),
    [
      'session-billing: copy',
      'session-billing: styles',
      'session-billing: balance runtime',
      'session-billing: account refresh',
    ],
  );
  assert.equal(appendedStyles.length, 1);
  assert.equal(appendedStyles[0].dataset.dshPlugin, 'session-billing');
  assert.match(appendedStyles[0].textContent, /\.dsh-bill-panel {/);
  assert.match(appendedStyles[0].textContent, /\.dsh-bill-ledger {/);
  assertSlotRegistrations(slots);
}

test('built client registers one lazy DSH factory and mounts cost and titlebar slots', async () => {
  const { source, registrations, appendedStyles, localValues } = await loadClientBundle();
  assert.match(source, /^\/\* Generated by `npm run build`/);
  assert.equal((source.match(/globalThis\.__ModuleLoader__\.load\(/g) || []).length, 1);
  assert.equal(registrations.length, 1);
  const [definition] = registrations;
  assert.equal(definition.id, 'dsh-billing-pill');
  assert.equal(typeof definition.factory, 'function');

  const requested = [];
  const react = createReact();
  const reactDom = createReactDom();
  const plugin = definition.factory((name) => {
    requested.push(name);
    return name === 'react-dom' ? reactDom : react;
  });
  assert.deepEqual(requested, ['react', 'react-dom']);
  assert.deepEqual(
    [...plugin.inject],
    ['slots', 'locale', 'sessions', 'remote', 'remote.account', 'accountUi'],
  );
  assert.equal(typeof plugin.apply, 'function');

  const effects = [];
  const slots = [];
  const { ctx, state } = createContext({ effects, slots });
  try {
    plugin.apply(ctx);
    assertPluginMounted({ state, effects, slots, appendedStyles });
    const costInject = slots[0].options.inject();
    assert.equal(costInject.sessionsService, ctx.sessions);
    const runtime = costInject.balanceRuntime;
    assertRuntime(runtime);
    assert.equal(slots[1].options.inject().balanceRuntime, runtime);
  } finally {
    for (const entry of effects.toReversed()) {
      if (typeof entry.dispose === 'function') {
        entry.dispose();
      }
    }
  }
  assert.equal(appendedStyles[0].removed, true);
  assert.equal(localValues.size, 0);
});
