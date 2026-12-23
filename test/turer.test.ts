import { describe, expect, it } from 'vitest';
import { velgTurer } from '../src/turer.ts';
import { lagTopplister, maaltMaks, ranger } from '../src/topplister.ts';
import { finnFellesturer, lengsteFellestur } from '../src/felles.ts';
import { klokka, lopet } from '../src/beregn.ts';
import { akt, konfig, tur } from './hjelp.ts';
import type { Aktivitet } from '../src/typer.ts';

const M = { A: { navn: 'Anna', med: true }, B: { navn: 'Bo', med: false } };
const velg = (...a: Aktivitet[]) => velgTurer([{ prefiks: 'A', utoverId: 1, hentet: '', aktiviteter: a }], M, konfig);

describe('utvalg', () => {
  it('utelater dem som har med: false eller ikke står på listen', () => {
    const f = (prefiks: string) => ({ prefiks, utoverId: 1, hentet: '', aktiviteter: [akt()] });
    expect(velgTurer([f('A'), f('B'), f('C')], M, konfig).turer.map(t => t.navn)).toEqual(['Anna']);
  });
  it('fjerner innendørs, også når turen er merket som ute', () => {
    const u = velg(akt({ sport_type: 'VirtualRide' }), akt({ trainer: true, start_date: '2026-06-11T15:00:00Z' }), akt({ map: { summary_polyline: '' }, total_elevation_gain: 0, start_latlng: [], start_date: '2026-06-12T15:00:00Z' }));
    expect(u.turer).toHaveLength(0);
    expect(u.kontroll).toMatchObject({ innendorsMerket: 2, innendorsAntatt: 1 });
  });
  it('beholder flate turer med kart, og turer uten startsted', () => {
    expect(velg(akt({ total_elevation_gain: 0 }), akt({ start_latlng: [], start_date: '2026-06-12T15:00:00Z' })).turer).toHaveLength(2);
  });
  it('teller pendling og private turer, men ikke elsykkel', () => {
    expect(velg(akt({ commute: true }), akt({ sport_type: 'EBikeRide', start_date: '2026-06-11T15:00:00Z' }), akt({ private: true, start_date: '2026-06-12T15:00:00Z' })).turer).toHaveLength(2);
    expect(velg(akt({ sport_type: 'EBikeRide' }), akt({ sport_type: 'EMountainBikeRide' }), akt({ sport_type: 'Run' })).kontroll).toMatchObject({ elsykkel: 2, andreAktiviteter: 1 });
  });
  it('bruker lokal dato ved årsskiftet', () => {
    expect(velg(akt({ start_date: '2025-12-31T23:30:00Z', start_date_local: '2026-01-01T00:30:00Z' })).turer).toHaveLength(1);
    expect(velg(akt({ start_date: '2025-12-31T20:30:00Z', start_date_local: '2025-12-31T21:30:00Z' })).turer).toHaveLength(0);
  });
  it('fjerner dubletter og beholder den med wattmåler', () => {
    const u = velg(akt({ kudos_count: 50 }), akt({ distance: 40400, start_date: '2026-06-10T15:02:00Z', device_watts: true }), akt({ start_date: '2026-06-10T19:00:00Z' }));
    expect(u.turer).toHaveLength(2); expect(u.turer[0].a.device_watts).toBe(true); expect(u.kontroll.dubletter).toBe(1);
  });
  it('fjerner bilturer og lister opp GPS-feil', () => {
    const u = velg(akt({ moving_time: 1800 }), akt({ max_speed: 60, start_date: '2026-06-12T15:00:00Z' }), akt({ max_speed: 23, total_elevation_gain: 20, start_date: '2026-06-13T15:00:00Z' }));
    expect(u.turer).toHaveLength(2); expect(u.kontroll.forRaske).toHaveLength(1); expect(u.kontroll.toppfartFjernet).toHaveLength(2);
    expect(lagTopplister(u.turer, konfig).lister.toppfart.rader).toEqual([]);
  });
});

describe('topplister', () => {
  it('gir delt plass når tallene vises likt', () => {
    const l = ranger([{ navn: 'C', verdi: 5 }, { navn: 'B', verdi: 10.04 }, { navn: 'A', verdi: 10.01 }, { navn: 'D', verdi: 0 }], 1);
    expect(l.rader.map(r => [r.plass, r.navn])).toEqual([[1, 'A'], [1, 'B'], [3, 'C']]);
  });
  it('sier fra om hvor mange som deler siste plass uten å vises', () => {
    expect(ranger(['A', 'B', 'C', 'D'].map(navn => ({ navn, verdi: 1 })), 0, 3).utelatt).toBe(1);
  });
  it('regner fart som samlet distanse delt på samlet tid', () => {
    const l = [tur('A', { distance: 100000, moving_time: 14400 }), ...Array.from({ length: 4 }, () => tur('A', { distance: 31000, moving_time: 3100 })),
      tur('A', { distance: 20000, moving_time: 1500 }), tur('A', { distance: 40000, moving_time: 3600, sport_type: 'MountainBikeRide' }), tur('A', { distance: 40000, moving_time: 9000, sport_type: 'MountainBikeRide' })];
    expect(lagTopplister(l, konfig).lister.raskest.rader[0].verdi).toBe(30.1); // 224 km på 26 800 s
  });
  it('teller private turer og andelen', () => {
    expect(lagTopplister([tur('A', { private: true }), tur('A'), tur('B')], konfig).lister.private.rader).toEqual([{ plass: 1, navn: 'A', verdi: 1, andel: 50, km: 40 }]);
  });
});

