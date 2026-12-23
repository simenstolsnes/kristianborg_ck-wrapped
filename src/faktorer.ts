import type { Tur } from './typer.ts';
import type { Turvaer } from './vaer.ts';
import { grupper } from './topplister.ts';
import { avstandKm } from './tid.ts';
import { startsted } from './turer.ts';

/** Alt modellen får vite om en tur. Kommentarer er ikke med, for de kommer etter turen, akkurat som kudos. */
export const FAKTORER = ['lengde', 'hoydemeter', 'fart', 'bilder', 'klokka', 'ukedag', 'maaned', 'folge', 'pause', 'rekorder', 'tittellengde', 'emoji', 'egentittel', 'terreng', 'pendling', 'borte', 'regn', 'temperatur', 'ritt', 'stopp'] as const;
export type Faktor = typeof FAKTORER[number];

export function lagFaktorer(turer: Tur[], alle: Tur[], hjem: number[], radius: number, vaer: (t: Tur) => Turvaer | null): Record<Faktor, number>[] {
  const forrige = new Map<Tur, number>();
  for (const l of grupper(alle, t => t.p).values()) { const s = [...l].sort((a, b) => Date.parse(a.a.start_date) - Date.parse(b.a.start_date)); s.forEach((t, i) => forrige.set(t, i ? (Date.parse(t.a.start_date) - Date.parse(s[i - 1].a.start_date)) / 864e5 : NaN)); }
  return turer.map(t => {
    const a = t.a, v = vaer(t), s = startsted(a);
    return {
      lengde: t.km, hoydemeter: t.hm, fart: a.moving_time ? t.km / a.moving_time * 3600 : NaN, bilder: a.total_photo_count, klokka: t.time, ukedag: (new Date(`${t.dag}T12:00:00Z`).getUTCDay() + 6) % 7, maaned: t.mnd,
      folge: a.athlete_count, pause: forrige.get(t) ?? NaN, rekorder: a.achievement_count ?? NaN, tittellengde: a.tittel?.tegn ?? NaN, emoji: a.tittel ? +a.tittel.emoji : NaN, egentittel: a.tittel ? +a.tittel.egen : NaN,
      terreng: +['GravelRide', 'MountainBikeRide'].includes(a.sport_type), pendling: +!!a.commute, borte: s ? +(avstandKm(hjem, s) > radius) : NaN, regn: v?.nedbor ?? NaN, temperatur: v?.temp ?? NaN, ritt: +(a.workout_type === 11), stopp: a.elapsed_time ? 1 - a.moving_time / a.elapsed_time : NaN,
    };
  });
}
