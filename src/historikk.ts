import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Aktivitet, Historikk, Medlemmer, RaaMedlem, Tur, Wrapped } from './typer.ts';
import { les, skriv } from './fil.ts';
import { HOLDBARHET, likeKontoer, medKvote, settId, tabell, velgMedlemmer, type Oppsett, type Rapport } from './hent.ts';
import { Tokenlager } from './nokler.ts';
import { Strava } from './strava.ts';
import { treningstid } from './trening.ts';
import { velgTurer } from './turer.ts';

const DOGN = 86_400, ANTALL = 3;

/** Henter de tre foregående årene. Turene holdes bare i minnet, og bare kilometer per dag og tid per idrett og dag lagres. */
export async function hentHistorikk(o: Oppsett, valg: { medlem?: string; paaNytt?: boolean } = {}): Promise<boolean> {
  const v = velgMedlemmer(o, valg.medlem), lager = new Tokenlager(o.data), feil: Rapport = new Map(), status = new Map<string, string>(), ider = new Map<string, number>();
  for (const p of v.utenNokler) feil.set(p, `Fant ingen nøkler for ${p} i .env.`);
  const klient = new Map(v.nokler.map(k => [k.prefiks, new Strava(k, lager, o.m)])), aar = Array.from({ length: ANTALL }, (_, i) => o.konfig.aar - ANTALL + i);
  const fil = (p: string) => join(o.data, 'raw', 'historikk', `${p}.json`);
  o.logg(`Sjekker kontoene og henter ${aar[0]}–${aar.at(-1)}.`);
  await medKvote(o, new Map([...klient].map(([p, s]) => [p, async () => { const { id } = await s.hent<{ id: number }>('/athlete'); ider.set(p, id); settId(lager, p, id); }])), feil);
  const like = likeKontoer(ider); if (like.length) throw new Error(`Stoppet: ${like.map(g => g.join(' og ')).join(', ')} gir samme Strava-konto. Kjør godkjenn for den som er feil.`);
  const paa = new Map<string, { side: number; alle: Aktivitet[] }>(); // Blir kvoten brukt opp, fortsetter vi på samme side.
  await medKvote(o, new Map([...klient].filter(([p]) => !feil.has(p)).map(([p, s]) => [p, async () => {
    if (!valg.paaNytt && existsSync(fil(p))) {
      const h = les<Historikk>(fil(p));
      if (h.tid && h.utoverId === ider.get(p) && h.aar.join() === aar.join() && o.m.naa() - Date.parse(h.hentet) < HOLDBARHET) { status.set(p, 'var allerede hentet'); return; }
    }
    const hentet = new Date(o.m.naa()).toISOString(), d = paa.get(p) ?? { side: 1, alle: [] }, { alle } = d; paa.set(p, d);
    for (;;) {
      const l = await s.hent<Aktivitet[]>('/athlete/activities', { after: Date.UTC(aar[0], 0, 1) / 1000 - DOGN, before: Date.UTC(o.konfig.aar, 0, 1) / 1000 + DOGN, page: d.side, per_page: 200 });
      if (!l.length) break;
      alle.push(...l); d.side++;
    }
    // Samme regler som for årets turer, så årene kan sammenlignes.
    const { turer } = velgTurer([{ prefiks: p, utoverId: ider.get(p)!, hentet, aktiviteter: alle }], { [p]: { navn: p, med: true } }, { ...o.konfig, periode: { fra: `${aar[0]}-01-01`, til: `${aar.at(-1)}-12-31` } });
    const dager: Record<string, number> = {}; for (const t of turer) dager[t.dag] = (dager[t.dag] ?? 0) + t.km;
    skriv(fil(p), { prefiks: p, utoverId: ider.get(p)!, hentet, aar, dager, tid: treningstid(alle, o.konfig.aar - 1, o.konfig) } satisfies Historikk);
    status.set(p, `${turer.length} av ${alle.length} aktiviteter teller`);
  }])), feil);
  const rader = [...new Set([...klient.keys(), ...feil.keys()])].map((p): [string, string] => [p, feil.has(p) ? `FEIL: ${feil.get(p)}` : `OK, ${status.get(p)}`]);
  o.logg(`\n${tabell([...rader, ...v.ikkeMed])}\n\n${rader.length - feil.size} av ${rader.length} er ferdige. Kjør beregn for å oppdatere presentasjonen.`);
  return !feil.size;
}

/** Klubbens kilometer fra nyttår til samme dato hvert år. Et uferdig år skal ikke måles mot hele år. */
export function lagUtvikling(turer: Tur[], raa: RaaMedlem[], historikk: Historikk[], medlemmer: Medlemmer, aar: number, til: string): { ut: Wrapped['utvikling']; kontroll: { til: string; mangler: string[] } } {
  const med = raa.filter(r => medlemmer[r.prefiks]?.med), forrige = Array.from({ length: ANTALL }, (_, i) => aar - ANTALL + i);
  const h = new Map(historikk.map(x => [x.prefiks, x])), mangler = med.map(r => r.prefiks).filter(p => !forrige.every(y => h.get(p)?.aar.includes(y)));
  // Ble noen hentet før i dag, stopper tallene deres der. Da stopper vi alle årene samme dag.
  const slutt = [til, ...med.map(r => r.hentet.slice(0, 10))].reduce((a, b) => a < b ? a : b), md = slutt.slice(5);
  const ut = forrige.map(y => {
    const km = med.map(r => Object.entries(h.get(r.prefiks)?.dager ?? {}).reduce((s, [d, k]) => +d.slice(0, 4) === y && d.slice(5) <= md ? s + k : s, 0));
    return { aar: y, km: Math.round(km.reduce((a, b) => a + b, 0)), ryttere: km.filter(x => x > 0).length };
  });
  ut.push({ aar, km: Math.round(turer.reduce((s, t) => s + t.km, 0)), ryttere: new Set(turer.map(t => t.p)).size });
  const personer = med.flatMap(r => {
    const foer = Object.entries(h.get(r.prefiks)?.dager ?? {}).reduce((s, [d, k]) => +d.slice(0, 4) === aar - 1 && d.slice(5) <= md ? s + k : s, 0), naa = turer.reduce((s, t) => t.p === r.prefiks ? s + t.km : s, 0);
    return foer || naa ? [{ navn: medlemmer[r.prefiks].navn, km: Math.round(naa) - Math.round(foer), prosent: foer ? Math.round(100 * (naa / foer - 1)) : null }] : [];
  }).sort((a, b) => a.km - b.km || a.navn.localeCompare(b.navn, 'nb'));
  return { ut: mangler.length || !ut[ANTALL - 1].km ? null : { til: md, aar: ut, personer }, kontroll: { til: md, mangler } };
}
