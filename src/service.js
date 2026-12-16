// -----------------------------------------------------------------------------
// The running part of the integration. Gladys prices the contracts by itself
// with the templates of the manifest; the container keeps two tariff calendars
// fed: `holidays-fr` (src/calendar.js), which the Week-end options read, and
// `es-ejp-days` (src/ejp.js), which the EJP option reads. It also watches the
// ÉS price grid of the EJP option (src/grid.js) and serves the EJP widget
// (src/widget.js).
//
// A sync every 10 minutes reads the contracts again: a contract created or
// changed in Gladys sends no event to the integration, and one that starts in
// the past needs its days published back to its first day. The scene action
// and the configuration go through the same queue: one change at a time. The
// daily grid check runs beside the queue: a slow ÉS website never delays a
// scene.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { HolidayCalendar } from './calendar.js';
import { EjpCalendar, ONLINE_CONFIG_KEY } from './ejp.js';
import { createFailureLog } from './failures.js';
import { GridWatch } from './grid.js';
import { EJP_CALENDAR, EJP_TEMPLATE_KEY } from './templates.js';
import { addDays, localParts, MINUTE_MS } from './time.js';
import { buildEjpWidget, DONE_MESSAGE, WIDGET_KEY } from './widget.js';

const logger = createLogger({ name: 'electricite-de-strasbourg' });

export const SYNC_INTERVAL_MS = 10 * MINUTE_MS;

export class ContractService {
  /**
   * @param {object} options
   * @param {object} options.gladys the SDK client
   * @param {object} options.store JSON files in /data (src/store.js)
   * @param {Function} [options.now] the clock (tests)
   * @param {Function} [options.fetch] the HTTP client of ejp.es.fr and es.fr (tests)
   * @param {boolean} [options.timers] false in the tests: they call sync()
   */
  constructor({ gladys, store, now = Date.now, fetch, timers = true }) {
    this.gladys = gladys;
    this.now = now;
    this.timers = timers;
    this.calendar = new HolidayCalendar({ gladys, store });
    this.ejp = new EjpCalendar({ gladys, store, fetch });
    this.grid = new GridWatch({ gladys, store, fetch });
    this.contracts = [];
    // False until the contracts are read once: the widget waits for them.
    this.ready = false;
    this.gridRun = null;
    this.widgetState = null;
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
      this.ready = true;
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
    this.checkGrid(now);
    this.refreshWidget();
    return status;
  }

  /** The daily check of the ÉS price grid, beside the queue, one at a time. */
  checkGrid(now) {
    if (this.gridRun) {
      return;
    }
    this.gridRun = this.grid
      .check({ now, contracts: this.contracts })
      .then((changed) => {
        if (changed) {
          this.nudgeWidget();
        }
      })
      .catch((err) => logger.warn(`The price grid check failed: ${err?.message ?? err}`))
      .finally(() => {
        this.gridRun = null;
      });
  }

  /** The scene action « Déclarer un jour EJP ». */
  declareEjpDay(fields) {
    return this.enqueue(async () => {
      const result = await this.ejp.declare(fields, this.now());
      this.refreshWidget();
      return result;
    });
  }

  /**
   * The content of the EJP widget: the days around today read back from the
   * `es-ejp-days` calendar of Gladys, the rest from what is known (no network).
   */
  async widget(language) {
    const now = this.now();
    let billed = null;
    if (
      this.ready &&
      this.contracts.some((contract) => contract?.template_key === EJP_TEMPLATE_KEY)
    ) {
      const { date: today } = localParts(now, EJP_CALENDAR.timezone);
      try {
        billed = await this.ejp.readGladysDays(addDays(today, -2), addDays(today, 2));
        this.failures.succeeded(
          'widget',
          `The widget reads the ${EJP_CALENDAR.key} calendar again`,
        );
      } catch (err) {
        this.failures.failed(
          'widget',
          `Could not read the ${EJP_CALENDAR.key} calendar for the widget, it shows the days the integration knows: ${err?.message ?? err}`,
        );
      }
    }
    return buildEjpWidget({
      now,
      language,
      ready: this.ready,
      contracts: this.contracts,
      ejp: this.ejp,
      billed,
      grid: this.grid,
    });
  }

  /** The « C'est fait » button of the widget: Gladys reloads it after the toast. */
  gridDone() {
    this.grid.markDone();
    return DONE_MESSAGE;
  }

  /** Asks Gladys to reload the widget when what it shows changed. */
  refreshWidget() {
    const { date: today } = localParts(this.now(), EJP_CALENDAR.timezone);
    const state = JSON.stringify([
      this.contracts
        .filter((contract) => contract?.template_key === EJP_TEMPLATE_KEY)
        .map((contract) => [contract.id, contract.inputs, contract.valid_from, contract.valid_to]),
      [-1, 0, 1].map((offset) => this.ejp.dayOf(addDays(today, offset))),
      this.ejp.seasonCount(today),
      this.grid.alertVersion(),
    ]);
    if (state !== this.widgetState) {
      this.widgetState = state;
      this.nudgeWidget();
    }
  }

  nudgeWidget() {
    try {
      this.gladys.requestWidgetRefresh(WIDGET_KEY);
    } catch (err) {
      logger.debug(`Could not refresh the widget: ${err?.message ?? err}`);
    }
  }

  /** Waits for the queue and the grid check: the tests, and the shutdown. */
  async idle() {
    await this.queue;
    await this.gridRun;
  }

  stop() {
    clearInterval(this.syncTimer);
    this.syncTimer = null;
    return this.idle();
  }
}
