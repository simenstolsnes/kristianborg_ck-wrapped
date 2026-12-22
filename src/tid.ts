const osloFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Oslo', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit',
});
/** UTC-millisekunder → norsk dato og time, med riktig sommertid. */
export function oslo(ms: number): { dag: string; time: number } {
  const d = Object.fromEntries(osloFormat.formatToParts(ms).map(x => [x.type, x.value]));
  return { dag: `${d.year}-${d.month}-${d.day}`, time: Number(d.hour) };
}
/** Norsk dato og time → UTC-millisekunder. */
export function osloTilUtc(dag: string, time: number): number {
  const naiv = Date.parse(`${dag}T00:00:00Z`) + time * TIME;
  for (const f of [1, 2]) {
    const kandidat = naiv - f * TIME, o = oslo(kandidat);
    if (o.dag === dag && o.time === time) return kandidat;
  }
  return naiv - TIME;
}
export const TIME = 3_600_000;
export const DOGN = 24 * TIME;
export function dagerMellom(fra: string, til: string): string[] {
  const ut: string[] = [];
  for (let t = Date.parse(fra); t <= Date.parse(til); t += DOGN) ut.push(new Date(t).toISOString().slice(0, 10));
  return ut;
}
export function avstandKm(a: number[], b: number[]): number {
  const r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLng = (b[1] - a[1]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
