// -----------------------------------------------------------------------------
// The EJP days (src/ejp.js): read from a fake ejp.es.fr, published to the
// `es-ejp-days` calendar of the fake Gladys, announced to the scenes, and
// declared by the scene action. No network.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contractOf, createMemoryStore, createWorld } from './helpers/world.js';
import { createEjpApi } from './helpers/ejp-api.js';
import { declaredDate, parseYear, seasonOf } from '../src/ejp.js';

const ejpContract = (fields = {}) => contractOf('es-ejp', { valid_from: '2026-11-01', ...fields });
const events = (world) =>
  world.gladys.fake.sceneEvents.filter((event) => event.key === 'ejp_day_announced');

test('ejp.es.fr: the days of the year asked, the unknown ones and those of other months left out', () => {
  const body = {
    type: 'ejp',
    year: 2026,
    today: '2026-12-16',
    years: [{ year: 2026, available: true }],
    months: [
      {
        month: 1,
        key: '2026-01',
        label: 'Janvier',
        red_days: 5,
        days: [
          { date: '2025-12-29', day: 29, color: 'NORMAL', color_key: 'normal', in_month: false },
          { date: '2026-01-05', day: 5, color: 'EJP', color_key: 'ejp', in_month: true },
          { date: '2026-01-06', day: 6, color: 'NORMAL', color_key: 'normal', in_month: true },
        ],
      },
      {
        month: 12,
        key: '2026-12',
        days: [{ date: '2026-12-17', day: 17, color: null, color_key: null, in_month: true }],
      },
    ],
  };
  assert.deepEqual(
    [...parseYear(body, 2026)],
    [
      ['2026-01-05', 'ejp'],
      ['2026-01-06', 'normal'],
    ],
  );
  assert.throws(() => parseYear(body, 2025), /EJP days of 2025/);
  assert.throws(() => parseYear({ ...body, type: 'tempo' }, 2026));
  assert.throws(() => parseYear('<html>', 2026));
});

test('the season runs from 1 November to 31 March; "today" is the EJP day in progress', () => {
  assert.deepEqual(seasonOf('2026-12-16'), { from: '2026-11-01', to: '2027-03-31' });
  assert.deepEqual(seasonOf('2027-02-01'), { from: '2026-11-01', to: '2027-03-31' });
  assert.equal(seasonOf('2026-06-01'), null);
  // 00:30 in Paris: the peak of the day before runs until 1:00.
  assert.equal(declaredDate('today', Date.parse('2026-12-16T23:30:00Z')), '2026-12-16');
  assert.equal(declaredDate('today', Date.parse('2026-12-17T00:30:00Z')), '2026-12-17');
  assert.equal(declaredDate('today', Date.parse('2026-12-17T05:45:00Z')), '2026-12-17');
  assert.equal(declaredDate('tomorrow', Date.parse('2026-12-16T15:00:00Z')), '2026-12-17');
});

test('without an EJP contract, ejp.es.fr is never called', async () => {
  const ejpApi = createEjpApi({ 2026: { ejp: ['2026-12-07'] } });
  const world = await createWorld({ ejpApi, at: '2026-12-16T10:00:00Z' });
  assert.deepEqual(ejpApi.calls, []);
  assert.deepEqual(world.ejpDays(), {});
  assert.equal(world.service.ejp.status, 'idle');
});

test('the EJP days are published from the first day of the contract, the past years read once', async () => {
  const ejpApi = createEjpApi({
    2025: { ejp: ['2025-01-10', '2025-11-20', '2025-12-29'] },
    2026: { ejp: ['2026-01-05', '2026-12-07', '2026-12-08'], knownUntil: '2026-12-16' },
  });
  const store = createMemoryStore();
  const world = await createWorld({
    ejpApi,
    store,
    contracts: [ejpContract({ valid_from: '2025-12-28' })],
    at: '2026-12-16T10:00:00Z',
  });
  assert.deepEqual(ejpApi.asked(), [2025, 2026]);
  assert.deepEqual(world.ejpDays(), {
    '2025-12-29': 'ejp',
    '2026-01-05': 'ejp',
    '2026-12-07': 'ejp',
    '2026-12-08': 'ejp',
  });
  assert.equal(world.service.ejp.status, 'ok');
  // The holidays still go to their own calendar.
  assert.ok(world.holidays().includes('2026-11-11'));

  // A restart: 2025 is over, only the current year is read again.
  await createWorld({
    ejpApi,
    store,
    contracts: [ejpContract({ valid_from: '2025-12-28' })],
    at: '2026-12-16T10:30:00Z',
  });
  assert.deepEqual(ejpApi.asked(), [2026]);
});

