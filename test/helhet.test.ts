import { expect, it } from 'vitest';
import { lagSyntetisk } from '../src/syntetisk.ts';
import { beregn } from '../src/beregn.ts';
import { lagRapport } from '../src/rapport.ts';
import { konfig } from './hjelp.ts';

const s = lagSyntetisk(konfig, '2026-12-22');
const { wrapped: w, kontroll } = beregn({ ...s, konfig, observasjoner: [...s.observasjoner.values()].flat(), syntetisk: true, naa: '2026-12-22T12:00:00Z' });

it('fanger særtilfellene i testdataene', () => {
  expect(kontroll.turer.dubletter).toBeGreaterThanOrEqual(3); expect(kontroll.turer.forRaske).toHaveLength(1); expect(kontroll.turer.innendorsAntatt).toBe(1);
  expect(kontroll.turer.toppfartFjernet.length).toBeGreaterThanOrEqual(2); expect(kontroll.kudos.tvetydigeNavn).toEqual(['kari n.']);
  expect(w.topplister.lengsteTur.rader.slice(0, 2).map(r => r.plass)).toEqual([1, 1]); expect(w.meta.ryttere).toBe(w.meta.medlemmer - 1);
});
it('henger sammen på tvers av sidene', () => {
  expect(Math.abs(w.maaneder.reduce((a, b) => a + b) - w.sum.km)).toBeLessThan(12);
  expect(w.lopet.ryttere[0].navn).toBe(w.topplister.lengst.rader[0].navn); expect(w.lopet.ryttere[0].km.at(-1)).toBe(w.topplister.lengst.rader[0].verdi);
  expect(w.fellestur!.dato).toBe('2026-06-13'); expect(w.vaer!.allvaer.length).toBeGreaterThan(0); expect(w.vaer!.finvaer.length).toBeGreaterThan(0);
});
it('lekker verken startsted, ID-er eller utelatte medlemmer', () => {
  for (const t of [JSON.stringify(w), lagRapport(w, kontroll, .2)]) { expect(t).not.toMatch(/latlng|polyline|60\.3|5\.32|SN99/); expect(t).not.toContain('Utelatt'); expect(t).not.toMatch(/NaN|undefined|Infinity/); }
});
it('er lik hver gang', () => { expect(JSON.stringify(lagSyntetisk(konfig, '2026-12-22').raa)).toBe(JSON.stringify(s.raa)); });
