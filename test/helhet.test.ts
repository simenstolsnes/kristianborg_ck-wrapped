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
  expect(w.utvikling!.aar.map(a => a.aar)).toEqual([2023, 2024, 2025, 2026]); expect(Math.abs(w.utvikling!.aar[3].km - w.sum.km)).toBeLessThanOrEqual(1);
  expect(w.fellestur!.dato).toBe('2026-06-13'); expect(w.vaer!.allvaer.length).toBeGreaterThan(0); expect(w.vaer!.finvaer.length).toBeGreaterThan(0);
});
it('har Sa Calobra med alle slags ryttere', () => {
  const s = w.sacalobra!, tider = s.ryttere.map(r => r.tid); expect(tider).toEqual([...tider].sort((a, b) => a - b)); expect(s.ryttere.some(r => !r.sikker)).toBe(true); expect(s.ryttere.some(r => r.iAar === null)).toBe(true);
  expect(s.samme!.dag).toBe('2026-03-12'); expect(s.ryttere.every(r => r.uker.includes(100) && r.tid > 1000 && r.tid < 6000)).toBe(true); expect(JSON.stringify(s)).not.toMatch(/tyngde|masse|kg/);
});
it('lekker verken startsted, ID-er eller utelatte medlemmer', () => {
  // Plottet har turer på 60,3 km, som ligner en breddegrad. Det sjekkes for seg: bare tallpar, aldri tekst.
  const { kudosplott, ...resten } = w; expect(kudosplott!.punkter.every(p => p.length === 2 && p.every(Number.isFinite))).toBe(true); expect(Object.keys(kudosplott!).sort()).toEqual(['linje', 'punkter', 'r']);
  for (const t of [JSON.stringify(resten), lagRapport(w, kontroll, .2)]) { expect(t).not.toMatch(/latlng|polyline|60\.3|5\.32|SN99/); expect(t).not.toContain('Utelatt'); expect(t).not.toMatch(/NaN|undefined|Infinity/); }
});
it('er lik hver gang', () => { expect(JSON.stringify(lagSyntetisk(konfig, '2026-12-22').raa)).toBe(JSON.stringify(s.raa)); });
