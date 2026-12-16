// -----------------------------------------------------------------------------
// A fake ejp.es.fr for the tests: the answers of its JSON API
// (https://ejp.es.fr/api/tempo/ejp/<year>, the shape read on 16/12/2026) built
// from a list of EJP days, and a fetch that records its calls. No network.
// -----------------------------------------------------------------------------

import { addDays } from '../../src/time.js';

/**
 * One year as ejp.es.fr serves it: every day of the year, `EJP` for the dates
 * given, `NORMAL` for the others up to `knownUntil`, unknown (null) after.
 */
export function apiYear(year, ejpDays = [], knownUntil = `${year}-12-31`) {
  const ejp = new Set(ejpDays);
  const months = [];
  for (let month = 1; month <= 12; month += 1) {
    const days = [];
    let date = `${year}-${String(month).padStart(2, '0')}-01`;
    while (Number(date.slice(5, 7)) === month) {
      const known = date <= knownUntil;
      const isEjp = known && ejp.has(date);
      days.push({
        date,
        day: Number(date.slice(8, 10)),
        color: known ? (isEjp ? 'EJP' : 'NORMAL') : null,
        color_key: known ? (isEjp ? 'ejp' : 'normal') : null,
        is_today: false,
        is_future: !known,
        in_month: true,
      });
      date = addDays(date, 1);
    }
    months.push({ month, key: `${year}-${String(month).padStart(2, '0')}`, days });
  }
  return { type: 'ejp', year, today: knownUntil, years: [], months };
}

/**
 * @param {object} years year → { ejp: [dates], knownUntil? }, or a status
 *   number to answer for that year (500, 404…)
 */
export function createEjpApi(years = {}) {
  const api = {
    years,
    calls: [],
    async fetch(url) {
      api.calls.push(url);
      const year = Number(url.split('/').at(-1));
      const entry = api.years[year];
      if (entry === undefined || typeof entry === 'number') {
        const status = entry ?? 404;
        return { ok: false, status, json: async () => ({}) };
      }
      if (entry instanceof Error) {
        throw entry;
      }
      return {
        ok: true,
        status: 200,
        json: async () => apiYear(year, entry.ejp, entry.knownUntil),
      };
    },
    /** The years asked since the last call. */
    asked() {
      const years = api.calls.map((url) => Number(url.split('/').at(-1)));
      api.calls = [];
      return years;
    },
  };
  return api;
}
