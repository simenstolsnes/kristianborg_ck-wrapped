import { avtrykk, hemmelig, type Lagret, type Nokler, type Tokenlager } from './nokler.ts';

export type Feilslag = 'nokler' | 'token' | 'app' | 'tilgang' | 'borte' | 'kvote' | 'nett';
/** Meldingen inneholder aldri svaret fra Strava, bare vår egen tekst. */
export class StravaFeil extends Error {
  slag: Feilslag; klarFra: number;
  constructor(slag: Feilslag, melding: string, klarFra = 0) { super(melding); this.slag = slag; this.klarFra = klarFra; }
}
export interface Adresser { api: string; oauth: string }
export interface Miljo { adresser: Adresser; naa: () => number; vent: (ms: number) => Promise<void> }
export interface Tokensvar { access_token: string; refresh_token: string; expires_at: number; scope?: string; athlete?: { id: number } }

const KVARTER = 900_000, DOGN = 86_400_000;
const neste = (naa: number, steg: number) => (Math.floor(naa / steg) + 1) * steg + 5000;

/** Leser kvoten fra svaret. Gir tidspunktet appen er klar igjen, eller 0 når det er kvote igjen. */
export function kvoteBruktTil(h: Headers, naa: number): number {
  let klar = 0;
  for (const n of ['X-RateLimit', 'X-ReadRateLimit']) {
    const tall = (s: string) => (h.get(`${n}-${s}`) ?? '').split(',').map(x => Number.parseInt(x, 10));
    const [g15, gDogn] = tall('Limit'), [b15, bDogn] = tall('Usage');
    if (b15 >= g15) klar = Math.max(klar, neste(naa, KVARTER));
    if (bDogn >= gDogn) klar = Math.max(klar, neste(naa, DOGN)); // Døgnkvoten nullstilles ved midnatt UTC.
  }
  return klar;
}

type Fault = { errors?: { resource?: string; field?: string; code?: string }[] };
/** Strava dokumenterer ikke feilkodene, så vi ser etter kjennetegn og faller tilbake på statuskoden. */
export function tolkFeil(status: number, f: Fault | null, token: boolean): StravaFeil {
  const e = (Array.isArray(f?.errors) ? f.errors : []).map(x => `${x.resource} ${x.field} ${x.code}`.toLowerCase()).join(' ');
  if (token) {
    if (/refresh|code|authorizationcode/.test(e.replace(/undefined/g, '')) && !/client/.test(e)) return new StravaFeil('token', 'Tokenet er ugyldig eller brukt opp.');
    if (/application|client/.test(e) || status === 401 || status === 402 || status === 403) return new StravaFeil('app', 'Strava avviste appen. Sjekk klient-ID, hemmelighet og Strava-abonnement.');
    return new StravaFeil('token', `Strava godtok ikke tokenet (${status}).`);
  }
  if (/permission|scope/.test(e)) return new StravaFeil('tilgang', 'Tokenet mangler tilgang til aktiviteter.');
  if (status === 401) return new StravaFeil('token', 'Tokenet er ugyldig.');
  if (status === 402 || (status === 403 && /application|status|inactive|subscription/.test(e))) return new StravaFeil('app', 'Strava avviste appen. Sjekk at den er aktiv og at eieren har abonnement.');
  if (status === 403) return new StravaFeil('tilgang', 'Strava ga ikke tilgang (403).');
  if (status === 404) return new StravaFeil('borte', 'Fant ikke det vi spurte om (404).');
  return new StravaFeil('nett', `Uventet svar fra Strava (${status}).`);
}

