// -----------------------------------------------------------------------------
// The price grid of the EJP option, watched for a new version. ÉS changes the
// regulated tariff by decision of the public authorities, usually on
// 1 February and 1 August, and replaces the PDF of its Documentation page,
// sometimes under the same name. The integration cannot change a contract:
// it tells the user, on the EJP widget and through the « Nouvelle grille
// tarifaire ÉS » trigger, who then creates a contract with the new prices.
//
// Once a day, and only while a contract of the EJP template exists:
// - the Documentation page, for the link of the grid (ÉS may rename the file);
// - the file itself, asked with HEAD and its ETag: an unchanged file answers
//   304 with no body.
// The grid shipped with the integration (src/tariffs/ejp.json, `document`) is
// the reference: a file of another address, or modified after it, is new.
//
// The alert ends when the user is done: a new EJP contract, prices changed
// on one, or the « C'est fait » button of the widget (the file holds the Base
// option too, a change of Base alone asks nothing). A release that ships the
// new grid ends it too. A failure is logged once; the alert then waits.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { EJP, EJP_CALENDAR, EJP_TEMPLATE_KEY } from './templates.js';
import { createFailureLog } from './failures.js';
import { localParts, MINUTE_MS } from './time.js';

const logger = createLogger({ name: 'ejp-grid' });

export const DOCUMENTATION_URL = EJP.document.page;
export const GRID_TRIGGER = 'ejp_grid_published';
export const GRID_DONE_ACTION = 'grid_done';
export const GRID_STATE_FILE = 'grid.json';
export const CHECK_INTERVAL_MS = 24 * 60 * MINUTE_MS;
const FETCH_TIMEOUT_MS = 15_000;
const USER_AGENT = 'gladys-electricite-de-strasbourg';

/** The grid of the EJP option among the PDF links of the Documentation page, or null. */
export function findGridLink(html, base = DOCUMENTATION_URL) {
  const links = [...String(html).matchAll(/href="([^"]+\.pdf)"/gi)]
    .map((match) => match[1].replaceAll('&amp;', '&'))
    // « Info EJP par SMS » is a service, not a price grid.
    .filter((href) => /ejp/i.test(href) && !/sms/i.test(href));
  const link = links.find((href) => /extinction/i.test(href)) ?? links[0];
  return link ? new URL(link, base).href : null;
}

/** The version of a file: its address and its date (or ETag). */
const versionOf = (file) => `${file.url}#${file.last_modified ?? file.etag}`;

/**
 * A file differs from the grid shipped: modified after it, else another
 * address or another ETag. The dates first: after an update of the
 * integration, the file last seen can be the old grid under its old address.
 */
export function isNewGrid(file, reference = EJP.document) {
  if (!file) {
    return false;
  }
  if (file.last_modified && reference.last_modified) {
    return Date.parse(file.last_modified) > Date.parse(reference.last_modified);
  }
  if (file.url !== reference.url) {
    return true;
  }
  return Boolean(file.etag) && file.etag !== reference.etag;
}

/** What the user enters in the EJP contracts: their identity and their prices. */
const snapshotOf = (contracts) =>
  Object.fromEntries(
    contracts.map((contract) => [contract.id, JSON.stringify(contract.inputs ?? {})]),
  );

