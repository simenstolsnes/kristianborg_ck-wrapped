import { expect, it } from 'vitest';
import { lagUtvikling } from '../src/historikk.ts';
import { dom } from '../visning/sider/utvikling.ts';
import { tur } from './hjelp.ts';

const raa = (p: string, hentet = '2026-12-22T10:00:00Z') => ({ prefiks: p, utoverId: 1, hentet, aktiviteter: [] });
const hist = (p: string, dager: Record<string, number>) => ({ prefiks: p, utoverId: 1, hentet: '2026-12-22T10:00:00Z', aar: [2023, 2024, 2025], dager });
const M = { A: { navn: 'A', med: true }, B: { navn: 'B', med: true }, C: { navn: 'C', med: false } };
it('regner alle årene til samme dato og holder utelatte utenfor', () => {
  const h = [hist('A', { '2023-05-01': 100, '2025-12-22': 50, '2025-12-23': 999 }), hist('B', { '2024-01-01': 10.4, '2025-02-01': 60 }), hist('C', { '2025-02-01': 5000 })];
  const { ut } = lagUtvikling([tur('A'), tur('B')], [raa('A'), raa('B'), raa('C')], h, M, 2026, '2026-12-23');
  expect(ut).toEqual({ til: '12-22', aar: [{ aar: 2023, km: 100, ryttere: 1 }, { aar: 2024, km: 10, ryttere: 1 }, { aar: 2025, km: 110, ryttere: 2 }, { aar: 2026, km: 80, ryttere: 2 }],
    personer: [{ navn: 'B', km: -20, prosent: -33 }, { navn: 'A', km: -10, prosent: -20 }] }); // Størst nedgang først.
});
it('vises ikke når noen mangler tidligere år', () => {
  const r = lagUtvikling([tur('A')], [raa('A'), raa('B')], [hist('A', { '2025-05-01': 1 })], M, 2026, '2026-12-22'); expect(r.ut).toBeNull(); expect(r.kontroll.mangler).toEqual(['B']);
});
it('den som ikke syklet i fjor får kilometer, men ikke prosent', () => {
  const { ut } = lagUtvikling([tur('B')], [raa('A'), raa('B')], [hist('A', { '2025-02-01': 90 }), hist('B', { '2024-02-01': 5 })], M, 2026, '2026-12-22');
  expect(ut!.personer).toEqual([{ navn: 'A', km: -90, prosent: -100 }, { navn: 'B', km: 40, prosent: null }]);
});
it('konklusjonen følger tallene', () => {
  const d = (...km: number[]) => dom(km.map((k, i) => ({ aar: 2023 + i, km: k, ryttere: 1 })));
  expect(d(1, 2, 3, 2)).toBe('Første nedgang i perioden.'); expect(d(3, 2, 3, 2)).toBe('Ned fra i fjor.'); expect(d(1, 2, 3, 4)).toBe('Opp hvert eneste år.');
  expect(d(2, 1, 3, 4)).toBe('Vårt beste år i perioden.'); expect(d(9, 5, 3, 4)).toBe('Opp fra i fjor.'); expect(d(900, 1000, 1000, 1001)).toBe('Nøyaktig på nivå med i fjor.');
});
