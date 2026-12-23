import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { godkjenn, hent, lesRaa, medLaas, rydd, sjekk, type Oppsett } from '../src/hent.ts';
import { hentHistorikk } from '../src/historikk.ts';
import { hentSegment } from '../src/segment.ts';
import { vask } from '../src/nokler.ts';
import { tolkFeil } from '../src/strava.ts';
import type { RaaMedlem } from '../src/typer.ts';
import { akt, konfig } from './hjelp.ts';

/** Etterligning av Strava. Kjører bare på localhost, med oppdiktede nøkler. */
interface App { id: number; refresh: string; access: string; scope: string; turer: number; kvote: number; brukt: number; dogn?: number; inaktiv?: boolean; utenKudos?: boolean }
let apper: Record<string, App>, kall: string[], server: Server, rot: string, ut: string, naa: number, o: Oppsett, n = 0, stopp: ((sti: string) => boolean) | null;
const base = () => `http://localhost:${(server.address() as AddressInfo).port}`;
const app = (p: string, e: Partial<App> = {}): App => ({ id: 100 + ++n, refresh: `refresh-hemmelig-${p}-0`, access: '', scope: 'read,activity:read_all', turer: 5, kvote: 100, brukt: 0, ...e });
const env = () => writeFileSync(join(rot, '.env'), Object.keys(apper).map(p => `${p}_CLIENT_ID='klient-${p}'\n${p}_CLIENT_SECRET="appnokkel-${p}"\n${p}_REFRESH_TOKEN=${apper[p].refresh}\n`).join('') + "FROST_ID='frost-hemmelig'\n");
const medlemmer = (av: string[] = []) => writeFileSync(join(rot, 'medlemmer.json'), JSON.stringify(Object.fromEntries(Object.keys(apper).map(p => [p, { navn: p, med: !av.includes(p) }]))));
const raa = (p: string) => JSON.parse(readFileSync(join(rot, 'data/raw/strava', `${p}.json`), 'utf8')) as RaaMedlem;
const tokens = () => JSON.parse(readFileSync(join(rot, 'data/tokens.json'), 'utf8'));
const klargjor = (a: Record<string, App>, av?: string[]) => { apper = a; env(); medlemmer(av); };

