import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

/** Feilmeldingen fra JSON.parse kan sitere innholdet, så den slippes aldri videre. */
export function les<T>(fil: string): T {
  const tekst = readFileSync(fil, 'utf8').replace(/^\uFEFF/, '');
  try { return JSON.parse(tekst) as T; } catch { throw new Error(`${basename(fil)} er ikke gyldig JSON. Se etter manglende komma eller hermetegn.`); }
}
/** Skriv til en midlertidig fil først, så en avbrutt kjøring aldri etterlater en halv fil. */
export function skriv(fil: string, innhold: unknown): void {
  mkdirSync(dirname(fil), { recursive: true });
  writeFileSync(fil + '.tmp', typeof innhold === 'string' ? innhold : JSON.stringify(innhold), { mode: 0o600, flush: true });
  for (let i = 0; ; i++) {
    try { renameSync(fil + '.tmp', fil); return; } catch (e) {
      // Virusskannere i Windows kan holde filen et øyeblikk.
      if (i >= 20) throw new Error(`Fikk ikke lagret ${basename(fil)} (${(e as NodeJS.ErrnoException).code ?? 'ukjent'}).`);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
    }
  }
}
export const jsonfiler = (mappe: string): string[] => existsSync(mappe) ? readdirSync(mappe).filter(f => f.endsWith('.json')).map(f => join(mappe, f)) : [];
