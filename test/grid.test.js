// -----------------------------------------------------------------------------
// The watch of the ÉS price grid (src/grid.js): once a day while an EJP
// contract exists, against a fake es.fr (test/helpers/es-site.js), the alert
// on the widget, the « Nouvelle grille tarifaire ÉS » trigger, and the end of
// the alert. No network.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contractOf, createMemoryStore, createWorld } from './helpers/world.js';
import { createEsSite, SHIPPED } from './helpers/es-site.js';
import { findGridLink, isNewGrid } from '../src/grid.js';

const FILE = SHIPPED.url.split('/').at(-1);
const RENAMED = SHIPPED.url.replace('2026.02.01', '2027.02.01');
const ejpContract = (fields = {}) => contractOf('es-ejp', { valid_from: '2026-11-01', ...fields });
const gridEvents = (world) =>
  world.gladys.fake.sceneEvents.filter((event) => event.key === 'ejp_grid_published');
const gridRow = (content) =>
  content.components
    .find((c) => c.type === 'status')
    .items.find((item) => item.label === 'Tarifs ÉS');

test('the link of the EJP grid on the Documentation page: the EXTINCTION file, never the SMS service', () => {
  const html = `
    <a href="/sites/default/files/documents/TRV.pdf">Tarif Bleu</a>
    <a href="/sites/default/files/documents/Info-EJP-par-sms-Conditions-Generales-du-Service.pdf">SMS</a>
    <a href="/sites/default/files/documents/2027.02.01_PART_EXTINCTION_BASE_EJP.pdf">EJP &amp; Base</a>`;
  assert.equal(findGridLink(html), RENAMED);
  assert.equal(findGridLink('<a href="/TRV.pdf">Tarif Bleu</a>'), null);
});

test('a grid is new when it was modified after the one shipped, else when its address or ETag changes', () => {
  assert.equal(isNewGrid({ ...SHIPPED }), false);
  assert.equal(isNewGrid({ ...SHIPPED, last_modified: '2027-02-03T09:00:00Z' }), true);
  assert.equal(isNewGrid({ ...SHIPPED, last_modified: '2026-02-01T09:00:00Z' }), false);
  // The dates decide: the same file under another address is not a new grid.
  assert.equal(isNewGrid({ ...SHIPPED, url: RENAMED }), false);
  assert.equal(
    isNewGrid({ ...SHIPPED, url: RENAMED, last_modified: '2027-02-02T08:00:00Z' }),
    true,
  );
  // Without dates: the address, then the ETag.
  const undated = { ...SHIPPED, last_modified: null };
  assert.equal(isNewGrid({ ...undated, url: RENAMED }, undated), true);
  assert.equal(isNewGrid({ ...undated, etag: '"new"' }, undated), true);
  assert.equal(isNewGrid({ ...undated }, undated), false);
  // A release that ships the new grid ends the alert, under the same address
  // or another one: the old file last seen is no new grid either.
  const shipped = { ...SHIPPED, last_modified: '2027-02-03T09:00:00Z', etag: '"new"' };
  assert.equal(isNewGrid({ ...shipped }, shipped), false);
  const renamed = { url: RENAMED, last_modified: '2027-02-03T09:00:00Z', etag: '"renamed"' };
  assert.equal(isNewGrid({ ...renamed }, renamed), false);
  assert.equal(isNewGrid({ ...SHIPPED }, renamed), false);
  assert.equal(isNewGrid(null), false);
});

test('without an EJP contract, es.fr is never called', async () => {
  const world = await createWorld({ at: '2026-12-16T09:00:00Z' });
  assert.deepEqual(world.esSite.calls, []);
});

test('once a day: the page and a HEAD of the file, then 304 while it does not change', async () => {
  const world = await createWorld({ contracts: [ejpContract()], at: '2026-12-16T09:00:00Z' });
  assert.deepEqual(world.esSite.asked(), ['GET page', `HEAD ${FILE}`]);
  assert.equal(world.service.grid.alert(), null);

  await world.at('2026-12-16T20:00:00Z');
  assert.deepEqual(world.esSite.asked(), []);

  await world.at('2026-12-17T09:00:00Z');
  assert.equal(world.esSite.calls[1].ifNoneMatch, SHIPPED.etag);
  assert.deepEqual(world.esSite.asked(), ['GET page', `HEAD ${FILE}`]);
  assert.equal(world.service.grid.alert(), null);
  assert.equal(gridRow(await world.widget()), undefined);
  assert.deepEqual(gridEvents(world), []);
});

test('a new grid under the same name: the alert on the widget and one scene event', async () => {
  const world = await createWorld({ contracts: [ejpContract()], at: '2027-02-02T09:00:00Z' });
  world.esSite.files[SHIPPED.url] = { etag: '"new"', last_modified: '2027-02-03T09:00:00Z' };
  const refreshes = world.gladys.fake.widgetRefreshes.length;

  await world.at('2027-02-03T10:00:00Z');
  assert.deepEqual(world.service.grid.alert(), { url: SHIPPED.url, published_on: '2027-02-03' });
  assert.deepEqual(gridEvents(world), [
    { key: 'ejp_grid_published', data: { published_on: '2027-02-03', url: SHIPPED.url } },
  ]);
  assert.ok(world.gladys.fake.widgetRefreshes.length > refreshes);

  const content = await world.widget();
  assert.deepEqual(gridRow(content), {
    label: 'Tarifs ÉS',
    value: 'Nouvelle grille du 3 févr. 2027',
    color: 'warning',
  });
  assert.match(content.components.find((c) => c.variant === 'body').text, /nouvelle grille/);
  assert.deepEqual(
    content.components.filter((c) => c.type === 'button'),
    [
      { type: 'button', label: 'Voir la grille', icon: 'file-text', link: { url: SHIPPED.url } },
      {
        type: 'button',
        label: "C'est fait",
        icon: 'check',
        style: 'primary',
        action: { key: 'grid_done' },
      },
    ],
  );

  // The next days: still shown, announced once.
  await world.at('2027-02-04T10:00:00Z');
  await world.at('2027-02-05T10:00:00Z');
  assert.equal(gridEvents(world).length, 1);
  assert.ok(gridRow(await world.widget()));
});