test('« Jour EJP annoncé » fires once, when ejp.es.fr publishes the next day after 16:00', async () => {
  const ejpApi = createEjpApi({
    2026: { ejp: ['2026-11-06', '2026-12-07', '2026-12-08'], knownUntil: '2026-12-16' },
  });
  const world = await createWorld({
    ejpApi,
    contracts: [ejpContract()],
    at: '2026-12-16T14:00:00Z', // 15:00 in Paris
  });
  assert.deepEqual(ejpApi.asked(), [2026]);
  assert.deepEqual(events(world), []);

  // 16:10: the next day is not known yet, read at every sync.
  await world.at('2026-12-16T15:10:00Z');
  assert.deepEqual(ejpApi.asked(), [2026]);
  ejpApi.years[2026] = {
    ejp: ['2026-11-06', '2026-12-07', '2026-12-08', '2026-12-17'],
    knownUntil: '2026-12-17',
  };
  await world.at('2026-12-16T15:20:00Z');
  assert.deepEqual(ejpApi.asked(), [2026]);
  assert.deepEqual(events(world), [
    {
      key: 'ejp_day_announced',
      data: { date: '2026-12-17', is_tomorrow: true, season_count: 4, days_left: 18 },
    },
  ]);
  assert.equal(world.ejpDays()['2026-12-17'], 'ejp');

  // Known: the next reads come every hour, and announce nothing again.
  await world.at('2026-12-16T15:30:00Z');
  assert.deepEqual(ejpApi.asked(), []);
  await world.at('2026-12-16T16:30:00Z');
  assert.deepEqual(ejpApi.asked(), [2026]);
  await world.at('2026-12-17T06:30:00Z');
  assert.equal(events(world).length, 1);
});

test('out of the season, ejp.es.fr is read once a day', async () => {
  const ejpApi = createEjpApi({ 2026: { ejp: [], knownUntil: '2026-06-10' } });
  const world = await createWorld({
    ejpApi,
    contracts: [ejpContract({ valid_from: '2026-06-01' })],
    at: '2026-06-10T08:00:00Z',
  });
  assert.deepEqual(ejpApi.asked(), [2026]);
  await world.at('2026-06-10T15:00:00Z');
  assert.deepEqual(ejpApi.asked(), []);
  await world.at('2026-06-11T08:10:00Z');
  assert.deepEqual(ejpApi.asked(), [2026]);
});

test('a day ejp.es.fr turns back to normal is published normal', async () => {
  const ejpApi = createEjpApi({
    2026: { ejp: ['2026-12-07', '2026-12-15'], knownUntil: '2026-12-16' },
  });
  const world = await createWorld({
    ejpApi,
    contracts: [ejpContract()],
    at: '2026-12-16T10:00:00Z',
  });
  assert.equal(world.ejpDays()['2026-12-15'], 'ejp');
  ejpApi.years[2026] = { ejp: ['2026-12-07'], knownUntil: '2026-12-16' };
  await world.at('2026-12-16T11:10:00Z');
  assert.deepEqual(world.ejpDays(), { '2026-12-07': 'ejp', '2026-12-15': 'normal' });
});

