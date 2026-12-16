// -----------------------------------------------------------------------------
// A fake es.fr for the tests: the Documentation page and its PDF files, as
// read on 16/12/2026. The page links the files by relative addresses; a file
// answers HEAD with its ETag and Last-Modified, or 304 to an If-None-Match of
// its ETag. The fetch records its calls. No network.
// -----------------------------------------------------------------------------

import { DOCUMENTATION_URL } from '../../src/grid.js';
import { EJP } from '../../src/templates.js';

export const SHIPPED = EJP.document;
const ORIGIN = new URL(DOCUMENTATION_URL).origin;
const SMS = `${ORIGIN}/sites/default/files/documents/Info-EJP-par-sms-Conditions-Generales-du-Service.pdf`;

/** The Documentation page: the links of the files given, relative like on es.fr. */
export function documentationPage(urls) {
  const links = urls
    .map((url) => `<li><a href="${url.replace(ORIGIN, '')}">Grille</a></li>`)
    .join('\n');
  return `<!doctype html><html><body><h2>Grilles tarifaires des tarifs en extinction (EJP &amp; Base)</h2><ul>${links}</ul></body></html>`;
}

/**
 * @param {object} [options]
 * @param {object} [options.files] url → { etag, last_modified }; the grid shipped by default
 * @param {Array} [options.links] the files the page links; all of them by default
 * @param {number|Error} [options.page] what the page answers: 200, a status, or a network error
 */
export function createEsSite({
  files = { [SHIPPED.url]: { etag: SHIPPED.etag, last_modified: SHIPPED.last_modified } },
  links,
  page = 200,
} = {}) {
  const site = {
    files,
    links: links ?? [...Object.keys(files), SMS],
    page,
    calls: [],
    async fetch(url, init = {}) {
      const method = init.method ?? 'GET';
      site.calls.push({ url, method, ifNoneMatch: init.headers?.['If-None-Match'] ?? null });
      if (url === DOCUMENTATION_URL) {
        if (site.page instanceof Error) {
          throw site.page;
        }
        if (site.page !== 200) {
          return { ok: false, status: site.page, text: async () => '' };
        }
        return { ok: true, status: 200, text: async () => documentationPage(site.links) };
      }
      const file = site.files[url];
      if (!file) {
        return { ok: false, status: 404, headers: new Headers() };
      }
      if (init.headers?.['If-None-Match'] === file.etag) {
        return { ok: false, status: 304, headers: new Headers() };
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers({
          etag: file.etag,
          'last-modified': new Date(file.last_modified).toUTCString(),
        }),
      };
    },
    /** The calls since the last one: "GET page", "HEAD <file name>". */
    asked() {
      const calls = site.calls.map(({ url, method }) =>
        url === DOCUMENTATION_URL ? `${method} page` : `${method} ${url.split('/').at(-1)}`,
      );
      site.calls = [];
      return calls;
    },
  };
  return site;
}
