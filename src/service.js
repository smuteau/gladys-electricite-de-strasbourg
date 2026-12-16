// -----------------------------------------------------------------------------
// The running part of the integration. Gladys prices the contracts by itself
// with the templates of the manifest; the container keeps two tariff calendars
// fed: `holidays-fr` (src/calendar.js), which the Week-end options read, and
// `es-ejp-days` (src/ejp.js), which the EJP option reads.
//
// A sync every 10 minutes reads the contracts again: a contract created or
// changed in Gladys sends no event to the integration, and one that starts in
// the past needs its days published back to its first day. The scene action
// and the configuration go through the same queue: one change at a time.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { HolidayCalendar } from './calendar.js';
import { EjpCalendar, ONLINE_CONFIG_KEY } from './ejp.js';
import { createFailureLog } from './failures.js';
import { MINUTE_MS } from './time.js';

const logger = createLogger({ name: 'electricite-de-strasbourg' });

export const SYNC_INTERVAL_MS = 10 * MINUTE_MS;

export class ContractService {
  /**
   * @param {object} options
   * @param {object} options.gladys the SDK client
   * @param {object} options.store JSON files in /data (src/store.js)
   * @param {Function} [options.now] the clock (tests)
   * @param {Function} [options.fetch] the HTTP client of ejp.es.fr (tests)
   * @param {boolean} [options.timers] false in the tests: they call sync()
   */
  constructor({ gladys, store, now = Date.now, fetch, timers = true }) {
    this.gladys = gladys;
    this.now = now;
    this.timers = timers;
    this.calendar = new HolidayCalendar({ gladys, store });
    this.ejp = new EjpCalendar({ gladys, store, fetch });
    this.contracts = [];
    this.syncTimer = null;
    this.queue = Promise.resolve();
    this.failures = createFailureLog(logger);
  }

  async start() {
    await this.sync();
    if (this.timers && !this.syncTimer) {
      this.syncTimer = setInterval(() => this.sync().catch(() => {}), SYNC_INTERVAL_MS);
      this.syncTimer.unref?.();
    }
  }

  /** Runs a task after the ones queued: the timer never interleaves with a reconnection. */
  enqueue(task) {
    const run = this.queue.then(task);
    this.queue = run.catch(() => {});
    return run;
  }

  sync() {
    return this.enqueue(() => this.syncNow());
  }

  /** ejp.es.fr is read unless the configuration turns it off. */
  get online() {
    return this.gladys.config?.[ONLINE_CONFIG_KEY] !== false;
  }

  async syncNow() {
    try {
      const all = await this.gladys.getEnergyContracts();
      this.contracts = Array.isArray(all) ? all : [];
      this.failures.succeeded('contracts', 'The energy contracts are read again');
    } catch (err) {
      // The days are published all the same, on the last contracts known.
      this.failures.failed(
        'contracts',
        `Could not read the energy contracts: ${err?.message ?? err}`,
      );
    }
    const now = this.now();
    const status = await this.calendar.sync({ now, contracts: this.contracts });
    await this.ejp.sync({ now, contracts: this.contracts, online: this.online });
    return status;
  }

  /** The scene action « Déclarer un jour EJP ». */
  declareEjpDay(fields) {
    return this.enqueue(() => this.ejp.declare(fields, this.now()));
  }

  stop() {
    clearInterval(this.syncTimer);
    this.syncTimer = null;
    return this.queue;
  }
}
