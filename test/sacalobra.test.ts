import { expect, it } from 'vitest';
import { besteWatt, biter, forventet, holdbar, kalibrer, klatretid, lagSacalobra } from '../src/sacalobra.ts';
import { forskjell } from '../visning/sider/sacalobra.ts';
import type { RaaSegment, Segmentvei } from '../src/typer.ts';
import { konfig } from './hjelp.ts';

const rekke = (n: number) => Array.from({ length: n }, (_, i) => i);
const vei: Segmentvei = { hentet: '', avstand: rekke(95).map(i => i * 100), hoyde: rekke(95).map(i => i * 7), punkter: rekke(95).map(i => [10 + i / 1e4, 20 + Math.sin(i / 9) / 500]) };
it('finner beste snitt, tåler korte hull og regner lange hull som pause', () => {
  expect(besteWatt(rekke(700), rekke(700).map(i => i >= 200 && i < 500 ? 300 : 100))).toEqual([300, 200, null, null]);
  expect(besteWatt(rekke(100).map(i => i * 5), Array(100).fill(200))[0]).toBe(200); // Klokka lagret hvert femte sekund.
  expect(besteWatt([...rekke(150), ...rekke(150).map(i => i + 400)], Array(300).fill(200))).toEqual([100, null, null, null]);
  expect(besteWatt([], [])).toEqual([null, null, null, null]);
});
it('følger fysikken: mer watt og medvind går fortere, og kalibreringen treffer sin egen tid', () => {
  const b = biter(vei); expect(b.reduce((s, [l]) => s + l, 0)).toBeCloseTo(9400); expect(klatretid(b, 320, 85)).toBeLessThan(klatretid(b, 300, 85)); expect(klatretid(b, 300, 85, 1)).toBeLessThan(klatretid(b, 300, 85));
  for (const vind of [0, 1]) expect(klatretid(b, 300, kalibrer(b, 300, 2100, vind), vind)).toBeCloseTo(2100, 1);
  // I motsatt retning: holdbar(eFTP) i den ventede tiden gir samme tid.
  const t = forventet(b, 300, 85); expect(klatretid(b, holdbar(300, t), 85)).toBeCloseTo(t, 1);
  expect(holdbar(300, 1200)).toBeCloseTo(300 / .95); expect(holdbar(300, 2700)).toBeCloseTo(300 / .995); expect(holdbar(300, 9000)).toBe(300);
});
const M = Object.fromEntries(['A', 'B', 'C', 'D', 'U'].map(p => [p, { navn: p, med: p !== 'U' }]));
const r = (p: string, forsok: [string, number, number | null][], turer: [string, number][]): RaaSegment => ({ prefiks: p, utoverId: 1, hentet: '', forsok: forsok.map(([dag, tid, watt]) => ({ dag, tid, watt })), turer: Object.fromEntries(turer.map(([dag, w], i) => [i, { dag, watt: [w / .775, w / .91, w / .95, w / .99] }])) });
it('bruker faktisk tid på toppdagen, anslår ellers, og merker usikre anslag', () => {
  const { ut, kontroll } = lagSacalobra([
    r('A', [['2026-03-12', 2100, 300]], [['2026-03-12', 310], ['2026-06-01', 280]]), r('B', [['2025-03-30', 2000, 300], ['2026-03-12', 2200, 280]], [['2026-03-12', 285], ['2026-06-01', 320]]),
    r('C', [['2026-03-12', 2300, null]], [['2026-04-01', 280], ['2026-08-01', 300]]), r('D', [['2023-03-01', 2000, 300]], [['2026-04-01', 280]]), r('U', [['2026-03-12', 1500, 400]], [['2026-03-12', 410]]),
  ], vei, M, konfig, '2026-12-22');
  const f = (n: string) => ut!.ryttere.find(x => x.navn === n)!;
  expect(f('A')).toMatchObject({ tid: 2100, iAar: 2100, sikker: true, dag: '2026-03-12' }); expect(f('B').tid).toBeLessThan(2200); expect(f('B')).toMatchObject({ pers: 2000, iAar: 2200, eftp: 320 });
  expect(f('C').sikker).toBe(false); expect(f('C').tid).toBeLessThan(2300); expect(kontroll.mangler).toEqual(['D']); expect(ut!.ryttere.map(x => x.navn)).not.toContain('U'); expect(ut!.samme).toEqual({ dag: '2026-03-12', antall: 1 });
});
it('vises ikke uten vei eller med under tre ryttere', () => {
  expect(lagSacalobra([], null, M, konfig, '2026-12-22').ut).toBeNull(); expect(lagSacalobra([r('A', [['2026-03-12', 2100, 300]], [['2026-03-12', 310]])], vei, M, konfig, '2026-12-22').ut).toBeNull();
});
it('raskere er bedre, også når det er negativt', () => {
  expect(forskjell(1752, 1840)).toEqual({ t: '−1:28', bedre: true }); expect(forskjell(1840, 1752)).toEqual({ t: '+1:28', bedre: false }); expect(forskjell(9, 9)).toEqual({ t: 'lik', bedre: false }); expect(forskjell(9, null)).toEqual({ t: '', bedre: false });
});
