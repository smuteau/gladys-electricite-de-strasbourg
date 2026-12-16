// -----------------------------------------------------------------------------
// A running integration against the SDK's fake Gladys, with a clock the test
// sets, contracts as the core serves them (GET /energy/contract), /data kept
// in memory, a fake ejp.es.fr (test/helpers/ejp-api.js) and a fake es.fr
// (test/helpers/es-site.js). No network.
// -----------------------------------------------------------------------------

import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../../src/app.js';
import { buildEnergyContracts, EJP_CALENDAR } from '../../src/templates.js';
import { createEjpApi } from './ejp-api.js';
import { createEsSite } from './es-site.js';

const { templates } = buildEnergyContracts();

/** A contract of one of our templates, its inputs the wizard defaults plus `inputs`. */
export function contractOf(templateKey, { inputs = {}, ...fields } = {}) {
  const template = templates.find((entry) => entry.key === templateKey);
  return {
    id: `contract-${templateKey}`,
    template_key: templateKey,
    template_version: template.version,
    pricing_mode: 'rules',
    inputs: {
      ...Object.fromEntries(template.inputs.map((input) => [input.key, input.default])),
      ...inputs,
    },
    valid_from: '2026-11-01',
    valid_to: null,
    timezone: 'Europe/Paris',
    currency: 'EUR',
    billing_period_start_day: 1,
    status: 'active',
    ...fields,
  };
}

export function createMemoryStore(files = {}) {
  const content = new Map(Object.entries(files));
  return {
    files: content,
    load: (name) => (content.has(name) ? structuredClone(content.get(name)) : null),
    save: (name, value) => content.set(name, structuredClone(value)),
  };
}

/**
 * @param {object} [options]
 * @param {Array} [options.contracts] what GET /energy/contract answers
 * @param {object|null} [options.calendar] entries already in `holidays-fr`;
 *   null: the key is not ours (another integration owns it, 403)
 * @param {Array} [options.ejpCalendar] entries already in `es-ejp-days`
 * @param {object} [options.ejpApi] the fake ejp.es.fr (createEjpApi)
 * @param {object} [options.esSite] the fake es.fr (createEsSite)
 * @param {object} [options.config] the configuration values
 * @param {string} [options.at] the instant of the start (ISO)
 */
export async function createWorld({
  contracts = [contractOf('es-verte-prix-fixe-week-end')],
  calendar = [],
  ejpCalendar = [],
  ejpApi = createEjpApi(),
  esSite = createEsSite(),
  config = {},
  at = '2026-11-15T08:00:00Z',
  store = createMemoryStore(),
  connect = true,
} = {}) {
  const clock = { ms: Date.parse(at) };
  const gladys = createFakeGladys({
    config,
    energyContracts: contracts,
    energyCalendars: {
      ...(calendar === null ? {} : { 'holidays-fr': calendar }),
      [EJP_CALENDAR.key]: ejpCalendar,
    },
  });
  const app = registerHandlers(gladys, {
    store,
    now: () => clock.ms,
    fetch: (url, init) =>
      String(url).startsWith('https://ejp.es.fr/')
        ? ejpApi.fetch(url, init)
        : esSite.fetch(url, init),
    timers: false,
  });
  if (connect) {
    await gladys.connect();
    await app.service.idle();
  }
  return {
    gladys,
    app,
    service: app.service,
    clock,
    store,
    ejpApi,
    esSite,
    /** Sets the clock and runs one sync, the grid check included. */
    async at(instant) {
      clock.ms = Date.parse(instant);
      await app.service.sync();
      await app.service.idle();
    },
    /** The content of the EJP widget, as a dashboard asks for it. */
    async widget(language = 'fr') {
      const ack = await gladys.fake.widgetGet('ejp', { language });
      if (!ack?.success) {
        throw new Error(ack.error ?? 'widget.get failed');
      }
      return ack.data.content;
    },
    /** The `es-ejp-days` entries Gladys holds: { date: value } (the fake stores UTC midnights). */
    ejpDays: () =>
      Object.fromEntries(
        (gladys.fake.energyCalendars[EJP_CALENDAR.key] ?? []).map((entry) => [
          entry.starts_at.slice(0, 10),
          entry.value,
        ]),
      ),
    /** The holiday dates Gladys holds, local dates (the fake stores UTC midnights). */
    holidays: () =>
      (gladys.fake.energyCalendars['holidays-fr'] ?? [])
        .map((entry) => entry.starts_at.slice(0, 10))
        .sort(),
  };
}
