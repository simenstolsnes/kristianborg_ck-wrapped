/** Rutenettet heatmapet telles i. Brukes både når tallene regnes ut og når de tegnes. */
export interface Omraade { id: string; navn: string; lat: number; lon: number; km: number; steder: [string, number, number][]; boks: number[]; land: number[][] }
export const KOL = 1200, RAD = 675, EUROPARUTE = .5;
/** Så mye kan utsnittet utvides fra minste bredde. */
export const MAKSUTSNITT = 2.2;
/** Mercator, i radianer. */
export const X = (lon: number) => lon * Math.PI / 180, Y = (lat: number) => -Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360));
/** Bredden på området i kartets enhet. */
export const bredde = (o: Pick<Omraade, 'lat' | 'km'>) => X(o.km / 111.32 / Math.cos(o.lat * Math.PI / 180));
/** Rutenettet er en fjerdedel bredere enn utsnittet, så kanten ikke synes under zoomen. */
export const nett = (o: Omraade) => { const b = bredde(o) * 1.25, rute = b / KOL; return { x: X(o.lon) - b / 2, y: Y(o.lat) - rute * RAD / 2, rute }; };
/** Utsnittet lagres som km øst og nord for midten av området, og bredde i km. */
export const flytt = (o: Omraade, [ost, nord, km]: number[]): Omraade => ({ ...o, lat: o.lat + nord / 110.9, lon: o.lon + ost / 111.32 / Math.cos(o.lat * Math.PI / 180), km });