test('« Déclarer un jour EJP »: the day of the meter wins over ejp.es.fr, both ways', async () => {
  const ejpApi = createEjpApi({ 2026: { ejp: ['2026-12-07'], knownUntil: '2026-12-16' } });
  const world = await createWorld({
    ejpApi,
    contracts: [ejpContract()],
    at: '2026-12-16T06:30:00Z', // 07:30 in Paris
  });
  const ack = await world.gladys.fake.sceneAction('declare_ejp_day', {
    day: 'today',
    value: 'ejp',
  });
  assert.deepEqual(ack.data.outputs, { date: '2026-12-16', value: 'ejp', season_count: 2 });
  assert.equal(world.ejpDays()['2026-12-16'], 'ejp');
  // ejp.es.fr says normal: the declared day stays, and is not announced.
  await world.at('2026-12-16T08:00:00Z');
  assert.equal(world.ejpDays()['2026-12-16'], 'ejp');
  assert.deepEqual(events(world), []);

  // The meter got no signal: a normal day, though ejp.es.fr says EJP.
  ejpApi.years[2026] = { ejp: ['2026-12-07', '2026-12-17'], knownUntil: '2026-12-17' };
  world.clock.ms = Date.parse('2026-12-17T08:00:00Z');
  await world.gladys.fake.sceneAction('declare_ejp_day', { day: 'today', value: 'normal' });
  assert.equal(world.ejpDays()['2026-12-17'], 'normal');
  await world.at('2026-12-17T09:10:00Z');
  assert.equal(world.ejpDays()['2026-12-17'], 'normal');

  // Tomorrow, and the default fields (today, EJP day).
  await world.gladys.fake.sceneAction('declare_ejp_day', { day: 'tomorrow', value: 'ejp' });
  assert.equal(world.ejpDays()['2026-12-18'], 'ejp');
  world.clock.ms = Date.parse('2026-12-18T23:30:00Z'); // 00:30 on the 19th
  const late = await world.gladys.fake.sceneAction('declare_ejp_day', {});
  assert.equal(late.data.outputs.date, '2026-12-18');
});

test('with ejp.es.fr turned off, only the scenes declare the days; turned on again, it is read', async () => {
  const ejpApi = createEjpApi({ 2026: { ejp: ['2026-12-07'], knownUntil: '2026-12-16' } });
  const world = await createWorld({
    ejpApi,
    config: { ejp_online: false },
    contracts: [ejpContract()],
    at: '2026-12-16T10:00:00Z',
  });
  assert.deepEqual(ejpApi.asked(), []);
  await world.gladys.fake.sceneAction('declare_ejp_day', { day: 'today', value: 'ejp' });
  assert.deepEqual(world.ejpDays(), { '2026-12-16': 'ejp' });
  assert.deepEqual(ejpApi.asked(), []);

  await world.gladys.fake.configUpdated({ ejp_online: true });
  await world.service.queue;
  assert.deepEqual(ejpApi.asked(), [2026]);
  assert.deepEqual(world.ejpDays(), { '2026-12-07': 'ejp', '2026-12-16': 'ejp' });
});

test('ejp.es.fr down: nothing breaks, the days already known stay, the next read catches up', async () => {
  const ejpApi = createEjpApi({ 2026: 500 });
  const world = await createWorld({
    ejpApi,
    contracts: [ejpContract()],
    at: '2026-12-16T10:00:00Z',
  });
  assert.deepEqual(world.ejpDays(), {});
  assert.ok(world.holidays().includes('2026-11-11'));
  ejpApi.years[2026] = new Error('getaddrinfo ENOTFOUND ejp.es.fr');
  await world.at('2026-12-16T11:10:00Z');
  ejpApi.years[2026] = { ejp: ['2026-12-07'], knownUntil: '2026-12-16' };
  await world.at('2026-12-16T12:20:00Z');
  assert.deepEqual(world.ejpDays(), { '2026-12-07': 'ejp' });
  ejpApi.years[2026] = 500;
  await world.at('2026-12-16T13:30:00Z');
  assert.deepEqual(world.ejpDays(), { '2026-12-07': 'ejp' });
});

test('a restored database gets the days around today again, not the whole history', async () => {
  const ejpApi = createEjpApi({
    2026: { ejp: ['2026-12-07', '2026-12-15'], knownUntil: '2026-12-16' },
  });
  const store = createMemoryStore();
  await createWorld({ ejpApi, store, contracts: [ejpContract()], at: '2026-12-16T10:00:00Z' });
  const restored = await createWorld({
    ejpApi,
    store,
    contracts: [ejpContract()],
    at: '2026-12-16T10:05:00Z',
  });
  assert.deepEqual(restored.ejpDays(), { '2026-12-15': 'ejp' });
});
