import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { les, skriv } from './fil.ts';

/** Alt som er registrert her, byttes ut med *** før noe skrives til skjermen. */
const hemmelige = new Set<string>();
export function hemmelig<T extends string | undefined>(s: T): T { if (s && s.length >= 4) hemmelige.add(s); return s; }
export function vask(tekst: string): string { for (const h of hemmelige) tekst = tekst.replaceAll(h, '***'); return tekst; }

export interface Nokler { prefiks: string; id?: string; hemmelighet?: string; refresh?: string; mangler: string[] }

/** Finner medlemmene ut fra variabler som slutter på _CLIENT_ID, _CLIENT_SECRET eller _REFRESH_TOKEN. Leser bare, skriver aldri. */
export function lesNokler(rot: string): Map<string, Nokler> {
  const fil = join(rot, '.env');
  if (!existsSync(fil)) throw new Error('Fant ikke .env.');
  const env = parseEnv(readFileSync(fil, 'utf8').replace(/^\uFEFF/, '')), ut = new Map<string, Nokler>();
  for (const n of Object.keys(env)) {
    const p = /^(.+)_(CLIENT_ID|CLIENT_SECRET|REFRESH_TOKEN)$/.exec(n)?.[1];
    if (!p || ut.has(p)) continue;
    const hent = (d: string) => hemmelig(env[`${p}_${d}`]?.trim() || undefined);
    const k: Nokler = { prefiks: p, id: hent('CLIENT_ID'), hemmelighet: hent('CLIENT_SECRET'), refresh: hent('REFRESH_TOKEN'), mangler: [] };
    if (!k.id) k.mangler.push(`${p}_CLIENT_ID`);
    if (!k.hemmelighet) k.mangler.push(`${p}_CLIENT_SECRET`);
    ut.set(p, k);
  }
  return ut;
}

export interface Lagret { refresh: string; access: string; utloper: number; /** Avtrykk av .env-verdiene da tokenet ble lagret. */ env: string; scope?: string; utoverId?: number }

/** data/tokens.json. Hvert medlem leses og skrives for seg, så de andre aldri mister tokenet sitt. */
export class Tokenlager {
  private fil: string;
  constructor(data: string) { this.fil = join(data, 'tokens.json'); }
  alle(): Record<string, Lagret> {
    const a = existsSync(this.fil) ? les<Record<string, Lagret>>(this.fil) : {};
    for (const l of Object.values(a)) { hemmelig(l.refresh); hemmelig(l.access); }
    return a;
  }
  hent(p: string): Lagret | undefined { return this.alle()[p]; }
  lagre(p: string, l: Lagret): void { hemmelig(l.refresh); hemmelig(l.access); skriv(this.fil, { ...this.alle(), [p]: l }); }
}
export const avtrykk = (k: Nokler): string => createHash('sha256').update(`${k.id}|${k.refresh ?? ''}`).digest('hex').slice(0, 24);