test('the date of the new grid reuses one formatter per language', async (t) => {
  const world = await createWorld({
    esSite: createEsSite({
      files: { [SHIPPED.url]: { etag: '"new"', last_modified: '2027-02-03T09:00:00Z' } },
    }),
    contracts: [ejpContract()],
    at: '2027-02-03T10:00:00Z',
  });
  const french = gridRow(await world.widget());
  assert.equal(french.value, 'Nouvelle grille du 3 févr. 2027');
  await world.widget('de');

  const created = t.mock.method(Intl, 'DateTimeFormat');
  assert.deepEqual(gridRow(await world.widget()), french);
  const german = (await world.widget('de')).components.find((c) => c.type === 'status').items;
  assert.ok(german.some((item) => item.value === 'Neue Tabelle vom 03.02.2027'));
  assert.equal(created.mock.callCount(), 0);
});

test("« C'est fait » ends the alert, for good", async () => {
  const store = createMemoryStore();
  const esSite = createEsSite({
    files: { [SHIPPED.url]: { etag: '"new"', last_modified: '2027-02-03T09:00:00Z' } },
  });
  const world = await createWorld({
    store,
    esSite,
    contracts: [ejpContract()],
    at: '2027-02-03T10:00:00Z',
  });
  assert.ok(world.service.grid.alert());

  const ack = await world.gladys.fake.widgetAction('ejp', 'grid_done');
  assert.equal(ack.success, true);
  assert.equal(world.service.grid.alert(), null);
  assert.equal(gridRow(await world.widget()), undefined);

  // A restart: neither the alert nor the scene event come back.
  const again = await createWorld({
    store,
    esSite,
    contracts: [ejpContract()],
    at: '2027-02-04T10:00:00Z',
  });
  assert.equal(again.service.grid.alert(), null);
  assert.equal(gridEvents(again).length, 0);

  const unknown = await world.gladys.fake.widgetAction('ejp', 'something_else');
  assert.equal(unknown.success, false);
});

test('a new EJP contract, or new prices on one, end the alert', async () => {
  const site = () =>
    createEsSite({
      files: { [SHIPPED.url]: { etag: '"new"', last_modified: '2027-02-03T09:00:00Z' } },
    });
  const world = await createWorld({
    esSite: site(),
    contracts: [ejpContract()],
    at: '2027-02-03T10:00:00Z',
  });
  assert.ok(world.service.grid.alert());
  world.gladys.fake.energyContracts = [
    ejpContract({ valid_to: '2027-01-31' }),
    ejpContract({ id: 'contract-2027', valid_from: '2027-02-01', inputs: { normal_price: 0.18 } }),
  ];
  await world.at('2027-02-03T10:10:00Z');
  assert.equal(world.service.grid.alert(), null);

  const other = await createWorld({
    esSite: site(),
    contracts: [ejpContract()],
    at: '2027-02-03T10:00:00Z',
  });
  assert.ok(other.service.grid.alert());
  other.gladys.fake.energyContracts = [ejpContract({ inputs: { mobile_peak_price: 0.45 } })];
  await other.at('2027-02-03T10:10:00Z');
  assert.equal(other.service.grid.alert(), null);
});

test('a renamed file is found through the page; a page down falls back to the last address', async () => {
  const renamed = await createWorld({
    esSite: createEsSite({
      files: {
        [SHIPPED.url]: { etag: SHIPPED.etag, last_modified: SHIPPED.last_modified },
        [RENAMED]: { etag: '"renamed"', last_modified: '2027-02-02T08:00:00Z' },
      },
      links: [RENAMED],
    }),
    contracts: [ejpContract()],
    at: '2027-02-03T10:00:00Z',
  });
  assert.deepEqual(renamed.esSite.asked(), [
    'GET page',
    'HEAD 2027.02.01_PART_EXTINCTION_BASE_EJP.pdf',
  ]);
  assert.deepEqual(renamed.service.grid.alert(), { url: RENAMED, published_on: '2027-02-02' });

  const down = await createWorld({
    esSite: createEsSite({
      files: { [SHIPPED.url]: { etag: '"new"', last_modified: '2027-02-03T09:00:00Z' } },
      page: 503,
    }),
    contracts: [ejpContract()],
    at: '2027-02-03T10:00:00Z',
  });
  assert.deepEqual(down.esSite.asked(), ['GET page', `HEAD ${FILE}`]);
  assert.ok(down.service.grid.alert());

  // Nothing answers: no alert, the EJP days go on.
  const offline = await createWorld({
    esSite: createEsSite({ files: {}, page: new Error('ENOTFOUND') }),
    contracts: [ejpContract()],
    at: '2027-02-03T10:00:00Z',
  });
  assert.equal(offline.service.grid.alert(), null);
  assert.equal(offline.service.ejp.status, 'ok');
});
