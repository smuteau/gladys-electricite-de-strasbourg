// -----------------------------------------------------------------------------
// The « Option EJP ÉS » widget (src/widget.js), as a dashboard asks for it,
// with the real days of the 2026-2027 season up to 16/12/2026. Every content
// is checked against the widget vocabulary of the SDK (what Gladys keeps).
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { contractOf, createWorld } from './helpers/world.js';
import { createEjpApi } from './helpers/ejp-api.js';
import { periodAt } from '../src/widget.js';

const SEASON = [
  '2026-11-06',
  '2026-11-09',
  '2026-11-10',
  '2026-11-26',
  '2026-11-27',
  '2026-12-03',
  '2026-12-04',
  '2026-12-07',
  '2026-12-08',
];
const ejpApi = () => createEjpApi({ 2026: { ejp: SEASON, knownUntil: '2026-12-16' } });
const ejpContract = (fields = {}) => contractOf('es-ejp', { valid_from: '2026-11-01', ...fields });
const ejpWorld = (at, fields) =>
  createWorld({ ejpApi: ejpApi(), contracts: [ejpContract(fields)], at });

async function widgetAt(world, instant, language = 'fr') {
  world.clock.ms = Date.parse(instant);
  const content = await world.widget(language);
  assert.deepEqual(validateWidgetContent(content), [], 'the content Gladys keeps');
  return content;
}
const status = (content) =>
  Object.fromEntries(
    content.components
      .find((c) => c.type === 'status')
      .items.map((item) => [item.label, item.value]),
  );

test('16/12/2026 at 10:00: normal hours, 13 EJP days and 92 normal days left', async () => {
  const world = await ejpWorld('2026-12-16T09:00:00Z');
  const content = await widgetAt(world, '2026-12-16T09:00:00Z');
  assert.deepEqual(content, {
    ttl_seconds: 3600,
    components: [
      { type: 'text', variant: 'caption', text: 'Saison 2026-2027 : 9 jours EJP sur 22' },
      { type: 'value', label: 'Prix actuel', value: '0,17894', unit: '€/kWh' },
      {
        type: 'status',
        items: [
          { label: 'En ce moment', value: 'Heures normales', color: 'success' },
          { label: "Aujourd'hui", value: 'Jour normal', color: 'success' },
          { label: 'Demain', value: 'Pas encore connu', color: 'neutral' },
          { label: 'Jours EJP restants', value: 13, color: 'danger' },
          { label: 'Jours normaux restants', value: 92, color: 'success' },
        ],
      },
    ],
  });
});

test('an EJP day: the mobile peak from 7:00 to 1:00 the day after, at its price', async () => {
  const world = await ejpWorld('2026-12-08T07:30:00Z');
  const peak = await widgetAt(world, '2026-12-08T07:30:00Z'); // 8:30 in Paris
  assert.deepEqual(peak.components[1], {
    type: 'value',
    label: 'Prix actuel',
    value: '0,43238',
    unit: '€/kWh',
    color: 'danger',
  });
  assert.deepEqual(status(peak), {
    'En ce moment': "Pointe mobile jusqu'à 1 h",
    "Aujourd'hui": 'Jour EJP',
    Demain: 'Jour normal',
    'Jours EJP restants': 13,
    'Jours normaux restants': 100,
  });
  // 0:30: still the peak of the day before; 2:30: normal hours.
  assert.equal(
    status(await widgetAt(world, '2026-12-08T23:30:00Z'))['En ce moment'],
    "Pointe mobile jusqu'à 1 h",
  );
  const night = await widgetAt(world, '2026-12-09T01:30:00Z');
  assert.equal(status(night)['En ce moment'], 'Heures normales');
  assert.equal(night.components[1].value, '0,17894');
  // 2:00 on an EJP day: the peak comes at 7:00.
  assert.equal(
    status(await widgetAt(world, '2026-12-07T01:00:00Z'))['En ce moment'],
    'Heures normales, pointe à 7 h',
  );
});

test('the period: 7:00 to 1:00 on an EJP day', () => {
  assert.equal(periodAt(7 * 60, 'ejp', 'normal'), 'peak');
  assert.equal(periodAt(6 * 60 + 59, 'ejp', 'normal'), 'peak-at-7');
  assert.equal(periodAt(59, 'normal', 'ejp'), 'peak');
  assert.equal(periodAt(60, 'normal', 'ejp'), 'normal');
  assert.equal(periodAt(12 * 60, undefined, 'ejp'), 'normal');
});

test('the prices are those of the contract in force, not of the grid', async () => {
  const world = await createWorld({
    ejpApi: ejpApi(),
    contracts: [
      ejpContract({ id: 'old', valid_to: '2026-11-30', inputs: { normal_price: 0.1 } }),
      ejpContract({
        id: 'new',
        valid_from: '2026-12-01',
        inputs: { normal_price: 0.2, mobile_peak_price: 0.5 },
      }),
    ],
    at: '2026-12-16T09:00:00Z',
  });
  const content = await widgetAt(world, '2026-12-16T09:00:00Z');
  assert.equal(content.components[1].value, '0,20');
  assert.equal((await widgetAt(world, '2026-12-08T09:00:00Z')).components[1].value, '0,50');
});

