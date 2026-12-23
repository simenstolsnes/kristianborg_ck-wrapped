import { expect, it } from 'vitest';
import { tittel } from '../src/hent.ts';
import { lagKudosmodell, lagPlott } from '../src/kudosmodell.ts';
import { lagSyntetisk } from '../src/syntetisk.ts';
import { tilfeldig } from '../src/tilfeldig.ts';
import { gjett, kryssvalider, shap, tren } from '../src/tre.ts';
import { velgTurer } from '../src/turer.ts';
import { konfig, tur } from './hjelp.ts';

const r = tilfeldig(3), X = Array.from({ length: 600 }, () => [r(), r(), r() < .1 ? NaN : r()]), y = X.map(x => 2 * x[0] + (x[1] > .5 ? 1 : 0));
it('lærer det som betyr noe, og ser bort fra støy', () => {
  const m = tren(X, y), vekt = [0, 1, 2].map(j => X.slice(0, 200).reduce((a, x) => a + Math.abs(shap(m, x)[j]), 0));
  expect(vekt[0]).toBeGreaterThan(10 * vekt[2]); expect(vekt[1]).toBeGreaterThan(10 * vekt[2]); expect(kryssvalider(X, y).r2).toBeGreaterThan(.95);
  expect(kryssvalider(X, X.map(() => r())).r2).toBeLessThan(.05); // Ren støy skal ikke se ut som et funn.
});
it('Shapley-verdiene summerer til gjettet', () => {
  const m = tren(X, y), null_ = gjett(m, X[0]) - shap(m, X[0]).reduce((a, b) => a + b, 0);
  for (const x of X.slice(1, 20)) expect(gjett(m, x) - shap(m, x).reduce((a, b) => a + b, 0)).toBeCloseTo(null_, 8);
});
it('kjenner igjen navn Strava lager selv, og tar aldri vare på teksten', () => {
  for (const n of ['Morning Ride', 'Afternoon Gravel Ride', 'Evening Mountain Bike Ride', 'Morgentur', 'Ettermiddagstur på sykkel', 'Sykkeltur på ettermiddagen', 'Bergen Landeveissykling', 'Oslo Road Cycling']) expect(tittel(n).egen, n).toBe(false);
  for (const n of ['Gullfjellet med gutta', 'Endelig sol 🌞', 'Bakkedrag x 8']) expect(tittel(n).egen, n).toBe(true);
  expect(tittel('Endelig sol 🌞')).toEqual({ tegn: 13, emoji: true, egen: true }); expect(tittel('Intervall 4x8')).toMatchObject({ emoji: false });
});
it('finner effektene som er plantet i eksempeldataene, uten private turer eller navn', () => {
  const s = lagSyntetisk(konfig, '2026-12-22'), { turer } = velgTurer(s.raa, s.medlemmer, konfig), { ut, funn } = lagKudosmodell(turer, { ...konfig, kudosmodell: { ...konfig.kudosmodell, omkamper: 6 } }, () => null);
  expect(ut!.treff).toBeGreaterThan(50); expect(ut!.rader[0].id).toBe('lengde'); expect(ut!.overraskelser.map(o => o.id)).toEqual(['maaned', 'egentittel', 'terreng']); expect(ut!.uten).toContain('emoji');
  expect(funn.find(f => f.id === 'terreng')!.prosent).toBeLessThan(-10); expect(ut!.turer).toBeLessThanOrEqual(turer.filter(t => !t.privat).length);
  expect(JSON.stringify(ut)).not.toMatch(/Testad|SUNNIVA|2026/); for (const l of ut!.rader) expect(l.punkter).toHaveLength(2 * ut!.turer);
}, 30_000);
it('vises ikke med for få turer, og plottet hopper over private, turer uten kudos og ryttere uten følgertall', () => {
  expect(lagKudosmodell([tur('A')], konfig, () => null).ut).toBeNull();
  const l = Array.from({ length: 60 }, (_, i) => tur('A', { distance: 1000 * (i + 10), kudos_count: i })), M = { A: { navn: 'A', med: true, folgere: 200 }, B: { navn: 'B', med: true, folgere: null } };
  const p = lagPlott([...l, tur('A', { private: true }), tur('B')], M)!; expect(p.punkter).toHaveLength(59); expect(p.punkter.at(-1)).toEqual([69, 29.5]); expect(p.r).toBe(1); expect(lagPlott(l.slice(0, 10), M)).toBeNull();
});
