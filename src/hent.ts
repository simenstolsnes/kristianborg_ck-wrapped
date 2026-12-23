import { randomBytes } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, statSync, writeSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename, join } from 'node:path';
import { jsonfiler, les, skriv } from './fil.ts';
import { avtrykk, lesNokler, Tokenlager, type Nokler } from './nokler.ts';
import { Strava, StravaFeil, tokenkall, type Miljo } from './strava.ts';
import { velgTurer } from './turer.ts';
import type { Aktivitet, Konfig, Kudosgiver, Medlemmer, RaaMedlem } from './typer.ts';

export interface Oppsett { rot: string; data: string; konfig: Konfig; m: Miljo; logg: (s: string) => void }
export const HOLDBARHET = 7 * 86_400_000; // Strava tillater ikke lagring lenger enn sju dager.
const PER_SIDE = 200, LANG_VENTING = 20 * 60_000;
const raafil = (o: Oppsett, p: string) => join(o.data, 'raw', 'strava', `${p}.json`);
const delfil = (o: Oppsett, p: string) => join(o.data, 'pagaar', `${p}.json`);
const klokke = (ms: number) => new Date(ms).toLocaleString('nb-NO', { timeZone: 'Europe/Oslo', weekday: 'short', hour: '2-digit', minute: '2-digit' });
const tekst = (e: unknown) => e instanceof StravaFeil ? e.message : e instanceof Error ? e.message : 'Ukjent feil.';

