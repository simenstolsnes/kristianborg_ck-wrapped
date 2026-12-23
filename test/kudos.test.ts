import { expect, it } from 'vitest';
import { korrelasjon, kudosOppslag, lagKudos, standardKudosnavn } from '../src/kudos.ts';
import { tur } from './hjelp.ts';

const M = { A: { navn: 'Anna Berg', med: true, folgere: 100 }, B: { navn: 'Kari Nedrelid', med: true }, C: { navn: 'Kari Nybø', med: true }, D: { navn: 'Dag Ek', med: true } };
const fil = (prefiks: string, kudos: Record<string, { firstname: string; lastname: string }[]>) => ({ prefiks, utoverId: 1, hentet: '', aktiviteter: [], kudos });
const N = (firstname: string, lastname: string) => ({ firstname, lastname });

it('lager navnet slik Strava viser det', () => { expect(standardKudosnavn('Ole Gunnar Hansen')).toBe('Ole Gunnar H.'); expect(standardKudosnavn('Shelly')).toBe('Shelly'); });
it('merker like navn som tvetydige i stedet for å gjette', () => {
  const o = kudosOppslag(M); expect([...o.tvetydige]).toEqual(['kari n.']); expect(o.finn.get('anna b.')).toBe('A');
  expect(kudosOppslag({ ...M, C: { ...M.C, kudosnavn: ['Kari Ny.'] } }).tvetydige.size).toBe(0);
});
it('teller givere blant medlemmene', () => {
  const t = tur('A', { kudos_count: 3 }), u = tur('D', { kudos_count: 1 });
  const { ut, kontroll } = lagKudos([t, u], [fil('A', { [t.a.id]: [N('Dag', 'E.'), N('Kari', 'N.'), N('Per', 'X.')] }), fil('D', { [u.a.id]: [N('Anna', 'B.')] })], M, 1);
  expect(ut.ga!.rader.map(r => [r.plass, r.navn, r.verdi])).toEqual([[1, 'Anna Berg', 1], [1, 'Dag Ek', 1]]);
  expect(kontroll).toMatchObject({ tvetydige: 1, fraAndre: 1, fraMedlemmer: 2 });
});
it('fungerer med bare kudos_count, og viser ikke halvferdige giverlister', () => {
  const t = tur('A', { kudos_count: 3 }), u = tur('D', { kudos_count: 1 });
  expect(lagKudos([t, u], [], M, 1).ut).toMatchObject({ ga: null, nett: null, perTur: 2 });
  expect(lagKudos([t, u], [fil('A', { [t.a.id]: [N('Dag', 'E.')] })], M, 1).ut.ga).toBeNull();
});
it('holder private turer utenfor totalen, også når de har kudos', () => { expect(lagKudos([tur('A', { kudos_count: 10 }), tur('A', { kudos_count: 7, private: true })], [], M, 1).total).toBe(10); });
it('holder private turer utenfor snittet', () => { expect(lagKudos([tur('A', { kudos_count: 10 }), tur('A', { kudos_count: 0, private: true })], [], M, 1).ut.perTur).toBe(10); });
it('quizen har alltid riktig svar og tre ulike alternativer', () => {
  for (const n of [99, 100, 101]) { const { ut, total } = lagKudos([tur('A', { kudos_count: n })], [], M, 1); expect(ut.quiz).toContain(total); expect(new Set(ut.quiz).size).toBe(3); }
});
it('regner korrelasjon', () => { expect(korrelasjon([1, 2, 3], [2, 4, 6])).toBeCloseTo(1); expect(korrelasjon([1, 1, 1], [2, 4, 6])).toBe(0); });
