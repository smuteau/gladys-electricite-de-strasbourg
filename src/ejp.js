// -----------------------------------------------------------------------------
// The EJP days of ÉS, published to the `es-ejp-days` tariff calendar that the
// EJP template reads (src/templates.js). Two sources:
//
// - ejp.es.fr, the public calendar of ÉS (its own days, not EDF's). Its page
//   reads a JSON API, one year per call, the history back to 2021. The day
//   after is published the day before from 16:00. Not a documented API: a
//   failure is logged once and the days already known stay published.
// - the "Déclarer un jour EJP" scene action, for the EJP signal of the meter
//   (a Shelly on the contact, for instance). The meter is what ÉS bills: a
//   declared day wins over ejp.es.fr, both ways. The configuration can turn
//   ejp.es.fr off, the scenes are then the only source.
//
// Nothing runs without a contract of the EJP template: the integration then
// makes no network call at all.
//
// Each day is published once: what Gladys holds is kept in /data (ejp.json),
// like the public holidays (src/calendar.js). A day that stops being an EJP
// day is published `normal`, which replaces its `ejp` value.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { EJP_CALENDAR, EJP_TEMPLATE_KEY, EJP_VALUE, NORMAL_VALUE } from './templates.js';
import { addDays, localParts, MINUTE_MS } from './time.js';
import { createFailureLog } from './failures.js';

const logger = createLogger({ name: 'ejp-days' });

export const EJP_API_URL = 'https://ejp.es.fr/api/tempo/ejp';
export const STATE_FILE = 'ejp.json';
/** The first year ejp.es.fr serves. */
export const FIRST_YEAR = 2021;
export const SEASON_DAYS = 22;
export const ANNOUNCED_TRIGGER = 'ejp_day_announced';
export const DECLARE_ACTION = 'declare_ejp_day';
/** The configuration key of the ejp.es.fr toggle (true when unset). */
export const ONLINE_CONFIG_KEY = 'ejp_online';

// The core accepts entries from 5 years back to 7 days ahead.
const MAX_PAST_DAYS = 5 * 365 - 2;
const AHEAD_DAYS = 6;
const NEAR_DAYS = 7;
const FETCH_TIMEOUT_MS = 15_000;
// During the season (November to March) ejp.es.fr is read every hour, and every
// sync (10 minutes) from 16:00 until the day after is known; once a day otherwise.
export const SEASON_REFRESH_MS = 60 * MINUTE_MS;
export const OFF_SEASON_REFRESH_MS = 24 * 60 * MINUTE_MS;
const ANNOUNCE_FROM_MINUTES = 16 * 60;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const VALUES = new Set([EJP_VALUE, NORMAL_VALUE]);

const month = (date) => Number(date.slice(5, 7));
const inSeasonMonth = (date) => month(date) >= 11 || month(date) <= 3;

/** First and last day of the EJP season of a date (1 November to 31 March), or null. */
export function seasonOf(date) {
  if (!inSeasonMonth(date)) {
    return null;
  }
  const year = Number(date.slice(0, 4));
  const start = month(date) >= 11 ? year : year - 1;
  return { from: `${start}-11-01`, to: `${start + 1}-03-31` };
}

/**
 * The days of one year of ejp.es.fr: Map date → 'ejp' | 'normal', the days not
 * known yet left out. Throws on an answer that does not look like the API.
 */
export function parseYear(body, year) {
  if (!body || body.type !== 'ejp' || Number(body.year) !== year || !Array.isArray(body.months)) {
    throw new Error(`ejp.es.fr answered something else than the EJP days of ${year}`);
  }
  const days = new Map();
  for (const entry of body.months) {
    for (const day of Array.isArray(entry?.days) ? entry.days : []) {
      if (!day?.in_month || typeof day.date !== 'string' || !DATE.test(day.date)) {
        continue;
      }
      if (day.date.slice(0, 4) !== String(year)) {
        continue;
      }
      if (VALUES.has(day.color_key)) {
        days.set(day.date, day.color_key);
      }
    }
  }
  return days;
}

/**
 * The local date a scene means: "today" is the EJP day in progress or the one
 * starting at 7:00 today (before 1:00, still the day before, whose peak runs
 * until then); "tomorrow" the day after the local date.
 */