beforeEach(async () => {
  kall = []; ut = ''; stopp = null; naa = Date.parse('2026-12-20T12:01:00Z'); rot = mkdtempSync(join(tmpdir(), 'klubb-'));
  server = createServer(async (req, res) => {
    const u = new URL(req.url!, 'http://x'), svar = (s: number, j: unknown, h = {}) => res.writeHead(s, { 'Content-Type': 'application/json', ...h }).end(JSON.stringify(j));
    if (u.pathname === '/oauth/token') {
      let b = ''; for await (const d of req) b += d;
      const q = new URLSearchParams(b), p = q.get('client_id')!.replace('klient-', ''), a = apper[p]; kall.push(`${p} token`);
      if (q.get('client_secret') !== `appnokkel-${p}`) return svar(401, { errors: [{ resource: 'Application', field: 'client_secret', code: 'invalid' }] });
      if (q.get('grant_type') === 'refresh_token' ? q.get('refresh_token') !== a.refresh : q.get('code') !== 'engangskode-1') return svar(400, { message: `Bad ${b}`, errors: [{ resource: 'RefreshToken', field: 'refresh_token', code: 'invalid' }] });
      a.refresh = `refresh-hemmelig-${p}-${++n}`; a.access = `access-hemmelig-${p}-${n}`;
      return svar(200, { access_token: a.access, refresh_token: a.refresh, expires_at: naa / 1000 + 21600, scope: a.scope, athlete: { id: a.id, firstname: 'Skal ikke vises' } });
    }
    const p = Object.keys(apper).find(x => apper[x].access && req.headers.authorization === `Bearer ${apper[x].access}`), a = p && apper[p]; kall.push(`${p ?? '?'} ${u.pathname}`);
    if (!a) return svar(401, { errors: [{ resource: 'Athlete', field: 'access_token', code: 'invalid' }] });
    if (stopp?.(u.pathname)) return svar(400, {});
    const over = a.brukt >= a.kvote; if (!over) a.brukt++;
    const h = { 'X-RateLimit-Limit': '200,2000', 'X-RateLimit-Usage': '1,1', 'X-ReadRateLimit-Limit': `${a.kvote},${a.dogn ?? 1000}`, 'X-ReadRateLimit-Usage': `${a.brukt},${a.dogn ? a.brukt : 1}` };
    if (over) return svar(429, { message: 'Rate Limit Exceeded' }, h);
    if (a.inaktiv) return svar(403, { errors: [{ resource: 'Application', field: 'Status', code: 'Inactive' }] }, h);
    if (u.pathname === '/api/athlete') return svar(200, { id: a.id, firstname: 'Skal ikke vises' }, h);
    if (!a.scope.includes('activity:read')) return svar(401, { errors: [{ resource: 'AccessToken', field: 'activity:read_permission', code: 'missing' }] }, h);
    if (u.pathname === '/api/athlete/activities') {
      const side = +(u.searchParams.get('page') ?? 1), per = Math.min(2, +u.searchParams.get('per_page')!); // Halvfulle sider, som Strava kan gi.
      const alle = Array.from({ length: a.turer }, (_, i) => ({ ...akt({ id: a.id * 1000 + i, name: 'Hemmelig turnavn', kudos_count: 2, private: i === 0, start_date: `2026-06-${10 + i}T15:00:00Z`, start_date_local: `2026-06-${10 + i}T17:00:00Z` }), athlete: { id: a.id } }));
      return svar(200, alle.slice((side - 1) * per, side * per), h);
    }
    // Segmentet: persen er bare synlig på selve turen, og én tur mangler wattstrøm.
    const innsats = (i: number, tid: number, ar: number) => ({ activity: { id: a.id * 1000 + i }, segment: { id: konfig.sacalobra.segment }, start_date_local: `${ar}-03-12T10:00:00Z`, elapsed_time: tid, average_watts: 300, device_watts: true, name: 'Hemmelig turnavn' });
    if (u.pathname.endsWith(`/segments/${konfig.sacalobra.segment}`)) return svar(200, { athlete_segment_stats: a.turer > 5 ? { effort_count: 2, pr_activity_id: a.id * 1000 + 1 } : { effort_count: 0, pr_activity_id: null } }, h);
    if (u.pathname.includes('/segments/')) return svar(200, { distance: { data: [0, 100, 200] }, altitude: { data: [0, 7, 14] }, latlng: { data: [[1, 1], [1.1, 1.1], [1.2, 1.2]] } }, h);
    if (u.pathname === '/api/segment_efforts') return svar(200, [innsats(0, 2000, 2025)], h);
    if (/\/activities\/\d+$/.test(u.pathname)) return svar(200, { name: 'Hemmelig turnavn', segment_efforts: [innsats(1, 1900, 2026), { ...innsats(1, 60, 2026), segment: { id: 1 } }] }, h);
    if (u.pathname.endsWith('/streams')) return u.pathname.includes(String(a.id * 1000 + 2)) ? svar(404, {}, h) : svar(200, { time: { data: Array.from({ length: 700 }, (_, i) => i) }, watts: { data: Array(700).fill(250) } }, h);
    if (a.utenKudos) return svar(404, {}, h);
    return svar(200, [{ firstname: 'Kari', lastname: 'N.', id: 9 }, { firstname: 'Per', lastname: 'O.' }], h);
  });
  await new Promise<void>(f => server.listen(0, 'localhost', f));
  o = { rot, data: join(rot, 'data'), konfig, logg: s => { ut += s + '\n'; }, m: { adresser: { api: `${base()}/api`, oauth: `${base()}/oauth` }, naa: () => naa, vent: async ms => {
    naa += ms; for (const a of Object.values(apper)) a.brukt = 0; // Tiden går, og kvotene nullstilles.
  } } };
});
afterEach(() => { server.close(); server.closeAllConnections(); rmSync(rot, { recursive: true, force: true }); expect(ut).not.toMatch(/hemmelig-|appnokkel|klient-|engangskode|Skal ikke vises|turnavn/); });