export async function tokenkall(m: Miljo, felt: Record<string, string>): Promise<Tokensvar> {
  const r = await send(m, `${m.adresser.oauth}/token`, { method: 'POST', body: new URLSearchParams(felt) });
  if (r.status === 429) throw new StravaFeil('kvote', 'Kvoten er brukt opp.', kvoteBruktTil(r.headers, m.naa()) || neste(m.naa(), KVARTER));
  const j = await r.json().catch(() => null) as (Tokensvar & Fault) | null;
  if (!r.ok) throw tolkFeil(r.status, j, true);
  if (!j?.access_token || !j.refresh_token || !j.expires_at) throw new StravaFeil('nett', 'Tokensvaret fra Strava var ufullstendig.');
  hemmelig(j.access_token); hemmelig(j.refresh_token);
  return j;
}

async function send(m: Miljo, url: string, init: RequestInit): Promise<Response> {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(30_000) });
      if (r.status < 500 || i === 3) return r;
    } catch { if (i === 3) throw new StravaFeil('nett', 'Fikk ikke kontakt med Strava.'); }
    await m.vent([1000, 4000, 10_000][i]);
  }
}

/** Én klient per medlem, siden hvert medlem har sin egen app og kvote. */
export class Strava {
  kall = 0; private klarFra = 0; private lofte: Promise<Lagret> | null = null;
  private k: Nokler; private lager: Tokenlager; private m: Miljo;
  constructor(k: Nokler, lager: Tokenlager, m: Miljo) { this.k = k; this.lager = lager; this.m = m; }

  /** Scope fra siste tokensvar, hvis Strava oppga det. */
  get scope(): string | undefined { return this.lager.hent(this.k.prefiks)?.scope; }

  private async token(tving = false): Promise<Lagret> {
    const { k, lager, m } = this;
    if (k.mangler.length) throw new StravaFeil('nokler', `Mangler ${k.mangler.join(' og ')} i .env.`);
    const l = lager.hent(k.prefiks), env = avtrykk(k);
    // Er .env endret siden sist, gjelder den. Ellers gjelder tokenet vi fikk sist.
    const lagret = l && (l.env === env || !k.refresh) ? l : undefined;
    if (lagret && !tving && lagret.utloper * 1000 > m.naa() + 300_000) return lagret;
    const refresh = lagret?.refresh ?? k.refresh;
    if (!refresh) throw new StravaFeil('nokler', `Mangler ${k.prefiks}_REFRESH_TOKEN i .env. Kjør godkjenn i stedet.`);
    const s = await tokenkall(m, { client_id: k.id!, client_secret: k.hemmelighet!, grant_type: 'refresh_token', refresh_token: refresh });
    const ny: Lagret = { refresh: s.refresh_token, access: s.access_token, utloper: s.expires_at, env, scope: s.scope ?? lagret?.scope, utoverId: l?.utoverId };
    lager.lagre(k.prefiks, ny); // Det gamle tokenet er allerede dødt, så dette må skje før noe annet.
    return ny;
  }

  async hent<T>(sti: string, sporring: Record<string, string | number> = {}): Promise<T> {
    if (this.klarFra > this.m.naa()) throw new StravaFeil('kvote', 'Kvoten er brukt opp.', this.klarFra);
    for (let forsok = 0; ; forsok++) {
      this.lofte ??= this.token(forsok > 0).finally(() => { this.lofte = null; });
      const { access } = await this.lofte;
      const q = new URLSearchParams(Object.entries(sporring).map(([a, b]) => [a, String(b)]));
      const r = await send(this.m, `${this.m.adresser.api}${sti}${q.size ? `?${q}` : ''}`, { headers: { Authorization: `Bearer ${access}` } });
      this.kall++; this.klarFra = kvoteBruktTil(r.headers, this.m.naa());
      if (r.status === 429) { this.klarFra ||= neste(this.m.naa(), KVARTER); throw new StravaFeil('kvote', 'Kvoten er brukt opp.', this.klarFra); }
      const j = await r.json().catch(() => null) as T | Fault | null;
      if (r.ok) { if (j === null) throw new StravaFeil('nett', 'Svaret fra Strava kunne ikke leses.'); return j as T; }
      const f = tolkFeil(r.status, j as Fault, false);
      if (f.slag !== 'token' || forsok) throw f;
    }
  }
}