test('off season: the price, no count of days', async () => {
  const world = await ejpWorld('2026-06-15T10:00:00Z', { valid_from: '2026-02-01' });
  const content = await widgetAt(world, '2026-06-15T10:00:00Z');
  assert.deepEqual(
    content.components.map((c) => c.text ?? c.label ?? c.type),
    ['Hors saison : les jours EJP reprennent le 1er novembre.', 'Prix actuel', 'status'],
  );
  assert.deepEqual(status(content), {
    'En ce moment': 'Heures normales',
    "Aujourd'hui": 'Jour normal',
    Demain: 'Jour normal',
  });
});

test('in English, with the English number format', async () => {
  const world = await ejpWorld('2026-12-16T09:00:00Z');
  const content = await widgetAt(world, '2026-12-16T09:00:00Z', 'en');
  assert.equal(content.components[0].text, 'Season 2026-2027: 9 EJP days of 22');
  assert.deepEqual(content.components[1], {
    type: 'value',
    label: 'Current price',
    value: '0.17894',
    unit: '€/kWh',
  });
  assert.deepEqual(status(content), {
    Now: 'Normal hours',
    Today: 'Normal day',
    Tomorrow: 'Not known yet',
    'EJP days left': 13,
    'Normal days left': 92,
  });
});

test('the reload follows the day: 1:00, 7:00, 16:00, midnight, every 10 minutes while tomorrow is awaited', async () => {
  const world = await ejpWorld('2026-12-16T09:00:00Z');
  const ttl = async (instant) => (await widgetAt(world, instant)).ttl_seconds;
  assert.equal(await ttl('2026-12-16T09:00:00Z'), 3600); // 10:00
  assert.equal(await ttl('2026-12-16T14:50:00Z'), 605); // 15:50
  assert.equal(await ttl('2026-12-16T15:30:00Z'), 600); // 16:30, tomorrow not known
  assert.equal(await ttl('2026-12-15T23:30:00Z'), 1805); // 0:30
});

test('no EJP contract, or the contracts not read yet: a message', async () => {
  const world = await createWorld({ at: '2026-12-16T09:00:00Z' });
  const content = await widgetAt(world, '2026-12-16T09:00:00Z');
  assert.equal(content.components[0].text, 'Aucun contrat EJP');
  assert.match(content.components[1].text, /ÉS Tarif réglementé – EJP/);

  const early = await createWorld({ connect: false });
  assert.equal(
    (await widgetAt(early, '2026-12-16T09:00:00Z')).components[0].text,
    'Lecture des contrats…',
  );
});

test('Gladys reloads the widget when a day changes, not at every sync', async () => {
  const world = await ejpWorld('2026-12-16T09:00:00Z');
  const refreshes = () => world.gladys.fake.widgetRefreshes.length;
  const first = refreshes();
  assert.ok(first >= 1);
  await world.at('2026-12-16T09:10:00Z');
  assert.equal(refreshes(), first);

  await world.gladys.fake.sceneAction('declare_ejp_day', { day: 'tomorrow', value: 'ejp' });
  assert.equal(refreshes(), first + 1);
  assert.equal(status(await widgetAt(world, '2026-12-16T09:20:00Z')).Demain, 'Jour EJP');
});

test('today and tomorrow are read back from es-ejp-days: the widget shows what Gladys bills', async () => {
  const world = await ejpWorld('2026-12-08T07:30:00Z');
  assert.equal(status(await widgetAt(world, '2026-12-08T07:30:00Z'))["Aujourd'hui"], 'Jour EJP');

  // Gladys lost the day (not sent yet): normal day, normal price.
  const calendar = world.gladys.fake.energyCalendars['es-ejp-days'];
  world.gladys.fake.energyCalendars['es-ejp-days'] = calendar.filter(
    (entry) => !entry.starts_at.startsWith('2026-12-08'),
  );
  const lost = await widgetAt(world, '2026-12-08T07:30:00Z');
  assert.equal(status(lost)["Aujourd'hui"], 'Jour normal');
  assert.equal(status(lost)['En ce moment'], 'Heures normales');
  assert.equal(lost.components[1].value, '0,17894');
  // The count of the season stays the one of ÉS.
  assert.equal(lost.components[0].text, 'Saison 2026-2027 : 9 jours EJP sur 22');

  // Gladys cannot be asked: what the integration knows.
  world.gladys.getEnergyCalendar = async () => {
    throw new Error('Gladys is restarting');
  };
  assert.equal(status(await widgetAt(world, '2026-12-08T07:30:00Z'))["Aujourd'hui"], 'Jour EJP');
});

