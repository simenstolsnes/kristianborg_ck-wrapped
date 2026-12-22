import { expect, it } from 'vitest';
import { kodLinje, lagVarmekart, tolkLinje } from '../src/varmekart.ts';
import { KOL, MAKSUTSNITT, X, Y, nett, type Omraade } from '../visning/nett.ts';
import { konfig, tur } from './hjelp.ts';

const O: Omraade = { id: 'test', navn: 'Test', lat: 60, lon: 5, km: 50, steder: [], boks: [], land: [] }, k = { ...konfig.varmekart, minTurer: 1, minRyttere: 2 };
// Rett vei fra vest til øst, 20 km.
const vei = Array.from({ length: 41 }, (_, i): [number, number] => [60, 5 + (i - 20) * .5 / 55.66]);
const t = (p: string, l = vei, e = {}) => tur(p, { start_latlng: l[0], map: { summary_polyline: kodLinje(l) }, ...e });
const celler = (turer: ReturnType<typeof t>[], c = k) => { const o = lagVarmekart(turer, c, [O]).ut?.omraader[0]; if (!o) return []; let i = 0; return o.celler.flatMap((v, j) => j % 2 ? [] : [{ c: i += v, n: o.celler[j + 1] }]); };
const lengde = (c: number) => { const n = nett(O); return ((n.x + (c % KOL + .5) * n.rute) - X(5)) * 180 / Math.PI * 55.66; }; // km øst for midten

it('tolker linjene fra Strava', () => {
  expect(tolkLinje('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual([[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]]);
  expect(tolkLinje(kodLinje(vei))).toHaveLength(41); expect(tolkLinje('ja')).toEqual([]); expect(tolkLinje('')).toEqual([]);
});
it('teller hver tur én gang per rute, også fram og tilbake', () => {
  const l = celler([t('A'), t('B'), t('A', [...vei, ...[...vei].reverse()])]);
  expect(Math.max(...l.map(x => x.n))).toBe(3); expect(l.length).toBeGreaterThan(200);
});
it('viser bare veier minst to ryttere har syklet', () => {
  expect(celler([t('A'), t('A'), t('A')])).toEqual([]);
  const nord = vei.map(([a, b]): [number, number] => [a + .05, b]);
  expect(new Set(celler([t('A'), t('B'), t('A', nord)]).map(x => Math.floor(x.c / KOL))).size).toBeLessThan(4);
});
it('tar med soloturer når minRyttere er 1, men aldri private turer eller start og slutt', () => {
  const alle = { ...k, minRyttere: 1 }, l = celler([t('A')], alle).map(x => Math.abs(lengde(x.c)));
  expect(l.length).toBeGreaterThan(200); expect(Math.max(...l)).toBeLessThan(9.5);
  expect(lagVarmekart([t('A', vei, { private: true })], alle, [O]).ut).toBeNull();
});
it('holder private turer helt utenfor', () => {
  expect(lagVarmekart([t('A'), t('B', vei, { private: true })], k, [O]).ut).toBeNull();
  expect(lagVarmekart([t('A'), t('B', vei, { private: true })], k, [O]).kontroll.private).toBe(1);
});
it('skjuler minst 500 meter rundt start og slutt, og også når turen passerer hjemmet underveis', () => {
  const l = celler([t('A'), t('B')]).map(x => lengde(x.c));
  expect(Math.min(...l)).toBeGreaterThan(-9.5); expect(Math.max(...l)).toBeLessThan(9.5); expect(Math.min(...l)).toBeLessThan(-8.4);
  const midt = [...vei.slice(20), ...[...vei].reverse(), ...vei.slice(0, 21)]; // Starter midt på veien og passerer to ganger til.
  expect(celler([t('A', midt), t('B', midt)]).map(x => Math.abs(lengde(x.c))).every(x => x > .5)).toBe(true);
});
it('lagrer verken koordinater, navn eller hele linjer', () => {
  const s = JSON.stringify(lagVarmekart([t('ANNA'), t('BO')], k, [O]).ut);
  expect(s).not.toMatch(/ANNA|BO|60\.|lat|lon|polyline/); expect(s).not.toContain(kodLinje(vei)); expect(Y(60)).toBeLessThan(0);
});
it('lar faste områder gå foran større områder, og setter det største sist', () => {
  const B = { ...O, id: 'stor', lat: 61 }, C = { ...O, id: 'fast', lat: 62 }, flytt = (d: number) => vei.map(([a, b]): [number, number] => [a + d, b]);
  const turer = [...['A', 'B', 'C'].map(p => t(p)), ...['A', 'B', 'C', 'D'].map(p => t(p, flytt(1))), ...['A', 'B'].map(p => t(p, flytt(2)))];
  const r = lagVarmekart(turer, { ...k, maksOmraader: 2, faste: ['fast', 'borte'] }, [O, B, C]);
  expect(r.ut!.omraader.map(o => o.id)).toEqual(['fast', 'stor']); expect(r.kontroll.mangler).toBe(1);
});
it('utvider utsnittet så lange veier får plass, men ikke mer enn nødvendig', () => {
  const lang = (km: number) => Array.from({ length: 101 }, (_, i): [number, number] => [60, 5 + (i - 50) / 100 * km / 55.66]);
  const v = (km: number) => lagVarmekart(['A', 'B'].map(p => t(p, lang(km), { start_latlng: [60, 5] })), k, [O]);
  expect(v(20).ut!.omraader[0].utsnitt).toEqual([0, 0, 50]);
  expect(v(70).ut!.omraader[0].utsnitt[2]).toBeGreaterThan(70); expect(v(70).kontroll.omraader[0].naa).toBe(1); expect(v(70).kontroll.omraader[0].foer).toBeLessThan(.8);
  expect(v(300).ut!.omraader[0].utsnitt[2]).toBe(Math.round(50 * MAKSUTSNITT));
});
it('samler turene i områdene, og gir bare de andre egne prikker på Europakartet', () => {
  const borte = vei.map(([a, b]): [number, number] => [a - 15, b]), r = lagVarmekart([t('A'), t('B'), t('A', borte), t('B', borte)], k, [O]).ut!;
  expect(r.europa).toEqual([[expect.any(Number), 90, 2]]); expect(r.omraader[0].turer).toBe(2);
});
