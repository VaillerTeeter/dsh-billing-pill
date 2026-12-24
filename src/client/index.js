import { PLUGIN_ID } from './constants.js';
import { apply, inject } from './plugin.js';
import { configureRuntime } from './runtime.js';

/**
 * DSH loads browser bundles through its module table. Keep this thin wrapper
 * as the only place that registers the lazy factory; the rest of the client
 * is ordinary ESM bundled into this single artifact by scripts/build-client.mjs.
 */
window.__ModuleLoader__.load({
  id: PLUGIN_ID,
  factory(require) {
    configureRuntime(require('react'), require('react-dom'));
    return { inject, apply };
  },
});
