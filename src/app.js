// -----------------------------------------------------------------------------
// Registers the SDK handlers on a GladysIntegration (or the SDK's fake Gladys
// in the tests) and returns the service, so index.js stays a few lines and the
// tests drive the very same wiring.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { ContractService } from './service.js';
import { DECLARE_ACTION } from './ejp.js';
import { GRID_DONE_ACTION } from './grid.js';
import { createStore } from './store.js';
import { WIDGET_KEY } from './widget.js';

const logger = createLogger({ name: 'electricite-de-strasbourg-app' });

/**
 * @param {object} gladys GladysIntegration instance
 * @param {object} [options] test seams: store, now, fetch, timers
 */
export function registerHandlers(gladys, options = {}) {
  const service = new ContractService({
    gladys,
    store: options.store ?? createStore(),
    now: options.now,
    fetch: options.fetch,
    timers: options.timers ?? true,
  });

  // Also fired after a reconnection: Gladys may have changed meanwhile.
  gladys.on('connected', async () => {
    try {
      await service.start();
    } catch (err) {
      logger.error('Initialization failed', err);
    }
  });

  // The ejp.es.fr toggle: applied at once (gladys.config is the new one).
  gladys.onConfigUpdated(async () => {
    await service.sync();
  });

  gladys.onSceneAction(DECLARE_ACTION, (fields) => service.declareEjpDay(fields));

  // The EJP widget: built from what is known, no network call.
  gladys.onWidgetGet(WIDGET_KEY, async ({ language }) => service.widget(language));
  gladys.onWidgetAction(WIDGET_KEY, async (actionKey) => {
    if (actionKey !== GRID_DONE_ACTION) {
      throw new Error(`Unknown widget action "${actionKey}"`);
    }
    return service.gridDone();
  });

  return { service, stop: () => service.stop() };
}