export class GridWatch {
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
    const saved = store.load(GRID_STATE_FILE) ?? {};
    this.checkedAt = Number.isFinite(saved.checked_at) ? saved.checked_at : null;
    // The file as last seen: { url, etag, last_modified }.
    this.file = saved.file ?? null;
    // The version the user is done with, and the versions announced to the scenes.
    this.done = saved.done ?? null;
    this.announced = new Set(saved.announced ?? []);
    // The EJP contracts when the version was found: { version, contracts }.
    this.snapshot = saved.snapshot ?? null;
    this.failures = createFailureLog(logger);
  }

  /** The new grid the user has not dealt with yet: { url, published_on }, or null. */
  alert() {
    if (!isNewGrid(this.file) || this.done === versionOf(this.file)) {
      return null;
    }
    return { url: this.file.url, published_on: this.publishedOn() };
  }

  /** The local date the file was put online (its Last-Modified), or null. */
  publishedOn() {
    const ms = Date.parse(this.file?.last_modified ?? '');
    return Number.isFinite(ms) ? localParts(ms, EJP_CALENDAR.timezone).date : null;
  }

  /**
   * One check, once a day while an EJP contract exists. True when the alert
   * changed (the widget is refreshed).
   * @param {object} options
   * @param {number} options.now the clock
   * @param {Array} options.contracts the contracts Gladys serves
   */
  async check({ now, contracts }) {
    const ejpContracts = contracts.filter(
      (contract) => contract?.template_key === EJP_TEMPLATE_KEY,
    );
    if (ejpContracts.length === 0) {
      return false;
    }
    const before = this.alertVersion();
    this.endWhenContractsChanged(ejpContracts);
    if (this.checkedAt === null || now - this.checkedAt >= CHECK_INTERVAL_MS) {
      this.checkedAt = now;
      await this.read(ejpContracts);
      this.save();
    }
    return this.alertVersion() !== before;
  }

  alertVersion() {
    return this.alert() ? versionOf(this.file) : null;
  }

  async read(ejpContracts) {
    let url = this.file?.url ?? EJP.document.url;
    try {
      url = (await this.findLink()) ?? url;
      this.failures.succeeded('page', 'The Documentation page of ÉS is read again');
    } catch (err) {
      this.failures.failed(
        'page',
        `Could not read the Documentation page of ÉS, the grid is checked at its last address: ${err?.message ?? err}`,
      );
    }
    try {
      this.file = await this.head(url);
      this.failures.succeeded('file', 'The EJP price grid of ÉS is checked again');
    } catch (err) {
      this.failures.failed(
        'file',
        `Could not check the EJP price grid of ÉS (${url}): ${err?.message ?? err}`,
      );
      return;
    }
    if (!this.alert()) {
      return;
    }
    const version = versionOf(this.file);
    if (this.snapshot?.version !== version) {
      this.snapshot = { version, contracts: snapshotOf(ejpContracts) };
      logger.info(`ÉS published a new price grid: ${this.file.url} (${this.file.last_modified})`);
    }
    if (!this.announced.has(version)) {
      try {
        await this.gladys.publishSceneEvent(GRID_TRIGGER, {
          published_on: this.publishedOn() ?? '',
          url: this.file.url,
        });
        this.announced.add(version);
        this.failures.succeeded('announce', 'The new grids are announced to the scenes again');
      } catch (err) {
        this.failures.failed(
          'announce',
          `Could not announce the new price grid to the scenes: ${err?.message ?? err}`,
        );
      }
    }
  }

  /** The link of the Documentation page, or null when the page links no EJP grid. */
  async findLink() {
    const response = await this.fetch(DOCUMENTATION_URL, {
      headers: { Accept: 'text/html', 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const link = findGridLink(await response.text());
    if (!link) {
      throw new Error('the page links no EJP price grid any more');
    }
    return link;
  }

  /** The address, ETag and date of the file, without its body. */
  async head(url) {
    const headers = { 'User-Agent': USER_AGENT };
    if (this.file?.url === url && this.file.etag) {
      headers['If-None-Match'] = this.file.etag;
    }
    const response = await this.fetch(url, {
      method: 'HEAD',
      headers,
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (response.status === 304) {
      return this.file;
    }
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const etag = response.headers.get('etag');
    const modified = Date.parse(response.headers.get('last-modified') ?? '');
    if (!etag && !Number.isFinite(modified)) {
      throw new Error('the file has no ETag nor Last-Modified');
    }
    return {
      url,
      etag: etag ?? null,
      last_modified: Number.isFinite(modified) ? new Date(modified).toISOString() : null,
    };
  }

  /** A new EJP contract, or prices changed on one: the user dealt with the grid. */
  endWhenContractsChanged(ejpContracts) {
    const alert = this.alert();
    if (!alert || this.snapshot?.version !== versionOf(this.file)) {
      return;
    }
    const before = this.snapshot.contracts;
    const changed = ejpContracts.some(
      (contract) => before[contract.id] !== JSON.stringify(contract.inputs ?? {}),
    );
    if (changed) {
      this.done = versionOf(this.file);
      this.save();
      logger.info('The EJP contracts changed after the new price grid: its alert ends');
    }
  }

  /** The « C'est fait » button of the widget. */
  markDone() {
    if (this.alert()) {
      this.done = versionOf(this.file);
      this.save();
      logger.info('The new price grid is marked as done from the widget');
    }
  }

  save() {
    this.store.save(GRID_STATE_FILE, {
      checked_at: this.checkedAt,
      file: this.file,
      done: this.done,
      announced: [...this.announced].slice(-20),
      snapshot: this.snapshot,
    });
  }
}