export function declaredDate(day, now, timeZone = EJP_CALENDAR.timezone) {
  const local = localParts(now, timeZone);
  if (day === 'tomorrow') {
    return addDays(local.date, 1);
  }
  return local.minutes < 60 ? addDays(local.date, -1) : local.date;
}

export class EjpCalendar {
  /**
   * @param {object} options
   * @param {object} options.gladys the SDK client
   * @param {object} options.store JSON files in /data (src/store.js)
   * @param {Function} [options.fetch] the HTTP client (tests)
   */
  constructor({ gladys, store, fetch = globalThis.fetch }) {
    this.gladys = gladys;
    this.store = store;
    this.fetch = fetch;
    const saved = store.load(STATE_FILE) ?? {};
    // EJP dates read from ejp.es.fr, by year, and the years that cannot change any more.
    this.online = new Map(
      Object.entries(saved.online ?? {}).map(([year, dates]) => [Number(year), new Set(dates)]),
    );
    this.completeYears = new Set(saved.complete_years ?? []);
    // Days declared by a scene: date → 'ejp' | 'normal'.
    this.manual = new Map(Object.entries(saved.manual ?? {}));
    // What Gladys holds: date → 'ejp' | 'normal'.
    this.published = new Map(Object.entries(saved.published ?? {}));
    // The EJP days already announced to the scenes.
    this.announced = new Set(saved.announced ?? []);
    // Known days of the last read of the current year (normal included).
    this.known = new Map();
    this.lastFetchMs = null;
    this.today = null;
    // null until the first sync; 'ok', 'idle' (no EJP contract), 'refused' or 'failed'.
    this.status = null;
    this.failures = createFailureLog(logger);
  }

  /** The EJP contracts among those Gladys serves. */
  static contractsOf(contracts) {
    return contracts.filter((contract) => contract?.template_key === EJP_TEMPLATE_KEY);
  }

  /** The value of a day: the scene's, else ejp.es.fr's ('ejp' only, the rest is normal). */
  valueOf(date) {
    if (this.manual.has(date)) {
      return this.manual.get(date);
    }
    return this.online.get(Number(date.slice(0, 4)))?.has(date) ? EJP_VALUE : undefined;
  }

  /**
   * What is known of a day, for the widget: the scene's value, else
   * ejp.es.fr's (normal days included), 'normal' out of the season, undefined
   * while it is not known yet.
   */
  dayOf(date) {
    const value = this.valueOf(date) ?? this.known.get(date);
    if (value !== undefined) {
      return value;
    }
    return seasonOf(date) ? undefined : NORMAL_VALUE;
  }

  /** EJP days of the season of a date, up to the date included. */
  seasonCount(date) {
    const season = seasonOf(date);
    if (!season) {
      return 0;
    }
    const dates = new Set([...this.manual.keys()]);
    for (const year of [Number(season.from.slice(0, 4)), Number(season.to.slice(0, 4))]) {
      for (const day of this.online.get(year) ?? []) {
        dates.add(day);
      }
    }
    return [...dates].filter(
      (day) => day >= season.from && day <= date && this.valueOf(day) === EJP_VALUE,
    ).length;
  }

  /**
   * One sync: read ejp.es.fr when it is due, then publish what changed.
   * @param {object} options
   * @param {number} options.now the clock
   * @param {Array} options.contracts the contracts Gladys serves
   * @param {boolean} options.online false when the configuration turns ejp.es.fr off
   */
  async sync({ now, contracts, online }) {
    const ejpContracts = EjpCalendar.contractsOf(contracts);
    if (ejpContracts.length === 0 && this.manual.size === 0) {
      this.status = 'idle';
      return this.status;
    }
    const today = localParts(now, EJP_CALENDAR.timezone).date;
    this.today = today;
    const from = this.windowStart(today, ejpContracts);
    let fetched = false;
    if (online && ejpContracts.length > 0 && this.isDue(now, today)) {
      fetched = await this.read(now, today, from);
    }
    await this.publish(today, from);
    if (fetched) {
      await this.announce(today);
    }
    return this.status;
  }

