import jord from './jord.json';
import { F } from './ramme.ts';

type V = [number, number, number];
const RAD = Math.PI / 180, MIDT = [1210, 566], R = 306;
const punkt = (lon: number, lat: number): V => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)];
const prikk = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const LAND = (jord as number[][]).map(r => { const u: V[] = []; for (let i = 0; i < r.length; i += 2) u.push(punkt(r[i], r[i + 1])); return u; });
// Ruten er en storsirkel som starter østover fra Bergen: opp og fram ved start, og til høyre for rytteren, altså mot oss.
const LON = 5.32, LAT = 60.39, OPP = punkt(LON, LAT), FRAM: V = [-Math.sin(LON * RAD), Math.cos(LON * RAD), 0];
const HOYRE: V = [FRAM[1] * OPP[2] - FRAM[2] * OPP[1], FRAM[2] * OPP[0] - FRAM[0] * OPP[2], FRAM[0] * OPP[1] - FRAM[1] * OPP[0]];

/** Tegner kloden når rytteren har syklet «naa» runder. Gir punktet på skjermen der hjulene står. */
export function klode(g: CanvasRenderingContext2D, naa: number): [number, number] {
  const helling = 21 * RAD, ch = Math.cos(helling), sh = Math.sin(helling);
  const v = naa * 2 * Math.PI, cv = Math.cos(v), sv = Math.sin(v);
  const fram: V = [0, 1, 2].map(i => cv * FRAM[i] - sv * OPP[i]) as V, opp: V = [0, 1, 2].map(i => cv * OPP[i] + sv * FRAM[i]) as V;
  const skjerm = (f: number, o: number, h: number): V => [MIDT[0] + R * f, MIDT[1] - R * (o * ch - h * sh), o * sh + h * ch];
  /** Punktet på ruten etter s runder. */
  const rute = (s: number): V => { const a = (s - naa) * 2 * Math.PI; return skjerm(Math.sin(a), Math.cos(a), 0); };

  g.fillStyle = F.p; g.beginPath(); g.arc(MIDT[0], MIDT[1], R, 0, 7); g.fill();
  g.fillStyle = F.mel; g.beginPath();
  for (const r of LAND) {
    const p = r.map(q => skjerm(prikk(q, fram), prikk(q, opp), prikk(q, HOYRE))); if (p.every(q => q[2] < 0)) continue;
    p.forEach(([x, y, z], i) => { // Det som ligger bak kloden, skyves ut til kanten.
      if (z < 0) { const dx = x - MIDT[0], dy = y - MIDT[1], l = R / (Math.hypot(dx, dy) || 1); x = MIDT[0] + dx * l; y = MIDT[1] + dy * l; }
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    }); g.closePath();
  }
  g.fill('evenodd');
  // Alle rundene følger samme linje: de som er ferdige er dempet, og den vi er på er hvit. Kanten i havfarge skiller linjen fra land.
  g.save(); g.beginPath(); g.arc(MIDT[0], MIDT[1], R, 0, 7); g.clip(); g.lineCap = g.lineJoin = 'round';
  const bakhjul = naa - .04, runde = Math.max(0, Math.floor(bakhjul)), igjen = runde ? Math.max(0, 1 - (bakhjul - runde) / .15) : 0;
  const strek = (fra: number, til: number, farge: string, b: number) => {
    if (til <= fra) return;
    g.strokeStyle = farge; g.lineWidth = b; g.beginPath(); let inne = false; const n = Math.max(2, Math.ceil((til - fra) * 240));
    for (let i = 0; i <= n; i++) { const [x, y, z] = rute(fra + (til - fra) * i / n); if (z < 0) { inne = false; continue; } if (inne) g.lineTo(x, y); else g.moveTo(x, y); inne = true; } g.stroke();
  };
  const start = Math.max(0, bakhjul - 1); strek(runde ? naa - 1 : 0, runde ? naa : bakhjul, F.p, 18);
  if (runde) { strek(naa - 1, naa, F.gra, 7); g.globalAlpha = igjen; if (igjen) strek(naa - 1, runde, '#fff', 7); g.globalAlpha = 1; } // Forrige runde toner ut.
  strek(Math.max(runde, start), bakhjul, '#fff', 7); g.restore();
  const [x, y, z] = rute(0); if (z > 0) { g.fillStyle = F.s; g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.arc(x, y, 11, 0, 7); g.fill(); g.stroke(); }
  const [hx, hy] = rute(naa); return [hx, hy];
}
