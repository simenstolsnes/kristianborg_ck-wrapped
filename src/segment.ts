import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Aktivitet, RaaMedlem, RaaSegment, Segmentvei } from './typer.ts';
import { les, skriv } from './fil.ts';
import { HOLDBARHET, likeKontoer, medKvote, settId, tabell, velgMedlemmer, type Oppsett, type Rapport } from './hent.ts';
import { Tokenlager } from './nokler.ts';
import { besteWatt, FAKTORER, kalibreringsvindu } from './sacalobra.ts';
import { Strava, StravaFeil } from './strava.ts';
import { DOGN } from './tid.ts';

interface Innsats { activity?: { id: number }; segment?: { id: number }; start_date_local: string; elapsed_time: number; average_watts?: number; device_watts?: boolean }
interface Strommer { time?: { data: number[] }; watts?: { data: (number | null)[] } }
const medWatt = (a: Aktivitet) => !!a.device_watts && a.moving_time >= FAKTORER[0][0] && /^(?!E).*Ride$/.test(a.sport_type);
const slank = (e: Innsats): RaaSegment['forsok'][number] => ({ dag: e.start_date_local.slice(0, 10), tid: e.elapsed_time, watt: e.device_watts && e.average_watts ? e.average_watts : null });

/** Henter alle forsøk på segmentet, og beste watt per tur for dem som har kjørt det. Selve wattstrømmene lagres aldri. */
export async function hentSegment(o: Oppsett, valg: { medlem?: string; paaNytt?: boolean } = {}): Promise<boolean> {
  const v = velgMedlemmer(o, valg.medlem), lager = new Tokenlager(o.data), feil: Rapport = new Map(), status = new Map<string, string>(), ider = new Map<string, number>();
  for (const p of v.utenNokler) feil.set(p, `Fant ingen nøkler for ${p} i .env.`);
  const { segment: id } = o.konfig.sacalobra, aar = o.konfig.aar, klient = new Map(v.nokler.map(k => [k.prefiks, new Strava(k, lager, o.m)]));
  const fil = (p: string) => join(o.data, 'raw', 'sacalobra', `${p}.json`), profil = join(o.data, 'raw', 'segment', 'vei.json'), fersk = (t: string) => o.m.naa() - Date.parse(t) < HOLDBARHET;
  o.logg('Sjekker kontoene og henter forsøkene.');
  await medKvote(o, new Map([...klient].map(([p, s]) => [p, async () => { const { id } = await s.hent<{ id: number }>('/athlete'); ider.set(p, id); settId(lager, p, id); }])), feil);
  const like = likeKontoer(ider); if (like.length) throw new Error(`Stoppet: ${like.map(g => g.join(' og ')).join(', ')} gir samme Strava-konto. Kjør godkjenn for den som er feil.`);
  const paaNytt = new Set(valg.paaNytt ? klient.keys() : []);
  await medKvote(o, new Map([...klient].filter(([p]) => !feil.has(p)).map(([p, s]) => [p, async () => {
    const aktivitetsfil = join(o.data, 'raw', 'strava', `${p}.json`);
    if (!existsSync(aktivitetsfil)) throw new Error('Mangler årets turer. Kjør hent først.');
    if (!existsSync(profil) || !fersk(les<Segmentvei>(profil).hentet)) {
      const r = await s.hent<{ distance: { data: number[] }; altitude: { data: number[] }; latlng: { data: number[][] } }>(`/segments/${id}/streams`, { keys: 'distance,altitude,latlng', key_by_type: 'true' });
      skriv(profil, { hentet: new Date(o.m.naa()).toISOString(), avstand: r.distance.data, hoyde: r.altitude.data, punkter: r.latlng.data } satisfies Segmentvei);
    }
    let r: RaaSegment | null = existsSync(fil(p)) && !paaNytt.has(p) ? les<RaaSegment>(fil(p)) : null;
    if (!r || r.utoverId !== ider.get(p) || !fersk(r.hentet)) r = { prefiks: p, utoverId: ider.get(p)!, hentet: new Date(o.m.naa()).toISOString(), forsok: [], turer: {} };
    const { athlete_segment_stats: st } = await s.hent<{ athlete_segment_stats?: { effort_count: number; pr_activity_id: number | null } }>(`/segments/${id}`);
    if (!st?.effort_count) { r.forsok = []; r.turer = {}; skriv(fil(p), r); paaNytt.delete(p); status.set(p, 'har ikke kjørt segmentet'); return; }
    const l = await s.hent<Innsats[]>('/segment_efforts', { segment_id: id, per_page: 200 });
    // Forsøk som ikke er synlige for alle, mangler i listen. Persen finnes likevel på selve turen.
    if (st.pr_activity_id && !l.some(e => e.activity?.id === st.pr_activity_id)) {
      const a = await s.hent<{ segment_efforts?: Innsats[] }>(`/activities/${st.pr_activity_id}`, { include_all_efforts: 'true' });
      l.push(...(a.segment_efforts ?? []).filter(e => e.segment?.id === id));
    }
    r.forsok = l.map(slank).sort((a, b) => a.dag < b.dag ? -1 : 1); skriv(fil(p), r); paaNytt.delete(p);
    const turer = les<RaaMedlem>(aktivitetsfil).aktiviteter.filter(a => medWatt(a) && +a.start_date_local.slice(0, 4) === aar);
    // Mangler watt fra i år og i fjor, trengs formen rundt fjorårets forsøk.
    if (!r.forsok.some(f => +f.dag.slice(0, 4) >= aar - 1 && f.watt) && !r.forsok.some(f => +f.dag.slice(0, 4) === aar)) {
      const f = r.forsok.filter(x => +x.dag.slice(0, 4) === aar - 1).sort((a, b) => a.tid - b.tid)[0], t = f && Date.parse(f.dag), dager = f && kalibreringsvindu(o.konfig, f.dag);
      if (t) for (let side = 1; ; side++) {
        const x = await s.hent<Aktivitet[]>('/athlete/activities', { after: (t - dager * DOGN) / 1000, before: (t + (dager + 1) * DOGN) / 1000, page: side, per_page: 200 });
        if (!x.length) break; turer.push(...x.filter(a => medWatt(a) && !turer.some(b => b.id === a.id)));
      }
    }
    const igjen = turer.filter(a => !(a.id in r.turer)); if (igjen.length) o.logg(`  ${p}: ${igjen.length} turer med wattmåler`);
    for (const a of igjen) {
      let x: Strommer | null = null;
      try { x = await s.hent<Strommer>(`/activities/${a.id}/streams`, { keys: 'time,watts', key_by_type: 'true' }); } catch (e) { if (!(e instanceof StravaFeil && e.slag === 'borte')) throw e; }
      r.turer[a.id] = x?.time && x.watts ? { dag: a.start_date_local.slice(0, 10), watt: besteWatt(x.time.data, x.watts.data) } : null; skriv(fil(p), r);
    }
    status.set(p, `${r.forsok.length} forsøk, watt fra ${Object.values(r.turer).filter(Boolean).length} turer`);
  }])), feil);
  const rader = [...new Set([...klient.keys(), ...feil.keys()])].map((p): [string, string] => [p, feil.has(p) ? `FEIL: ${feil.get(p)}` : `OK, ${status.get(p)}`]);
  o.logg(`\n${tabell([...rader, ...v.ikkeMed])}\n\n${rader.length - feil.size} av ${rader.length} er ferdige. Kjør beregn for å oppdatere presentasjonen.`);
  return !feil.size;
}