  /** The oldest day to keep published: the start of the oldest EJP contract, 5 years at most. */
  windowStart(today, ejpContracts) {
    const oldest = addDays(today, -MAX_PAST_DAYS);
    let from = today;
    for (const contract of ejpContracts) {
      const start = contract.valid_from;
      if (typeof start === 'string' && DATE.test(start) && start < from) {
        from = start;
      }
    }
    return from < oldest ? oldest : from;
  }

  isDue(now, today) {
    if (this.lastFetchMs === null) {
      return true;
    }
    const elapsed = now - this.lastFetchMs;
    if (!inSeasonMonth(today) && !inSeasonMonth(addDays(today, 1))) {
      return elapsed >= OFF_SEASON_REFRESH_MS;
    }
    if (elapsed >= SEASON_REFRESH_MS) {
      return true;
    }
    const { minutes } = localParts(now, EJP_CALENDAR.timezone);
    const tomorrow = addDays(today, 1);
    return minutes >= ANNOUNCE_FROM_MINUTES && inSeasonMonth(tomorrow) && !this.known.has(tomorrow);
  }

  /** Reads the years of ejp.es.fr still needed. True when the current year was read. */
  async read(now, today, from) {
    this.lastFetchMs = now;
    const currentYear = Number(today.slice(0, 4));
    const tomorrowYear = Number(addDays(today, 1).slice(0, 4));
    const years = [];
    for (
      let year = Math.max(FIRST_YEAR, Number(from.slice(0, 4)));
      year <= tomorrowYear;
      year += 1
    ) {
      if (year >= currentYear || !this.completeYears.has(year)) {
        years.push(year);
      }
    }
    let current = false;
    for (const year of years) {
      try {
        const days = await this.fetchYear(year);
        this.online.set(
          year,
          new Set([...days].filter(([, value]) => value === EJP_VALUE).map(([date]) => date)),
        );
        if (year < currentYear) {
          this.completeYears.add(year);
        }
        if (year === currentYear) {
          current = true;
        }
        if (year >= currentYear) {
          for (const [date, value] of days) {
            this.known.set(date, value);
          }
        }
        this.failures.succeeded(`fetch:${year}`, `ejp.es.fr read again (${year})`);
      } catch (err) {
        if (year > currentYear) {
          // Next year, on 31 December: ejp.es.fr may not serve it yet.
          logger.debug(`ejp.es.fr does not serve ${year} yet: ${err?.message ?? err}`);
          continue;
        }
        this.failures.failed(
          `fetch:${year}`,
          `Could not read the EJP days of ${year} on ejp.es.fr: ${err?.message ?? err}`,
        );
      }
    }
    this.save();
    return current;
  }

