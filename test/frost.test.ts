import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { beregn } from '../src/beregn.ts';
import { les, skriv } from '../src/fil.ts';
import { hentVaer, lesObservasjoner } from '../src/frost.ts';
import { lesRaa, type Oppsett } from '../src/hent.ts';
import { lagRapport } from '../src/rapport.ts';
import { DOGNNEDBOR, ELEMENT, Vaerarkiv } from '../src/vaer.ts';
import type { FrostRad, Medlemmer, Stasjon } from '../src/typer.ts';
import { akt, konfig } from './hjelp.ts';

const TIME = 3_600_000, naa = Date.parse('2026-04-20T12:20:00Z');
let server: Server, rot: string, o: Oppsett, ut: string, sporringer: URL[], ventet: number[], etter: boolean, feil: (u: URL) => number | null;
const STASJONER = [['SN1', 5.33, 60.39, 12], ['SN2', 5.23, 60.29, 48], ['SN3', 5.39, 60.38, 605], ['SN4', 5.4, 60.45, 30], ['SN5', 5.3, 60.35, 20], ['SN9', 10.7, 59.9, 94]] as const;
const regn = (t: number) => Math.floor(t / TIME) * 7919 % 11 < 3 ? (Math.floor(t / TIME) * 31 % 17) / 10 : 0; // Regn i timen som starter ved t.
beforeEach(async () => {
  ut = ''; sporringer = []; ventet = []; etter = false; feil = () => null; rot = mkdtempSync(join(tmpdir(), 'frost-'));
  server = createServer((req, res) => {
    const u = new URL(req.url!, 'http://x'), q = u.searchParams, svar = (s: number, data?: unknown) => res.writeHead(s, s === 503 ? { 'Retry-After': '7' } : {}).end(JSON.stringify({ data })); sporringer.push(u);
    if (req.headers.authorization !== `Basic ${Buffer.from('frost-hemmelig:').toString('base64')}`) return svar(401);
    const f = feil(u); if (f) return svar(f);
    if (u.pathname.startsWith('/sources')) return svar(200, STASJONER.map(([id, lon, lat, masl]) => ({ '@type': 'SensorSystem', id, name: id, masl, geometry: { '@type': 'Point', coordinates: [lon, lat] } })));
    const ider = q.get('sources')!.split(','), el = q.get('elements')!.split(',');
    if (u.pathname.includes('availableTimeSeries')) return svar(200, ider.flatMap(id => el.flatMap(e => id === 'SN5' && e === ELEMENT.nedbor ? [] : [{ sourceId: `${id}:0`, elementId: e, timeResolution: id === 'SN2' ? 'PT10M' : 'PT1H' }])));
    const [a, b] = q.get('referencetime')!.split('/').map(x => Date.parse(x)), rader: FrostRad[] = [];
    if (el[0] === DOGNNEDBOR) {
      for (const id of ider) for (let t = a; t < b; t += 24 * TIME) rader.push({ sourceId: `${id}:0`, referenceTime: new Date(t).toISOString(), observations: [{ elementId: DOGNNEDBOR, timeOffset: 'PT6H', qualityCode: 0, value: Array.from({ length: 24 }, (_, i) => regn(t + (i - 18) * TIME)).reduce((x, y) => x + y) }] });
    } else {
      const steg = q.get('timeresolutions') === 'PT10M' ? TIME / 6 : TIME;
      for (let t = a; t < Math.min(b, naa); t += steg) rader.push({ sourceId: `${ider[0]}:0`, referenceTime: new Date(t).toISOString(), observations: el.map(e => ({ elementId: e, timeOffset: 'PT0H', qualityCode: 0, value: e === ELEMENT.nedbor ? regn(etter ? t : t - TIME) || -1 : e === ELEMENT.temp ? 13 : 4 })) });
    }
    svar(200, rader);
  });
  await new Promise<void>(f => server.listen(0, 'localhost', f));
  o = { rot, data: join(rot, 'data'), logg: s => { ut += s + '\n'; }, konfig: { ...konfig, frost: { api: `http://localhost:${(server.address() as AddressInfo).port}` } }, m: { adresser: konfig.strava, naa: () => naa, vent: async ms => { ventet.push(ms); } } };
  writeFileSync(join(rot, '.env'), 'FROST_ID="frost-hemmelig"\n'); skriv(join(rot, 'medlemmer.json'), { A: { navn: 'A', med: true }, B: { navn: 'B', med: false } });
  const turer = (sted: number[], n: number) => Array.from({ length: n }, (_, i) => akt({ start_latlng: sted, start_date: `2026-03-${10 + i}T15:12:34Z`, start_date_local: `2026-03-${10 + i}T16:12:34Z`, elev_low: 0, elev_high: 200 }));
  skriv(join(o.data, 'raw/strava/A.json'), { prefiks: 'A', utoverId: 1, hentet: new Date(naa).toISOString(), aktiviteter: [...turer([60.4012345, 5.3412345], 8), akt({ start_latlng: [59.9, 10.7], start_date: '2026-03-25T15:12:34Z', start_date_local: '2026-03-25T16:12:34Z' })] });
  skriv(join(o.data, 'raw/strava/B.json'), { prefiks: 'B', utoverId: 2, hentet: new Date(naa).toISOString(), aktiviteter: turer([60.45, 5.4], 3) });
});
afterEach(() => { server.close(); server.closeAllConnections(); rmSync(rot, { recursive: true, force: true }); expect(ut).not.toMatch(/hemmelig|60\.40|SN\d/); });
const vaermappe = () => join(o.data, 'raw/vaer');
const regnUt = () => beregn({ raa: lesRaa(join(o.data, 'raw'), naa, false).raa, medlemmer: les<Medlemmer>(join(rot, 'medlemmer.json')), konfig, stasjoner: les<Stasjon[]>(join(vaermappe(), 'stasjoner.json')), observasjoner: lesObservasjoner(join(vaermappe(), 'observasjoner')), syntetisk: false, naa: new Date(naa).toISOString() });

