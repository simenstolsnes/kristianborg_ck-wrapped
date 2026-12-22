import type konfigFil from '../konfig.json';
type Utvid<T> = { [K in keyof T]: T[K] extends null ? string | null : T[K] extends object ? Utvid<T[K]> : T[K] };
export type Konfig = Utvid<typeof konfigFil>;

/** Feltene vi bruker fra Stravas SummaryActivity. */
export interface Aktivitet {
  id: number; name: string; distance: number; moving_time: number; elapsed_time: number;
  total_elevation_gain: number; elev_high?: number; elev_low?: number;
  type: string; sport_type: string; start_date: string; start_date_local: string;
  start_latlng?: number[] | null; map?: { summary_polyline?: string | null } | null;
  trainer?: boolean; commute?: boolean; manual?: boolean; private?: boolean;
  kudos_count: number; comment_count: number; athlete_count: number; total_photo_count: number;
  max_speed: number; average_speed: number;
  average_watts?: number; max_watts?: number; device_watts?: boolean; kilojoules?: number;
}
export interface Kudosgiver { firstname: string; lastname: string }
/** Én fil per medlem: data/raw/strava/<PREFIKS>.json */
export interface RaaMedlem {
  prefiks: string; utoverId: number; hentet: string; aktiviteter: Aktivitet[];
  /** Mangler når kudosgiverne ikke er hentet. Nøkkelen er aktivitets-ID. */
  kudos?: Record<string, Kudosgiver[]>;
  /** Da de eldste kudosgiverne ble hentet. */
  kudosHentet?: string;
}
export interface Medlem { navn: string; med: boolean; folgere?: number | null; kudosnavn?: string[] }
export type Medlemmer = Record<string, Medlem>;

export interface Stasjon { id: string; name?: string; masl?: number; geometry: { coordinates: number[] } }
/** Samme form som Frost: observations/v0.jsonld, feltet «data». */
export interface FrostRad { sourceId: string; referenceTime: string; observations: { elementId: string; value: number | null; qualityCode?: number; timeOffset?: string }[] }

export interface Tur { p: string; navn: string; a: Aktivitet; km: number; hm: number; dag: string; mnd: number; time: number; privat: boolean }

export interface Plassert { plass: number; navn: string; verdi: number; [ekstra: string]: number | string }
export interface Toppliste { rader: Plassert[]; /** Antall som deler siste plass, men ikke fikk plass. */ utelatt: number }

export interface Wrapped {
  meta: { klubb: string; aar: number; syntetisk: boolean; generert: string; fra: string; til: string; medlemmer: number; ryttere: number; navn: string[] };
  sum: { km: number; hoydemeter: number; turer: number; timer: number; kudos: number; jorda: number; everest: number };
  maaneder: number[];
  klokka: { timer: number[]; fra: number; til: number; andel: number };
  lopet: { datoer: string[]; ryttere: { navn: string; plass: number; km: number[] }[] };
  topplister: Record<'lengst' | 'klatring' | 'raskest' | 'toppfart' | 'flestTurer' | 'lengsteTur' | 'snittdistanse' | 'fjellgeit' | 'snittwatt' | 'makswatt' | 'private', Toppliste>;
  klubbfart: number;
  private: { turer: number; andel: number };
  hamburgere: { antall: number; kcal: number; turer: number };
  kudos: {
    perTur: number; klasser: { navn: string; snitt: number; turer: number }[]; korrelasjon: number;
    fikk: Toppliste; perTurListe: Toppliste; ga: Toppliste | null; perFolger: Toppliste | null;
    nett: { navn: string[]; baand: { a: number; b: number; antall: number }[] } | null;
    bilde: { med: number; uten: number; turerMed: number; turerUten: number } | null;
    kommentar: { med: number; uten: number } | null;
    quiz: number[];
  };
  fellestur: { dato: string; km: number; hoydemeter: number; deltakere: string[] } | null;
  vaer: Vaerresultat | null;
  /** Antall turer per kartrute. Aldri hele ruter, navn, datoer eller koordinater. */
  varmekart: {
    turer: number;
    /** Turer utenfor områdene: [kolonne, rad, turer] i ruter på en halv grad. */
    europa: number[][];
    /** celler er par av avstand til forrige rute og antall turer. */
    omraader: { id: string; turer: number; ryttere: number; maks: number; utsnitt: number[]; celler: number[] }[];
  } | null;
}
export interface Fasthet { navn: string; indeks: number; drittSyklet: number; drittDager: number; fintSyklet: number; fintDager: number; dagerUte: number }
export interface Vaerresultat {
  sted: string;
  /** Hva som regnes som drittværsdag og finværsdag. */
  grenser: Konfig['vaer']['dag'];
  klubb: { regn: number; tort: number; prosentFaerre: number; regndager: number; torreDager: number } | null;
  allvaer: Fasthet[]; finvaer: Fasthet[];
  kuriosa: { kaldest: Kuriosum; vaatest: Kuriosum; vindigst: Kuriosum } | null;
}
export interface Kuriosum { navn: string[]; verdi: number; dato: string }