  async fetchYear(year) {
    const response = await this.fetch(`${EJP_API_URL}/${year}`, {
      headers: { Accept: 'application/json', 'User-Agent': 'gladys-electricite-de-strasbourg' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return parseYear(await response.json(), year);
  }

  /** Sends Gladys the days whose value changed since the last publication. */
  async publish(today, from) {
    const to = addDays(today, AHEAD_DAYS);
    try {
      await this.checkNearDays(today);
      const dates = new Set([...this.published.keys(), ...this.manual.keys()]);
      for (const days of this.online.values()) {
        for (const date of days) {
          dates.add(date);
        }
      }
      const entries = [];
      for (const date of [...dates].sort()) {
        const manual = this.manual.has(date);
        if (date > to || (date < from && !manual)) {
          continue;
        }
        const value =
          this.valueOf(date) ?? (this.published.get(date) === EJP_VALUE ? NORMAL_VALUE : undefined);
        if (value !== undefined && value !== this.published.get(date)) {
          entries.push({ date, value });
        }
      }
      if (entries.length > 0) {
        const result = await this.gladys.publishEnergyCalendar(EJP_CALENDAR.key, entries);
        for (const { date, value } of entries) {
          this.published.set(date, value);
        }
        this.save();
        const ejp = entries.filter((entry) => entry.value === EJP_VALUE).length;
        logger.info(
          `Published ${entries.length} day(s) to the ${EJP_CALENDAR.key} calendar, ${ejp} EJP` +
            (result?.changed_from ? `, costs recalculated from ${result.changed_from}` : ''),
        );
      }
      this.status = 'ok';
      this.failures.succeeded('publish', `The ${EJP_CALENDAR.key} calendar is fed again`);
    } catch (err) {
      this.status = err?.status === 403 ? 'refused' : 'failed';
      this.failures.failed('publish', `Could not publish the EJP days: ${err?.message ?? err}`);
    }
  }

  /**
   * The days around today, read back from Gladys: a restored database lost
   * them, they are published again.
   */
  async checkNearDays(today) {
    const inGladys = await this.readGladysDays(
      addDays(today, -NEAR_DAYS - 1),
      addDays(today, NEAR_DAYS + 1),
    );
    for (const [date, value] of [...this.published]) {
      if (
        date >= addDays(today, -1) &&
        date <= addDays(today, AHEAD_DAYS) &&
        inGladys.get(date) !== value
      ) {
        this.published.delete(date);
      }
    }
  }

  /** The days `es-ejp-days` holds in Gladys between two local dates: Map date → value. */
  async readGladysDays(from, to) {
    const entries = await this.gladys.getEnergyCalendar(EJP_CALENDAR.key, {
      from: new Date(Date.parse(`${from}T00:00:00Z`)).toISOString(),
      to: new Date(Date.parse(`${to}T23:59:59Z`)).toISOString(),
    });
    return new Map(
      (Array.isArray(entries) ? entries : [])
        .filter((entry) => entry?.starts_at && VALUES.has(entry.value))
        .map((entry) => [
          localParts(Date.parse(entry.starts_at), EJP_CALENDAR.timezone).date,
          entry.value,
        ]),
    );
  }

  /** Fires « Jour EJP annoncé » once for today and tomorrow, when ejp.es.fr makes them EJP days. */
  async announce(today) {
    for (const date of [today, addDays(today, 1)]) {
      if (this.announced.has(date) || this.manual.has(date)) {
        continue;
      }
      if (!this.online.get(Number(date.slice(0, 4)))?.has(date)) {
        continue;
      }
      const count = this.seasonCount(date);
      try {
        await this.gladys.publishSceneEvent(ANNOUNCED_TRIGGER, {
          date,
          is_tomorrow: date !== today,
          season_count: count,
          days_left: Math.max(0, SEASON_DAYS - count),
        });
        this.announced.add(date);
        this.save();
        logger.info(`EJP day ${date} announced to the scenes`);
        this.failures.succeeded('announce', 'The EJP days are announced to the scenes again');
      } catch (err) {
        this.failures.failed(
          'announce',
          `Could not announce the EJP day ${date} to the scenes: ${err?.message ?? err}`,
        );
      }
    }
  }

  /**
   * The scene action « Déclarer un jour EJP »: the day is the meter's, whatever
   * ejp.es.fr says. Never fires a scene event (a scene would loop through it).
   */
  async declare({ day = 'today', value = EJP_VALUE } = {}, now) {
    if (!['today', 'tomorrow'].includes(day)) {
      throw new Error(`Unknown day "${day}": today or tomorrow`);
    }
    if (!VALUES.has(value)) {
      throw new Error(`Unknown day type "${value}": ejp or normal`);
    }
    const date = declaredDate(day, now);
    this.manual.set(date, value);
    this.save();
    const today = localParts(now, EJP_CALENDAR.timezone).date;
    this.today = today;
    await this.publish(today, date < today ? date : today);
    if (this.status !== 'ok') {
      throw new Error(
        `The ${date} day is saved but Gladys could not be told yet: it is sent again at the next sync`,
      );
    }
    logger.info(
      `${date} declared ${value === EJP_VALUE ? 'an EJP day' : 'a normal day'} by a scene`,
    );
    return { date, value, season_count: this.seasonCount(date) };
  }

  save() {
    // Older than 5 years: Gladys no longer keeps them.
    const oldestYear = Number((this.today ?? new Date().toISOString()).slice(0, 4)) - 6;
    this.store.save(STATE_FILE, {
      online: Object.fromEntries(
        [...this.online]
          .filter(([year]) => year >= oldestYear)
          .sort(([a], [b]) => a - b)
          .map(([year, dates]) => [year, [...dates].sort()]),
      ),
      complete_years: [...this.completeYears].filter((year) => year >= oldestYear).sort(),
      manual: Object.fromEntries([...this.manual].sort()),
      published: Object.fromEntries([...this.published].sort()),
      announced: [...this.announced].sort().slice(-200),
    });
  }
}