test('sender bare stasjoner og hele kvartaler, og gir alle turene i Bergen vær', async () => {
  await hentVaer(o); expect(ut).toMatch(/^8 av 9 turer/);
  for (const u of sporringer) {
    expect(u.href).not.toMatch(/hemmelig|60\.|5\.34|15:12|geometry=|SN9/);
    expect([...u.searchParams.keys()].every(k => ['types', 'country', 'fields', 'sources', 'referencetime', 'elements', 'timeresolutions', 'timeoffsets', 'levels'].includes(k))).toBe(true);
  }
  const tid = new Set(sporringer.filter(u => u.pathname === '/observations/v0.jsonld').map(u => u.searchParams.get('referencetime')));
  expect([...tid].sort()).toEqual(['2025-12-31/2026-01-01', '2025-12-31/2026-04-20', '2026-01-01/2026-04-01', '2026-04-01/2026-04-20T13:00Z']);
  expect(ventet.every(x => x >= 1000)).toBe(true); expect(ventet).toHaveLength(sporringer.length - 1);
  const { wrapped, kontroll } = regnUt(); expect(kontroll.vaer).toMatchObject({ naerHjemsted: 8, utenforHjemsted: 1, ukjent: 0, medData: { nedbor: 8, temp: 8, vind: 8 }, retning: { gjelder: 'før', kontrollert: true, avvikFor: 0 } });
  const r = lagRapport(wrapped, kontroll, .2); expect(r).toMatch(/kontrollert mot \d+ døgnsummer og gjelder timen før/); expect(r).toMatch(/\| kilometer \| 360 km fra 9 turer/); expect(r).not.toMatch(/undefined|NaN|60\.4|SN\d/);
});
test('oppdager og retter nedbør som gjelder timen etter', async () => {
  await hentVaer(o); const fasit = regnUt().wrapped.vaer!.kuriosa!.vaatest; rmSync(vaermappe(), { recursive: true });
  etter = true; await hentVaer(o); const r = regnUt(); expect(r.kontroll.vaer!.retning).toMatchObject({ gjelder: 'etter', kontrollert: true, avvikEtter: 0 }); expect(r.wrapped.vaer!.kuriosa!.vaatest).toEqual(fasit);
});
test('antar timen før når døgnsummene mangler', () => { expect(new Vaerarkiv([], []).retning).toMatchObject({ gjelder: 'før', kontrollert: false }); });
test('fortsetter etter avbrudd og henter ikke ferdige perioder på nytt', async () => {
  let n = 0; feil = u => u.pathname === '/observations/v0.jsonld' && ++n > 4 ? 400 : null; await expect(hentVaer(o)).rejects.toThrow(/avviste/);
  const har = readdirSync(join(vaermappe(), 'observasjoner')).length; expect(har).toBe(4);
  feil = () => null; sporringer = []; await hentVaer(o); const alle = readdirSync(join(vaermappe(), 'observasjoner')).length;
  expect(sporringer.filter(u => u.pathname === '/observations/v0.jsonld')).toHaveLength(alle - har); expect(sporringer.some(u => u.pathname.startsWith('/sources'))).toBe(false);
  sporringer = []; await hentVaer(o); expect(sporringer).toHaveLength(1);
});
test('venter når Frost ber om det, og tåler perioder uten data', async () => {
  let n = 0; feil = u => u.pathname === '/observations/v0.jsonld' ? ++n === 1 ? 503 : n === 3 ? 412 : null : null; await hentVaer(o); expect(ventet).toContain(7000);
  expect(readdirSync(join(vaermappe(), 'observasjoner')).some(f => !JSON.parse(readFileSync(join(vaermappe(), 'observasjoner', f), 'utf8')).rader.length)).toBe(true);
});
test('sier fra om manglende og feil nøkkel uten å vise den', async () => {
  feil = () => 401; await expect(hentVaer(o)).rejects.toThrow('Frost godtok ikke FROST_ID.');
  writeFileSync(join(rot, '.env'), ''); await expect(hentVaer(o)).rejects.toThrow('Mangler FROST_ID');
});