test('sjekk: ett kall per medlem og riktig status', async () => {
  klargjor({ OLA_N: app('OLA_N'), KUNLES: app('KUNLES', { scope: 'read' }), OFFENTLIG: app('OFFENTLIG', { scope: 'read,activity:read' }), DOD: app('DOD', { inaktiv: true }), GAMMEL: app('GAMMEL'), AV: app('AV') }, ['AV']);
  apper.GAMMEL.refresh = 'noe-annet';
  expect(await sjekk(o)).toBe(false);
  expect(ut).toMatch(/OLA_N +OK/); expect(ut).toMatch(/KUNLES +MANGLER TILGANG/); expect(ut).toMatch(/OFFENTLIG +MANGLER PRIVATE/);
  expect(ut).toMatch(/DOD +AVVIST APP/); expect(ut).toMatch(/GAMMEL +UGYLDIG TOKEN/); expect(ut).toMatch(/AV +Utelatt/);
  expect(kall.filter(k => k.startsWith('AV'))).toEqual([]);
  expect(kall.filter(k => k.startsWith('OLA_N '))).toEqual(['OLA_N token', 'OLA_N /api/athlete/activities']);
});
test('manglende variabel meldes, og resten fortsetter', async () => {
  klargjor({ A: app('A'), B: app('B') }); writeFileSync(join(rot, '.env'), readFileSync(join(rot, '.env'), 'utf8').replace(/A_CLIENT_SECRET.*\n/, ''));
  await sjekk(o); expect(ut).toMatch(/A +MANGLER NØKLER: Mangler A_CLIENT_SECRET/); expect(ut).toMatch(/B +OK/);
});
test('henter alle sidene og kudosgiverne, og lagrer bare det vi trenger', async () => {
  klargjor({ A: app('A') }); const for_ = readFileSync(join(rot, '.env'), 'utf8');
  expect(await hent(o)).toBe(true);
  const r = raa('A'); expect(r.aktiviteter).toHaveLength(5); expect(Object.keys(r.kudos!)).toHaveLength(4); // Den private turen er uten.
  expect(Object.values(r.kudos!)[0]).toEqual([{ firstname: 'Kari', lastname: 'N.' }, { firstname: 'Per', lastname: 'O.' }]);
  expect(JSON.stringify(r)).not.toContain('turnavn'); for (const a of r.aktiviteter) expect(a.map?.summary_polyline).toBe(a.private ? 'privat' : 'abc'); // Rutelinjen lagres aldri for private turer.
  expect(readFileSync(join(rot, '.env'), 'utf8')).toBe(for_);
  const antall = kall.length; ut = ''; await hent(o); expect(kall.slice(antall)).toEqual(['A /api/athlete']); // Ingenting hentes to ganger.
});
test('fornyet token brukes videre, og nytt token i .env går foran', async () => {
  klargjor({ A: app('A') }); await sjekk(o); expect(tokens().A.refresh).toBe(apper.A.refresh);
  naa += 7 * 3_600_000; expect(await sjekk(o)).toBe(true); expect(kall.filter(k => k === 'A token')).toHaveLength(2);
  apper.A.refresh = 'refresh-hemmelig-ny'; apper.A.access = ''; env(); expect(await sjekk(o)).toBe(true);
});
test('avbrutt henting fortsetter der den slapp', async () => {
  klargjor({ A: app('A', { turer: 6 }) }); let i = 0; stopp = s => s.endsWith('activities') && ++i === 3;
  expect(await hent(o)).toBe(false); expect(existsSync(join(rot, 'data/raw/strava/A.json'))).toBe(false);
  i = 0; stopp = s => s.endsWith('kudos') && ++i === 3; kall = []; expect(await hent(o)).toBe(false);
  expect(kall.filter(k => k.endsWith('activities'))).toHaveLength(2); expect(Object.keys(raa('A').kudos!)).toHaveLength(2);
  stopp = null; kall = []; expect(await hent(o)).toBe(true); expect(kall.filter(k => k.endsWith('kudos'))).toHaveLength(3); expect(raa('A').aktiviteter).toHaveLength(6);
});
test('tom kvote: de andre går videre, og medlemmet fortsetter etterpå', async () => {
  klargjor({ A: app('A', { kvote: 6, turer: 6 }), B: app('B') });
  expect(await hent(o)).toBe(true); expect(ut).toMatch(/A: kvoten er brukt opp/); expect(Object.keys(raa('A').kudos!)).toHaveLength(5); expect(new Set(raa('A').aktiviteter.map(a => a.id)).size).toBe(6);
  expect(kall.lastIndexOf('B /api/athlete/activities')).toBeLessThan(kall.length - 1);
});
test('tom døgnkvote stopper med beskjed og beholder det som er hentet', async () => {
  klargjor({ A: app('A', { dogn: 7 }) }); expect(await hent(o)).toBe(false); expect(ut).toMatch(/Døgnkvoten er brukt opp/); expect(raa('A').aktiviteter).toHaveLength(5);
  apper.A.dogn = undefined; naa += 86_400_000; expect(await hent(o)).toBe(true);
});
test('to forstavelser med samme konto stopper hentingen', async () => {
  klargjor({ A: app('A', { id: 7 }), B: app('B', { id: 7 }) });
  await expect(hent(o)).rejects.toThrow(/A og B gir samme/); expect(existsSync(join(rot, 'data/raw'))).toBe(false);
  await sjekk(o); expect(ut).toMatch(/A +SAMME KONTO som B/);
});
test('én som feiler, stopper ikke de andre, og med: false hentes aldri', async () => {
  klargjor({ A: app('A', { inaktiv: true }), B: app('B'), C: app('C') }, ['C']);
  expect(await hent(o)).toBe(false); expect(ut).toMatch(/A +FEIL/); expect(ut).toMatch(/B +OK/); expect(kall.some(k => k.startsWith('C'))).toBe(false);
  await expect(hent(o, { medlem: 'c' })).rejects.toThrow(/med/); expect(kall.some(k => k.startsWith('C'))).toBe(false);
});
test('hent sier fra om nøkler som ikke står i medlemmer.json', async () => {
  klargjor({ A: app('A'), NY: app('NY') }); writeFileSync(join(rot, 'medlemmer.json'), '{"A":{"navn":"A","med":true}}');
  expect(await hent(o)).toBe(true); expect(ut).toMatch(/NY +UTELATT: har nøkler/); expect(kall.some(k => k.startsWith('NY'))).toBe(false);
});
test('stengt kudosendepunkt gir data uten kudosgivere', async () => {
  klargjor({ A: app('A', { utenKudos: true }) }); expect(await hent(o)).toBe(true); expect(raa('A').kudos).toBeUndefined(); expect(ut).toMatch(/uten kudosgivere/);
});
test('virker uten medlemmer.json på medlemmets egen maskin', async () => {
  klargjor({ A: app('A') }); rmSync(join(rot, 'medlemmer.json'));
  await expect(hent(o)).rejects.toThrow(/medlemmer.json/); expect(await hent(o, { medlem: 'A' })).toBe(true);
  // Filen kan legges rett i data/raw/.
  mkdirSync(join(rot, 'annen/raw'), { recursive: true }); cpSync(join(rot, 'data/raw/strava/A.json'), join(rot, 'annen/raw/A.json'));
  expect(lesRaa(join(rot, 'annen/raw'), naa, false).raa).toHaveLength(1);
  expect(lesRaa(join(rot, 'annen/raw'), naa + 8 * 86_400_000, false).forGamle).toEqual(['A']);
});
test('godkjenn: innlogging, feil state og samme konto', async () => {
  klargjor({ A: app('A', { id: 1 }), B: app('B', { id: 1 }) }); const adr = () => /http:\/\/localhost:\d+/.exec(ut)![0];
  const start = async (p: string) => { ut = ''; const l = godkjenn(o, p, 0); l.catch(() => {}); while (!ut) await new Promise(f => setTimeout(f, 5)); const r = await fetch(adr(), { redirect: 'manual' }); return { l, u: new URL(r.headers.get('location')!) }; };
  const a = await start('A'); expect(a.u.searchParams.get('scope')).toBe('read,activity:read_all'); expect(a.u.searchParams.get('redirect_uri')).toBe(`${adr()}/ferdig`);
  expect((await fetch(`${adr()}/ferdig?state=feil&code=engangskode-1&scope=activity:read_all`)).status).toBe(404);
  await fetch(`${adr()}/ferdig?state=${a.u.searchParams.get('state')}&code=engangskode-1&scope=read,activity:read_all`); await a.l;
  expect(tokens().A.utoverId).toBe(1); kall = []; expect(await sjekk(o, 'A')).toBe(true); expect(kall).toEqual(['A /api/athlete/activities']);
  const b = await start('B'); await fetch(`${adr()}/ferdig?state=${b.u.searchParams.get('state')}&code=engangskode-1&scope=read,activity:read_all`);
  await expect(b.l).rejects.toThrow(/samme Strava-konto som A/); expect(tokens().B).toBeUndefined();
  const c = await start('A'); await fetch(`${adr()}/ferdig?state=${c.u.searchParams.get('state')}&error=access_denied`); await expect(c.l).rejects.toThrow(/avbrutt/);
});
test('rydd sletter bare gamle Strava-data', async () => {
  klargjor({ A: app('A') }); await hent(o); writeFileSync(join(rot, 'data/raw/vaer.txt'), 'x');
  const f = join(rot, 'data/raw/strava/A.json'); utimesSync(f, naa / 1000, naa / 1000);
  expect(rydd(o)).toEqual([]); naa += 8 * 86_400_000; expect(rydd(o)).toEqual(['A.json']);
  expect(existsSync(join(rot, 'data/tokens.json'))).toBe(true); expect(existsSync(join(rot, 'data/raw/vaer.txt'))).toBe(true);
});
test('låsen stopper to kjøringer samtidig, men ikke etter et krasj', async () => {
  await medLaas(o.data, async () => { await expect(medLaas(o.data, async () => 1)).rejects.toThrow(/kjører allerede/); });
  writeFileSync(join(o.data, '.laas'), '99999999'); expect(await medLaas(o.data, async () => 2)).toBe(2);
});
test('ukjente feilsvar får fornuftig status', () => {
  expect(tolkFeil(401, null, false).slag).toBe('token'); expect(tolkFeil(403, null, false).slag).toBe('tilgang'); expect(tolkFeil(402, null, false).slag).toBe('app');
  expect(tolkFeil(400, null, true).slag).toBe('token'); expect(tolkFeil(401, null, true).slag).toBe('app'); expect(vask('refresh-hemmelig-ny')).toBe('***');
});
test('hele løpet fra kommandolinjen', async () => {
  klargjor({ A: app('A'), B: app('B') }); naa = Date.now();
  for (const f of ['klubb.ts', 'src', 'visning', 'package.json']) cpSync(join(import.meta.dirname, '..', f), join(rot, f), { recursive: true });
  writeFileSync(join(rot, 'konfig.json'), JSON.stringify({ ...konfig, strava: o.m.adresser }));
  const kjor = (...a: string[]) => new Promise<number | null>(f => { const b = spawn(process.execPath, [join(rot, 'klubb.ts'), ...a], { cwd: rot }); for (const s of [b.stdout, b.stderr]) s.on('data', d => { ut += d; }); b.on('close', f); });
  expect(await kjor('sjekk')).toBe(0); expect(await kjor('hent', '--medlem', 'A')).toBe(0); expect(existsSync(join(rot, 'data/raw/strava/B.json'))).toBe(false);
  expect(await kjor('hent')).toBe(0); expect(await kjor('beregn')).toBe(0); expect(JSON.parse(readFileSync(join(rot, 'data/wrapped.json'), 'utf8')).sum.turer).toBe(10);
  expect(readFileSync(join(rot, 'data/wrapped.json'), 'utf8')).not.toContain('60.39'); expect(await kjor('rydd', '--alt')).toBe(0); expect(existsSync(join(rot, 'data/raw/strava/A.json'))).toBe(false); expect(existsSync(join(rot, 'data/.laas'))).toBe(false);
}, 20_000);
test('historikk lagrer bare kilometer per dag, og aldri for dem som er utelatt', async () => {
  klargjor({ A: app('A', { kvote: 3 }), B: app('B') }, ['B']); o = { ...o, konfig: { ...konfig, aar: 2027 } };
  expect(await hentHistorikk(o)).toBe(true); expect(kall.some(k => k.startsWith('B'))).toBe(false); expect(ut).toMatch(/A +OK, 5 av \d+/);
  const t = readFileSync(join(rot, 'data/raw/historikk/A.json'), 'utf8'), h = JSON.parse(t); expect(Object.keys(h).sort()).toEqual(['aar', 'dager', 'hentet', 'prefiks', 'tid', 'utoverId']); expect(h.aar).toEqual([2024, 2025, 2026]);
  expect(Object.keys(h.dager)).toHaveLength(5); expect(Object.keys(h.tid)).toEqual(['SykkelUte']); expect(Object.values(h.dager)).toEqual([40, 40, 40, 40, 40]); expect(t).not.toMatch(/latlng|polyline|abc|turnavn/);
  kall = []; await hentHistorikk(o); expect(kall).toEqual(['A /api/athlete']); naa += 8 * 86_400_000; expect(rydd(o)).toContain('A.json');
});
test('sacalobra henter forsøk og beste watt, fortsetter der den slapp og lagrer ikke wattstrømmen', async () => {
  klargjor({ A: app('A', { turer: 6, kvote: 4 }), B: app('B'), C: app('C') }, ['C']);
  expect(await hentSegment(o)).toBe(false); expect(ut).toMatch(/A +FEIL: Mangler årets turer/); await hent(o);
  const f = join(rot, 'data/raw/strava/A.json'), m = raa('A'); writeFileSync(f, JSON.stringify({ ...m, aktiviteter: m.aktiviteter.map((a, i) => ({ ...a, device_watts: i !== 5 })) }));
  kall = []; expect(await hentSegment(o)).toBe(true); expect(ut).toMatch(/A +OK, 2 forsøk, watt fra 4 turer/); expect(ut).toMatch(/B +OK, har ikke kjørt segmentet/); expect(kall.some(k => k.startsWith('C'))).toBe(false);
  const t = readFileSync(join(rot, 'data/raw/sacalobra/A.json'), 'utf8'), r = JSON.parse(t); expect(r.forsok).toEqual([{ dag: '2025-03-12', tid: 2000, watt: 300 }, { dag: '2026-03-12', tid: 1900, watt: 300 }]);
  expect(Object.values(r.turer).filter(Boolean)).toHaveLength(4); expect(r.turer[apper.A.id * 1000 + 2]).toBeNull(); expect(Object.values(r.turer)[0]).toEqual({ dag: '2026-06-10', watt: [250, 250, null, null] }); expect(t.length).toBeLessThan(900); expect(t).not.toMatch(/turnavn/);
  kall = []; await hentSegment(o); expect(kall.filter(k => /activities\/\d+\/streams|segments\/\d+\/streams/.test(k))).toEqual([]);
  naa += 8 * 86_400_000; expect(rydd(o)).toEqual(expect.arrayContaining(['A.json', 'vei.json'])); expect(existsSync(join(rot, 'data/raw/sacalobra/A.json'))).toBe(false);
});
