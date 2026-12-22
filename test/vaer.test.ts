import { describe, expect, it } from 'vitest';
import { dagvaer, ELEMENT, klubbIRegn, rangerFasthet, turvaer, Vaerarkiv, type Dagvaer } from '../src/vaer.ts';
import { dagerMellom, osloTilUtc, oslo, TIME } from '../src/tid.ts';
import { konfig, tur } from './hjelp.ts';
import type { FrostRad, Stasjon } from '../src/typer.ts';

const st = (id: string, lat: number, masl = 10): Stasjon => ({ id, masl, geometry: { coordinates: [5.32, lat] } });
type V = { n?: number | null; t?: number | null; v?: number | null; q?: number };
const rad = (id: string, iso: string, { n = 0, t = 15, v = 3, q = 0 }: V): FrostRad => ({ sourceId: `${id}:0`, referenceTime: iso, observations: [
  { elementId: ELEMENT.nedbor, value: n, qualityCode: q }, { elementId: ELEMENT.temp, value: t }, { elementId: ELEMENT.vind, value: v }] });
const h = (time: number) => `2026-06-10T${String(time).padStart(2, '0')}:00:00.000Z`;
const T = tur('A', { start_date: '2026-06-10T15:30:00Z', elapsed_time: 5400, elev_low: 0, elev_high: 200 }); // 15:30–17:00 UTC
const vaer = (rader: FrostRad[], s = [st('SN1', 60.39)]) => turvaer(T, new Vaerarkiv(s, rader), konfig.vaer);

describe('vær på turen', () => {
  it('bruker timen før tidsstempelet og vekter halve timer', () => {
    const v = vaer([rad('SN1', h(15), { n: 9 }), rad('SN1', h(16), { n: 2 }), rad('SN1', h(17), { n: 1 }), rad('SN1', h(18), { n: 9 })]);
    expect(v.nedbor).toBeCloseTo(2); expect(v.klasse).toBe('dritt');
  });
  it('gjør -1 om til 0', () => { const v = vaer([15, 16, 17].map(x => rad('SN1', h(x), { n: -1 }))); expect(v.nedbor).toBe(0); expect(v.klasse).toBe('fint'); });
  it('gjør aldri manglende målinger om til 0', () => {
    expect(vaer([15, 16, 17].map(x => rad('SN1', h(x), { n: x === 16 ? null : 0 })))).toMatchObject({ nedbor: null, klasse: 'ukjent' });
    expect(vaer([15, 16, 17].map(x => rad('SN1', h(x), { q: 7 }))).klasse).toBe('ukjent');
  });
  it('går videre til neste stasjon når den nærmeste har hull', () => {
    const v = vaer([rad('SN1', h(15), {}), ...[15, 16, 17].map(x => rad('SN2', h(x), { n: 1 }))], [st('SN1', 60.39), st('SN2', 60.45)]);
    expect(v.nedbor).toBeCloseTo(1.5); expect(v.avstander.nedbor).toBeGreaterThan(5);
  });
  it('bruker ikke temperatur fra en fjellstasjon, og ikke nedbør over 25 km unna', () => {
    expect(vaer([15, 16, 17].map(x => rad('SN1', h(x), {})), [st('SN1', 60.39, 700)]).temp).toBeNull();
    const v = vaer([15, 16, 17].map(x => rad('SN1', h(x), {})), [st('SN1', 60.69)]); expect(v.nedbor).toBeNull(); expect(v.vind).toBe(3);
  });
  it('klassifiserer kulde, vind og helt greit', () => {
    const alle = (x: V) => vaer([15, 16, 17].map(t => rad('SN1', h(t), x))).klasse;
    expect(alle({ t: 2 })).toBe('dritt'); expect(alle({ v: 10 })).toBe('dritt'); expect(alle({ t: 9 })).toBe('greit'); expect(alle({ n: .1 })).toBe('greit');
  });
  it('er ukjent uten startsted', () => { expect(turvaer(tur('A', { start_latlng: [] }), new Vaerarkiv([st('SN1', 60.39)], []), konfig.vaer).klasse).toBe('ukjent'); });
});

describe('vær per dag', () => {
  const dag = (f: (time: number) => V) => { const t0 = osloTilUtc('2026-06-10', 0); return dagvaer('2026-06-10', new Vaerarkiv([st('SN1', 60.39)], Array.from({ length: 24 }, (_, i) => rad('SN1', new Date(t0 + i * TIME).toISOString(), f(i)))), konfig).klasse; };
  it('ser bare på kl. 07–21', () => { expect(dag(t => ({ n: t <= 7 || t > 21 ? 5 : 0 }))).toBe('fint'); expect(dag(t => ({ n: t === 8 ? 2 : 0 }))).toBe('dritt'); });
  it('krever tre timer sterk vind', () => { expect(dag(t => ({ v: t < 9 ? 11 : 3 }))).toBe('fint'); expect(dag(t => ({ v: t < 10 ? 11 : 3 }))).toBe('dritt'); });
  it('er ukjent med for få timer', () => { expect(dag(t => ({ n: t < 12 ? null : 0 }))).toBe('ukjent'); });
});

describe('værfasthet', () => {
  const dager: Dagvaer[] = dagerMellom('2026-05-01', '2026-06-09').map((dag, i) => ({ dag, klasse: i < 20 ? 'dritt' : 'fint', nedbor: i < 20 ? 5 : 0 }));
  const paa = (p: string, d: Dagvaer[]) => d.map(x => tur(p, { start_date_local: `${x.dag}T10:00:00Z` }));
  it('sammenligner andelen dager, ikke antall turer', () => {
    const l = rangerFasthet([...paa('Alt', dager), ...paa('Alt', dager), ...paa('Sol', dager.slice(18)), ...paa('Lite', dager.slice(0, 5))], dager, konfig.vaer.rangering);
    expect(l.map(x => [x.navn, x.indeks])).toEqual([['Alt', 1], ['Sol', .1]]); expect(l[1]).toMatchObject({ drittSyklet: 2, drittDager: 20, fintSyklet: 20 });
  });
  it('rangerer ikke med for få dager i en klasse', () => { expect(rangerFasthet(paa('A', dager), dager.slice(0, 25), konfig.vaer.rangering)).toEqual([]); });
  it('sammenligner regn og opphold innenfor samme måned', () => {
    const d: Dagvaer[] = [...dagerMellom('2026-01-01', '2026-01-10').map((dag, i) => ({ dag, klasse: 'greit' as const, nedbor: i < 7 ? 3 : 0 })), ...dagerMellom('2026-07-01', '2026-07-10').map((dag, i) => ({ dag, klasse: 'greit' as const, nedbor: i < 3 ? 3 : 0 }))];
    const juli = d.slice(10).flatMap(x => ['A', 'B'].flatMap(p => paa(p, [x])));
    expect(klubbIRegn([...paa('A', d.slice(0, 10)), ...juli], d, konfig.vaer.klubb)).toMatchObject({ prosentFaerre: 0, regndager: 10 });
  });
});
it('takler sommertid', () => { expect(new Date(osloTilUtc('2026-01-10', 7)).toISOString()).toContain('T06'); expect(new Date(osloTilUtc('2026-07-10', 7)).toISOString()).toContain('T05'); expect(oslo(Date.parse('2026-07-10T22:30:00Z'))).toEqual({ dag: '2026-07-11', time: 0 }); });