/** Låser datamappen, så to kjøringer aldri bruker det samme tokenet samtidig. */
export async function medLaas<T>(data: string, f: () => Promise<T>): Promise<T> {
  const fil = join(data, '.laas'); mkdirSync(data, { recursive: true });
  const lever = (pid: number) => { try { process.kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM'; } };
  for (let i = 0; ; i++) {
    try { const d = openSync(fil, 'wx'); writeSync(d, String(process.pid)); closeSync(d); break; } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
      const pid = Number(readFileSync(fil, 'utf8'));
      if (i || (pid && lever(pid))) throw new Error('En annen henting kjører allerede. Vent til den er ferdig.');
      rmSync(fil, { force: true });
    }
  }
  const slipp = () => rmSync(fil, { force: true }), avbryt = () => { slipp(); process.exit(130); };
  process.once('SIGINT', avbryt); process.once('exit', slipp);
  try { return await f(); } finally { slipp(); process.off('SIGINT', avbryt); process.off('exit', slipp); }
}

/** Hvem vi har lov til å hente. Uten medlemmer.json (på medlemmets egen maskin) må --medlem oppgis. */
export function velgMedlemmer(o: Oppsett, bare?: string): { nokler: Nokler[]; ikkeMed: [string, string][]; utenNokler: string[] } {
  const alle = lesNokler(o.rot), fil = join(o.rot, 'medlemmer.json');
  const liste = existsSync(fil) ? les<Medlemmer>(fil) : null;
  if (!liste && !bare) throw new Error('Fant ikke medlemmer.json. Bruk --medlem hvis du bare skal hente deg selv.');
  if (bare) {
    const p = [...new Set([...alle.keys(), ...Object.keys(liste ?? {})])].find(x => x.toLowerCase() === bare.toLowerCase());
    if (!p) throw new Error(`Fant ikke ${bare} i .env.`);
    if (liste && liste[p]?.med !== true) throw new Error(`${p} har ikke «med»: true i medlemmer.json, så ingenting hentes.`);
    if (!alle.has(p)) throw new Error(`Fant ingen nøkler for ${p} i .env.`);
    return { nokler: [alle.get(p)!], ikkeMed: [], utenNokler: [] };
  }
  const med = (p: string) => liste![p]?.med === true;
  return { nokler: [...alle.values()].filter(k => med(k.prefiks)), ikkeMed: [...alle.keys()].filter(p => !med(p)).map(p => [p, liste![p] ? 'Utelatt, «med» er ikke true i medlemmer.json' : 'UTELATT: har nøkler i .env, men står ikke i medlemmer.json']), utenNokler: Object.keys(liste!).filter(p => med(p) && !alle.has(p)) };
}

export const settId = (lager: Tokenlager, p: string, id: number) => { const l = lager.hent(p); if (l && l.utoverId !== id) lager.lagre(p, { ...l, utoverId: id }); };
export function likeKontoer(ider: Map<string, number>): string[][] {
  const g = new Map<number, string[]>();
  for (const [p, id] of ider) g.set(id, [...(g.get(id) ?? []), p]);
  return [...g.values()].filter(x => x.length > 1).map(x => x.sort());
}
export function tabell(rader: [string, string][]): string {
  const b = Math.max(6, ...rader.map(r => r[0].length));
  return [['Medlem', 'Status'], ...rader].map(([a, s]) => `  ${a.padEnd(b)}  ${s}`).join('\n');
}

/** Ett kall per medlem. Returnerer true når alle er klare. */
export async function sjekk(o: Oppsett, bare?: string): Promise<boolean> {
  const v = velgMedlemmer(o, bare), lager = new Tokenlager(o.data), ider = new Map<string, number>(), status = new Map<string, string>();
  const merke = { nokler: 'MANGLER NØKLER', token: 'UGYLDIG TOKEN', app: 'AVVIST APP', tilgang: 'MANGLER TILGANG', kvote: 'KVOTE BRUKT OPP', nett: 'FEIL', borte: 'FEIL' };
  for (const k of v.nokler) {
    const p = k.prefiks, s = new Strava(k, lager, o.m);
    try {
      const a = await s.hent<{ athlete?: { id?: number } }[]>('/athlete/activities', { per_page: 1 });
      const id = a[0]?.athlete?.id; if (id) { ider.set(p, id); settId(lager, p, id); }
      const scope = s.scope;
      status.set(p, !scope ? 'OK (Strava oppga ikke om private turer er med)' : scope.includes('activity:read_all') ? 'OK' : 'MANGLER PRIVATE TURER. Kjør godkjenn');
    } catch (e) {
      const slag = e instanceof StravaFeil ? e.slag : 'nett';
      status.set(p, `${merke[slag]}: ${tekst(e)}${slag === 'token' || slag === 'tilgang' ? ' Kjør godkjenn.' : ''}`);
    }
  }
  for (const g of likeKontoer(ider)) for (const p of g) status.set(p, `SAMME KONTO som ${g.filter(x => x !== p).join(' og ')}. Noen har logget inn som feil person`);
  for (const p of v.utenNokler) status.set(p, `MANGLER NØKLER: ${p}_CLIENT_ID finnes ikke i .env`);
  const klare = [...status.values()].filter(s => s.startsWith('OK')).length, antall = status.size;
  o.logg(tabell([...status, ...v.ikkeMed]));
  o.logg(`\n${klare} av ${antall} er klare.`);
  return klare === antall;
}

/** OAuth på localhost. Medlemmet logger inn selv, og vi ser aldri passordet. */
export async function godkjenn(o: Oppsett, bare: string, port = 8721): Promise<void> {
  const k = velgMedlemmer(o, bare).nokler[0], p = k.prefiks, lager = new Tokenlager(o.data);
  if (k.mangler.length) throw new Error(`Mangler ${k.mangler.join(' og ')} i .env.`);
  const state = randomBytes(24).toString('hex');
  await new Promise<void>((ferdig, feilet) => {
    let brukt = false, adresse = '';
    const slutt = (e?: Error) => { clearTimeout(ur); server.close(); server.closeAllConnections(); if (e) feilet(e); else ferdig(); };
    const server = createServer(async (req, res) => {
      const u = new URL(req.url ?? '/', 'http://localhost');
      const side = (t: string) => new Promise<void>(r => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', Connection: 'close' }); res.end(`<!doctype html><html lang="nb"><meta charset="utf-8"><title>Kristianborg</title><body style="font:20px/1.5 sans-serif;max-width:32em;margin:4em auto;padding:0 1em">${t}`, () => r()); });
      if (u.pathname === '/') {
        // Klient-ID-en går bare i omdirigeringen, så den aldri vises i terminalen.
        const q = new URLSearchParams({ client_id: k.id!, redirect_uri: `${adresse}/ferdig`, response_type: 'code', approval_prompt: 'force', scope: 'read,activity:read_all', state });
        res.writeHead(302, { Location: `${o.m.adresser.oauth}/authorize?${q}`, 'Cache-Control': 'no-store' }).end(); return;
      }
      if (u.pathname !== '/ferdig' || u.searchParams.get('state') !== state || brukt) { res.writeHead(404).end(); return; }
      brukt = true;
      try {
        if (u.searchParams.has('error') || !u.searchParams.get('code')) throw new Error('Innloggingen ble avbrutt i Strava. Ingenting er lagret.');
        if (!/activity:read/.test(u.searchParams.get('scope') ?? '')) throw new Error('Tilgang til aktiviteter ble ikke huket av i Strava. Prøv igjen.');
        const s = await tokenkall(o.m, { client_id: k.id!, client_secret: k.hemmelighet!, code: u.searchParams.get('code')!, grant_type: 'authorization_code' });
        const id = s.athlete?.id, lik = id && Object.entries(lager.alle()).find(([q, l]) => q !== p && l.utoverId === id);
        if (lik) throw new Error(`Dette er samme Strava-konto som ${lik[0]}. Ingenting er lagret. Logg ut av Strava og prøv igjen.`);
        const scope = u.searchParams.get('scope')!;
        lager.lagre(p, { refresh: s.refresh_token, access: s.access_token, utloper: s.expires_at, env: avtrykk(k), scope, utoverId: id });
        o.logg(`${p} er godkjent.${scope.includes('activity:read_all') ? '' : ' Private turer ble ikke huket av, så de kommer ikke med.'}`);
        await side('<h1>Ferdig</h1><p>Du kan lukke dette vinduet.</p>'); slutt();
      } catch (e) { await side('<h1>Det gikk ikke</h1><p>Se meldingen i terminalen.</p>'); slutt(new Error(tekst(e))); }
    });
    const ur = setTimeout(() => slutt(new Error('Ingen logget inn innen ti minutter. Prøv igjen.')), 600_000);
    server.on('error', () => slutt(new Error(`Port ${port} er opptatt.`)));
    server.listen(port, 'localhost', () => {
      const a = server.address(); adresse = `http://localhost:${typeof a === 'object' && a ? a.port : port}`;
      o.logg(`${p} må logge inn selv. Åpne ${adresse} i et privat nettleservindu, så dere ikke bruker feil Strava-konto.\nVenter på innlogging. Ctrl+C avbryter.`);
    });
  });
}

export type Rapport = Map<string, string>;
/** Kjører jobbene side om side. Når et medlem går tom for kvote, går vi videre til neste og kommer tilbake. */
export async function medKvote(o: Oppsett, jobber: Map<string, () => Promise<void>>, feil: Rapport): Promise<void> {
  const ko = [...jobber].map(([p, f]) => ({ p, f, klarFra: 0 }));
  let pa = 0;
  const arbeider = async () => {
    while (ko.length || pa) {
      const naa = o.m.naa(), i = ko.findIndex(j => j.klarFra <= naa);
      if (i < 0) {
        if (!ko.length) return;
        await o.m.vent(Math.max(50, Math.min(...ko.map(j => j.klarFra)) - naa)); continue;
      }
      const [j] = ko.splice(i, 1); pa++;
      try { await j.f(); } catch (e) {
        if (!(e instanceof StravaFeil && e.slag === 'kvote')) feil.set(j.p, tekst(e));
        else if (e.klarFra - o.m.naa() > LANG_VENTING) feil.set(j.p, `Døgnkvoten er brukt opp. Kjør hent igjen etter ${klokke(e.klarFra)}, så fortsetter den der den slapp.`);
        else { o.logg(`  ${j.p}: kvoten er brukt opp, fortsetter ${klokke(e.klarFra)}`); ko.push({ ...j, klarFra: e.klarFra }); }
      } finally { pa--; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, ko.length) }, arbeider));
}

/** Navn som Strava og sykkelcomputere lager selv, som «Morning Ride», «Sykkeltur på ettermiddagen» og «Bergen Landeveissykling». */
const AUTONAVN = /^(morning|lunch|afternoon|evening|night)\b.*\b(ride|activity|workout)$|^(morgen|formiddag|lunsj|ettermiddag|kveld|natt)\S*( \S+){0,3}$|^(\S*sykkeltur|\S*sykling)\b.*(morgen|formiddag|lunsj|ettermiddag|kveld|natt)\S*$|(cycling|biking|sykling)$/i;
export function tittel(navn: string): NonNullable<Aktivitet['tittel']> {
  const n = (navn ?? '').trim();
  return { tegn: [...n].length, emoji: /\p{Extended_Pictographic}/u.test(n), egen: !!n && !AUTONAVN.test(n) };
}
/** Bare feltene vi bruker. Navnet på turen og selve ruten lagres ikke, bare at det finnes et kart. */
export function slank(a: Aktivitet): Aktivitet {
  return {
    id: a.id, name: '', distance: a.distance, moving_time: a.moving_time, elapsed_time: a.elapsed_time, total_elevation_gain: a.total_elevation_gain,
    type: a.type, sport_type: a.sport_type, start_date: a.start_date, start_date_local: a.start_date_local, start_latlng: a.start_latlng,
    map: { summary_polyline: a.map?.summary_polyline ? a.private ? 'privat' : a.map.summary_polyline : null }, trainer: a.trainer, commute: a.commute, manual: a.manual, private: a.private,
    kudos_count: a.kudos_count ?? 0, comment_count: a.comment_count ?? 0, athlete_count: a.athlete_count ?? 1, total_photo_count: a.total_photo_count ?? 0,
    achievement_count: a.achievement_count ?? 0, workout_type: a.workout_type ?? null, tittel: tittel(a.name),
    max_speed: a.max_speed ?? 0, average_speed: a.average_speed ?? 0, average_watts: a.average_watts, max_watts: a.max_watts, device_watts: a.device_watts, kilojoules: a.kilojoules,
  };
}
interface Del { utoverId: number; foer: number; side: number; aktiviteter: Aktivitet[] }

export async function hent(o: Oppsett, valg: { medlem?: string; utenKudos?: boolean; paaNytt?: boolean } = {}): Promise<boolean> {
  const v = velgMedlemmer(o, valg.medlem), lager = new Tokenlager(o.data), feil: Rapport = new Map(), merknad: Rapport = new Map();
  for (const p of v.utenNokler) feil.set(p, `Fant ingen nøkler for ${p} i .env.`);
  const klient = new Map(v.nokler.map(k => [k.prefiks, new Strava(k, lager, o.m)])), ider = new Map<string, number>();
  const aktive = () => [...klient.keys()].filter(p => !feil.has(p));
  const jobber = (f: (p: string, s: Strava) => Promise<void>, hvem = aktive()) => medKvote(o, new Map(hvem.map(p => [p, () => f(p, klient.get(p)!)])), feil);
  const gammel = (p: string): RaaMedlem | null => {
    if (!existsSync(raafil(o, p))) return null;
    let r: RaaMedlem; try { r = les<RaaMedlem>(raafil(o, p)); } catch { return null; }
    return r.utoverId === ider.get(p) && o.m.naa() - Date.parse(r.hentet) < HOLDBARHET ? r : null;
  };

  o.logg('Sjekker kontoene.');
  await jobber(async (p, s) => { const { id } = await s.hent<{ id: number }>('/athlete'); ider.set(p, id); settId(lager, p, id); });
  // Tokenlageret kjenner også dem som ikke hentes nå.
  const kjente = new Map(Object.entries(lager.alle()).flatMap(([p, l]) => l.utoverId ? [[p, l.utoverId] as [string, number]] : []));
  const like = likeKontoer(new Map([...kjente, ...ider])).filter(g => g.some(p => ider.has(p)));
  if (like.length) throw new Error(`Stoppet: ${like.map(g => g.join(' og ')).join(', ')} gir samme Strava-konto. Kjør godkjenn for den som er feil.`);

  o.logg('Henter aktiviteter.');
  const { fra, til } = o.konfig.periode, DOGN = 86_400;
  await jobber(async (p, s) => {
    if (!valg.paaNytt && gammel(p)) { merknad.set(p, 'var allerede hentet'); return; }
    let d: Del = { utoverId: ider.get(p)!, foer: Math.floor(o.m.naa() / 1000), side: 1, aktiviteter: [] };
    if (existsSync(delfil(o, p))) {
      try { const x = les<Del>(delfil(o, p)); if (x.utoverId === d.utoverId && d.foer - x.foer < DOGN) d = x; } catch { /* Begynn på nytt. */ }
    }
    // Ett døgn ekstra i hver ende. Beregningen kutter på lokal dato.
    const etter = Date.parse(fra) / 1000 - DOGN, foer = Math.min(d.foer, til ? Date.parse(til) / 1000 + 2 * DOGN : Infinity);
    for (;;) {
      const l = await s.hent<Aktivitet[]>('/athlete/activities', { after: etter, before: foer, page: d.side, per_page: PER_SIDE });
      if (!l.length) break; // Strava kan gi halvfulle sider, så bare en tom side betyr slutt.
      d.aktiviteter.push(...l.map(slank)); d.side++; skriv(delfil(o, p), d);
    }
    const forrige = gammel(p), kudos: NonNullable<RaaMedlem['kudos']> = {};
    const g = forrige?.kudosHentet && o.m.naa() - Date.parse(forrige.kudosHentet) < HOLDBARHET - DOGN * 1000 ? forrige : null;
    const antall = new Map(g?.aktiviteter.map(a => [a.id, a.kudos_count]));
    for (const a of d.aktiviteter) if (g?.kudos?.[a.id] && antall.get(a.id) === a.kudos_count) kudos[a.id] = g.kudos[a.id];
    const ny: RaaMedlem = { prefiks: p, utoverId: d.utoverId, hentet: new Date(d.foer * 1000).toISOString(), aktiviteter: d.aktiviteter };
    if (Object.keys(kudos).length) { ny.kudos = kudos; ny.kudosHentet = g!.kudosHentet; }
    skriv(raafil(o, p), ny); rmSync(delfil(o, p), { force: true });
  });

  if (!valg.utenKudos) {
    const trengs = new Map<string, Aktivitet[]>();
    for (const p of aktive()) {
      const r = les<RaaMedlem>(raafil(o, p));
      const l = velgTurer([r], { [p]: { navn: p, med: true } }, o.konfig).turer.filter(t => !t.privat && t.a.kudos_count > 0 && !r.kudos?.[t.a.id]).map(t => t.a);
      if (l.length) trengs.set(p, l);
    }
    if (trengs.size) {
      const maks = Math.max(...[...trengs.values()].map(l => l.length));
      o.logg(`Henter kudosgivere, ett kall per tur:\n${[...trengs].map(([p, l]) => `  ${p}: ${l.length} kall`).join('\n')}\n  Med 100 kall per kvarter tar det rundt ${Math.max(1, Math.floor((maks - 1) / 95) * 15)} minutter. Du kan stoppe med Ctrl+C og fortsette senere.`);
      await jobber(async (p, s) => {
        const r = les<RaaMedlem>(raafil(o, p)); r.kudos ??= {}; r.kudosHentet ??= new Date(o.m.naa()).toISOString();
        for (const a of trengs.get(p)!) {
          if (r.kudos[a.id]) continue;
          const alle: Kudosgiver[] = [];
          try {
            for (let side = 1; ; side++) {
              const l = await s.hent<Kudosgiver[]>(`/activities/${a.id}/kudos`, { page: side, per_page: PER_SIDE });
              alle.push(...l.map(x => ({ firstname: x.firstname, lastname: x.lastname })));
              if (l.length < PER_SIDE && alle.length >= a.kudos_count || !l.length) break;
            }
          } catch (e) {
            if (e instanceof StravaFeil && e.slag === 'tilgang') { merknad.set(p, 'uten kudosgivere, Strava ga ikke tilgang'); return; }
            if (!(e instanceof StravaFeil && e.slag === 'borte')) throw e;
            // Er alt borte, er endepunktet trolig stengt. Ett enkelt treff betyr at turen er slettet.
            if (!Object.keys(r.kudos).length) { merknad.set(p, 'uten kudosgivere, Strava fant dem ikke'); return; }
          }
          r.kudos[a.id] = alle; skriv(raafil(o, p), r);
        }
      }, [...trengs.keys()]);
    }
  }
  const rader = [...new Set([...klient.keys(), ...feil.keys()])].map((p): [string, string] => {
    const r = ider.has(p) ? gammel(p) : null, tatt = r ? `${r.aktiviteter.length} aktiviteter, kudosgivere for ${Object.keys(r.kudos ?? {}).length} turer` : '';
    return [p, feil.has(p) ? `FEIL: ${feil.get(p)}${tatt ? ` (har ${tatt})` : ''}` : `OK, ${tatt}${merknad.has(p) ? ` (${merknad.get(p)})` : ''}`];
  });
  o.logg(`\n${tabell([...rader, ...v.ikkeMed])}\n\n${rader.length - feil.size} av ${rader.length} er ferdige. Filene ligger i data/raw/strava/ og må slettes innen sju dager.`);
  return !feil.size;
}

/** Leser alle medlemsfiler. Ligger samme medlem to steder, gjelder den nyeste. */
export function lesRaa(raw: string, naa: number, syntetisk: boolean): { raa: RaaMedlem[]; forGamle: string[] } {
  const ut = new Map<string, RaaMedlem>();
  for (const f of [...jsonfiler(raw), ...jsonfiler(join(raw, 'strava'))]) {
    const r = les<RaaMedlem>(f);
    if (!r.prefiks || !Array.isArray(r.aktiviteter)) throw new Error(`${basename(f)} er ikke en medlemsfil.`);
    if ((ut.get(r.prefiks)?.hentet ?? '') < r.hentet) ut.set(r.prefiks, r);
  }
  const raa = [...ut.values()], gammel = (r: RaaMedlem) => !syntetisk && naa - Math.min(Date.parse(r.hentet), Date.parse(r.kudosHentet ?? r.hentet)) > HOLDBARHET;
  return { raa, forGamle: raa.filter(gammel).map(r => r.prefiks) };
}

/** Sletter Strava-data eldre enn sju dager, eller alt med alt: true. Rører aldri tokens, værdata eller testdata. */
export function rydd(o: Oppsett, alt = false): string[] {
  const alder = (f: string) => {
    try {
      const j = les<Partial<RaaMedlem> & { foer?: number; meta?: { generert: string } }>(f);
      const t = [j.hentet, j.kudosHentet, j.meta?.generert].filter(x => x !== undefined).map(x => Date.parse(x)); if (j.foer) t.push(j.foer * 1000);
      return o.m.naa() - Math.min(...t, statSync(f).mtimeMs);
    } catch { return o.m.naa() - statSync(f).mtimeMs; }
  };
  const raw = join(o.data, 'raw'), slettet: string[] = [];
  for (const f of [...jsonfiler(raw), ...jsonfiler(join(raw, 'strava')), ...['historikk', 'sacalobra', 'segment'].flatMap(m => jsonfiler(join(raw, m))), ...jsonfiler(join(o.data, 'pagaar')), join(o.data, 'wrapped.json'), join(o.data, 'kontrollrapport.md')]) {
    if (existsSync(f) && (alt || alder(f) > HOLDBARHET)) { rmSync(f); slettet.push(basename(f)); }
  }
  return slettet;
}