describe('fellesturer', () => {
  it('samler samme start, men ikke andre steder, tider eller lengder', () => {
    const g = finnFellesturer([tur('A', { athlete_count: 3 }), tur('B', { start_date: '2026-06-10T15:10:00Z' }), tur('C', { start_latlng: [60.5, 5.32] }), tur('D', { start_date: '2026-06-10T15:20:00Z' }), tur('E', { distance: 20000 }), tur('F', { start_latlng: [] })], konfig.fellestur);
    expect(g.map(x => x.turer.map(t => t.p))).toEqual([['A', 'B']]); expect(g[0].bekreftet).toBe(true);
  });
  it('krever at Strava også ser en fellestur, og holder private turer utenfor', () => {
    expect(lengsteFellestur([tur('A'), tur('B')], konfig.fellestur).tur).toBeNull();
    expect(lengsteFellestur([tur('A', { athlete_count: 2 }), tur('B', { athlete_count: 2, private: true })], konfig.fellestur).tur).toBeNull();
    expect(lengsteFellestur([tur('A', { athlete_count: 2 }), tur('B', { athlete_count: 2 })], konfig.fellestur).tur).toMatchObject({ km: 40, deltakere: ['A', 'B'] });
  });
});

it('finner travleste tretimersvindu', () => {
  const l = [16, 17, 17, 18, 18, 8].map(h => tur('A', { start_date_local: `2026-06-10T${String(h).padStart(2, '0')}:10:00Z` }));
  expect(klokka(l)).toMatchObject({ fra: 16, til: 19, andel: 83 });
});
it('lar kappløpet ende på samme sum som topplisten', () => {
  const l = [tur('A'), tur('A', { start_date_local: '2026-12-20T10:00:00Z' }), tur('B')], r = lopet(l, '2026-01-01', '2026-12-22');
  expect(r.ryttere.map(x => x.km.at(-1))).toEqual([80, 40]); expect(r.ryttere[0].km.at(-2)).toBe(40); expect(r.datoer.at(-1)).toBe('2026-12-22');
});
it('tar med den som var blant de ti beste i mai, men ikke i desember', () => {
  const paa = (p: string, dag: string, km: number) => tur(p, { start_date_local: `${dag}T10:00:00Z`, distance: km * 1000 });
  const andre = Array.from({ length: 10 }, (_, i) => paa(`R${i}`, '2026-11-02', 500 + i)), r = lopet([paa('MAI', '2026-05-04', 100), paa('SEN', '2026-12-20', 50), ...andre], '2026-01-01', '2026-12-22');
  expect(r.ryttere.map(x => x.navn)).toContain('MAI'); expect(r.ryttere.find(x => x.navn === 'MAI')!.plass).toBe(11);
  expect(r.ryttere.map(x => x.navn)).not.toContain('SEN'); // Aldri blant de ti beste, så navnet lagres ikke.
});
it('regner de fire prisene med private turer og alle underlag, men uten pendling', () => {
  const km = (n: number, e = {}) => tur('A', { distance: n * 1000, ...e });
  const { lister } = lagTopplister([km(40), km(50, { sport_type: 'GravelRide' }), km(60, { sport_type: 'MountainBikeRide', private: true }), km(200, { commute: true })], { ...konfig, snitt: { minTurer: 1 } });
  expect(lister.flestTurer.rader[0].verdi).toBe(3); expect(lister.lengsteTur.rader[0].verdi).toBe(60); expect(lister.snittdistanse.rader[0].verdi).toBe(50);
  expect(lister.lengst.rader[0].verdi).toBe(350); // Pendling teller i «Hvem syklet lengst».
  expect(lagTopplister([km(10, { commute: true })], konfig).lister.flestTurer.rader).toEqual([]);
});

it('tar ut makswatt som ikke henger sammen med rytterens andre turer', () => {
  const l = (w: number[]) => w.map(max_watts => tur('A', { device_watts: true, average_watts: 180, max_watts })), m = (w: number[]) => { const r = maaltMaks(l(w), konfig.watt); return [r.beste?.a.max_watts, r.feil.length]; };
  expect(m([1799, 916, 898, 874, 854, 853])).toEqual([916, 1]); // Nesten dobbelt av resten.
  expect(m([1799, 1750, 898, 874, 854, 853, 827])).toEqual([898, 2]);
  expect(m([1496, 1377, 1335, 1318, 1296, 1283])).toEqual([1496, 0]); // En god dag er ikke en feil.
  expect(m([1500, 700])).toEqual([1500, 0]); expect(m([2400, 900])).toEqual([900, 1]); expect(m([])).toEqual([undefined, 0]); // For få turer å sammenligne med, og over grensen.
});