const DAYS_2027 = [
  '2027-01-05',
  '2027-01-06',
  '2027-01-07',
  '2027-01-08',
  '2027-01-11',
  '2027-01-12',
  '2027-01-13',
  '2027-02-08',
  '2027-02-09',
  '2027-03-01',
  '2027-03-02',
  '2027-03-03',
  '2027-03-04',
];

test('the 22 EJP days are over: a message, and the next days can only be normal', async () => {
  const world = await createWorld({
    ejpApi: createEjpApi({
      2026: { ejp: SEASON },
      2027: { ejp: DAYS_2027, knownUntil: '2027-03-10' },
    }),
    contracts: [ejpContract()],
    at: '2027-03-10T15:30:00Z', // 16:30 in Paris, tomorrow not published yet
  });
  const content = await widgetAt(world, '2027-03-10T15:30:00Z');
  assert.equal(
    content.components[0].text,
    "Plus d'inquiétude : les 22 jours EJP de la saison sont passés !",
  );
  assert.equal(content.components[1].value, '0,17894');
  assert.equal(status(content).Demain, 'Jour normal');
  assert.equal(status(content)['Jours EJP restants'], 0);
  assert.equal(status(content)['Jours normaux restants'], 21);
  // Nothing is awaited any more: no reload every 10 minutes.
  assert.equal(content.ttl_seconds, 3600);
  assert.equal(
    (await widgetAt(world, '2027-03-10T15:30:00Z', 'en')).components[0].text,
    'No more worries: the 22 EJP days of the season are over!',
  );
});

test('the message waits for the end of the last EJP day, its peak included', async () => {
  const world = await createWorld({
    ejpApi: createEjpApi({
      2026: { ejp: SEASON },
      2027: { ejp: DAYS_2027, knownUntil: '2027-03-05' },
    }),
    contracts: [ejpContract()],
    at: '2027-03-04T09:00:00Z', // 10:00 in Paris, the 22nd EJP day
  });
  const lastDay = await widgetAt(world, '2027-03-04T09:00:00Z');
  assert.equal(lastDay.components[0].text, 'Saison 2026-2027 : 22 jours EJP sur 22');
  assert.equal(status(lastDay)["Aujourd'hui"], 'Jour EJP');
  assert.equal(status(lastDay).Demain, 'Jour normal');
  // 0:30: still its peak.
  const night = await widgetAt(world, '2027-03-04T23:30:00Z');
  assert.equal(status(night)['En ce moment'], "Pointe mobile jusqu'à 1 h");
  assert.equal(night.components[0].text, 'Saison 2026-2027 : 22 jours EJP sur 22');
  // 2:00: over.
  const after = await widgetAt(world, '2027-03-05T01:00:00Z');
  assert.equal(
    after.components[0].text,
    "Plus d'inquiétude : les 22 jours EJP de la saison sont passés !",
  );
});

test('in German and in Spanish', async () => {
  const world = await ejpWorld('2026-12-08T07:30:00Z');
  const de = await widgetAt(world, '2026-12-08T07:30:00Z', 'de');
  assert.equal(de.components[0].text, 'Saison 2026-2027: 9 von 22 EJP-Tagen');
  assert.equal(de.components[1].value, '0,43238');
  assert.deepEqual(status(de), {
    Jetzt: 'Mobile Spitzenzeit bis 1 Uhr',
    Heute: 'EJP-Tag',
    Morgen: 'Normaler Tag',
    'Verbleibende EJP-Tage': 13,
    'Verbleibende Normaltage': 100,
  });
  const es = await widgetAt(world, '2026-12-08T07:30:00Z', 'es');
  assert.equal(es.components[0].text, 'Temporada 2026-2027: 9 días EJP de 22');
  assert.deepEqual(status(es), {
    Ahora: 'Punta móvil hasta la 1:00',
    Hoy: 'Día EJP',
    Mañana: 'Día normal',
    'Días EJP restantes': 13,
    'Días normales restantes': 100,
  });
});

test('with ejp.es.fr turned off: a day no scene declared is not known yet, a declared one is', async () => {
  const world = await createWorld({
    ejpApi: ejpApi(),
    config: { ejp_online: false },
    contracts: [ejpContract()],
    at: '2026-12-16T09:00:00Z',
  });
  const before = await widgetAt(world, '2026-12-16T09:00:00Z');
  assert.equal(status(before)["Aujourd'hui"], 'Pas encore connu');
  // Billed in normal hours all the same.
  assert.equal(before.components[1].value, '0,17894');
  await world.gladys.fake.sceneAction('declare_ejp_day', { day: 'today', value: 'normal' });
  assert.equal(status(await widgetAt(world, '2026-12-16T09:00:00Z'))["Aujourd'hui"], 'Jour normal');
});
