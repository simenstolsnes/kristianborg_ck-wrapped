import { expect, it } from 'vitest';
import { lagTrening, treningstid } from '../src/trening.ts';
import { svar } from '../visning/sider/trening.ts';
import { akt, konfig } from './hjelp.ts';

const M = { A: { navn: 'A', med: true }, B: { navn: 'B', med: true }, C: { navn: 'C', med: false } }, t = (sport_type: string, dag: string, timer: number, e = {}) => akt({ sport_type, moving_time: timer * 3600, start_date: `${dag}T10:00:00Z`, start_date_local: `${dag}T12:00:00Z`, ...e });
const raa = (prefiks: string, aktiviteter: ReturnType<typeof akt>[]) => ({ prefiks, utoverId: 1, hentet: '', aktiviteter }), hist = (prefiks: string, tid?: Record<string, Record<string, number>>) => ({ prefiks, utoverId: 1, hentet: '', aar: [2025], dager: {}, tid });
it('deler sykling i ute og inne, og hopper over elsykkel, dubletter og umulige tider', () => {
  const inne = { map: { summary_polyline: null }, total_elevation_gain: 0 };
  expect(treningstid([t('Ride', '2026-05-01', 2), t('Ride', '2026-05-01', 2), t('Ride', '2026-05-02', 1, { trainer: true }), t('Ride', '2026-05-03', 1, inne), t('VirtualRide', '2026-05-04', 1), t('EBikeRide', '2026-05-05', 1), t('Run', '2026-05-06', 1), t('Run', '2026-05-07', 30), t('Run', '2025-05-06', 1)], 2026, konfig))
    .toEqual({ SykkelUte: { '2026-05-01': 7200 }, SykkelInne: { '2026-05-02': 3600, '2026-05-03': 3600, '2026-05-04': 3600 }, Run: { '2026-05-06': 3600 } });
});
it('sammenligner til samme dato, og ser på dem som syklet mindre', () => {
  const r = [raa('A', [t('Ride', '2026-05-01', 4), t('Run', '2026-05-02', 5)]), raa('B', [t('Ride', '2026-05-01', 9), t('Run', '2026-05-02', 7)]), raa('C', [t('Run', '2026-05-02', 20)])];
  const h = [hist('A', { SykkelUte: { '2025-05-01': 36000, '2025-12-30': 36000 }, Run: { '2025-05-01': 7200 } }), hist('B', { SykkelUte: { '2025-05-01': 3600 } })], u = lagTrening(r, h, M, konfig, '12-22')!;
  expect(u.idretter).toEqual([{ navn: 'Sykling', foer: 11, naa: 13 }, { navn: 'Løping', foer: 2, naa: 12 }]); expect([u.foer, u.naa]).toEqual([13, 25]); expect(u.bytte).toEqual({ ryttere: 1, tapt: 6, annet: 3 });
  expect(lagTrening(r, [h[0], hist('B')], M, konfig, '12-22')).toBeNull();
});
it('svaret bygger på de samme tallene som diagrammet, og regnestykket går opp', () => {
  const s = (ute: number, lop: number, ski = 0, annet = 5) => { const idretter = [{ navn: 'Sykling', foer: 1000, naa: 1000 + ute }, { navn: 'Løping', foer: 200, naa: 200 + lop }, { navn: 'Ski', foer: 100, naa: 100 + ski }]; return svar({ til: '', foer: 1300, naa: 1300 + ute + lop + ski, idretter, bytte: { ryttere: 13, tapt: 1, annet } }); };
  expect(['x', s(10, 0), s(-100, -3), s(-100, 10), s(-100, 50), s(-100, 120)].slice(1).map(x => (x as ReturnType<typeof s>).ord)).toEqual(['Nei.', 'Nei.', 'Bare litt.', 'Delvis.', 'Ja.']);
  const r = s(-584, 345, -24, 76); expect(r).toMatchObject({ sykkel: -584, topp: { navn: 'Løping', d: 345 }, ovrig: -24, total: -263, pst: 55, tekst: 'Annen trening tettet 55 % av gapet etter sykkelen, mest takket være løping.', hvem: 'Men de 13 som syklet mindre, sto bare for 76 av de 321 ekstra timene.' });
  expect(r.sykkel + r.topp!.d + r.ovrig).toBe(r.total);
});
