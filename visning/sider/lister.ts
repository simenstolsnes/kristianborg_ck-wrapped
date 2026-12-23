import { F, dato, esc, liste, nf, rytter, serie, stor, traakk, MND, type Side } from '../ramme.ts';

const grad = (v: number) => -120 + v / 100 * 240;
const paaSkive = (v: number, r: number) => { const a = grad(v) * Math.PI / 180; return [200 + r * Math.sin(a), 200 - r * Math.cos(a)]; };

/** Høyden på hver bane i løpet. Alle skal få plass på 642 piksler. */
const bane = (n: number) => Math.min(107, Math.floor(642 / n));
/** Så mange vises samtidig i løpet, og så lenge varer det i sekunder. */
const PLASSER = 10, LOPSTID = 19;

/** Medalje med bånd for plass 1 til 3. Delt plass gir samme medalje. */
const METALL = [['#E8B93C', '#9A6B08'], ['#D5DEDC', '#6F8380'], ['#D08A55', F.s]];
const medalje = (plass: number) => { const [lys, mork] = METALL[Math.min(plass, 3) - 1]; return `<svg class="medalje" role="img" aria-label="${plass}. plass" viewBox="0 0 64 88"><path d="M8 0h20l12 36H24ZM56 0H36L24 36h16Z" fill="${F.p}"/><path d="M8 0h8l12 36h-4ZM56 0h-8L36 36h4Z" fill="${F.mel}"/><circle cx="32" cy="57" r="29" fill="${lys}" stroke="${mork}" stroke-width="4"/><text x="32" y="71" text-anchor="middle" font-family="Barlow Condensed" font-weight="800" font-size="40" fill="${F.natt}">${plass}</text></svg>`; };

export const lister: Side[] = [{
  id: 'startnumre', tema: 'gronn',
  html: ({ d }) => {
    const t = d.topplister, priser = ([['Flest turer', 'turer', t.flestTurer, 0], ['Lengste tur', 'kilometer på én tur', t.lengsteTur, 1], ['Langt hver gang', 'kilometer i snitt per tur', t.snittdistanse, 1], ['Fjellgeita', 'høydemeter per kilometer', t.fjellgeit, 1]] as const);
    return `<style>#nummer{display:grid;grid-template-columns:repeat(4,1fr);gap:28px;height:570px;margin-top:26px;perspective:1800px}#nummer .kort{position:relative;transform-style:preserve-3d;transition:transform .8s cubic-bezier(.3,.9,.3,1.2)}.straks #nummer .kort{transition:none}#nummer .snudd{transform:rotateY(180deg)}
      #nummer .kort>div{position:absolute;inset:0;backface-visibility:hidden;border-radius:16px;display:flex;flex-direction:column;padding:74px 24px 26px;color:var(--natt);background:radial-gradient(circle at 34px 34px,var(--s) 10px,transparent 11px),radial-gradient(circle at calc(100% - 34px) 34px,var(--s) 10px,transparent 11px),#fff}
      #nummer .kort>.bak{transform:rotateY(180deg);background:var(--natt);color:#fff;padding:28px 24px}#nummer h3{font-size:52px}#nummer .bak h3{font-size:42px;margin-bottom:14px}
      #nummer li{border-top:3px solid #ffffff3d;padding:11px 0;display:grid;grid-template-columns:64px 1fr;column-gap:18px;align-items:center;font:800 38px/1 "Barlow Condensed",sans-serif}#nummer li .n{height:76px;display:flex;align-items:center}#nummer li b{grid-column:2;font-size:50px;color:var(--mel)}#nummer li:nth-child(1) b{color:#fff}#nummer .medalje{width:64px;grid-row:1/3}</style>
      <h2 class="inn">Fire priser. Hvem eier tallet?</h2><div id="nummer" class="inn" style="--d:1">${priser.map(([navn, enhet, l, des], i) => `<div class="kort" data-klikk="${i + 1}" style="cursor:pointer"><div style="align-items:center;text-align:center;justify-content:center;gap:20px"><b class="stor tilpass" style="font-size:190px;color:var(--p);width:100%">${l.rader.length ? nf(l.rader[0].verdi, des) : '–'}</b><p class="liten" style="font-weight:600;height:74px">${enhet}</p><h3>${navn}</h3></div><div class="bak"><h3>${navn}</h3><ol>${l.rader.map(r => `<li>${medalje(r.plass)}<span class="n"><span class="tilpass" style="max-height:76px;overflow:hidden">${esc(r.navn)}</span></span><b>${nf(r.verdi, des)}</b></li>`).join('')}</ol></div></div>`).join('')}</div><p class="abs inn" style="--d:2;left:80px;bottom:34px;font-size:26px">Alle underlag, også private turer. Uten pendling.</p>`;
  },
  start(c) { c.qa('.kort').forEach((k, i) => c.steg(i + 1, straks => { k.classList.add('snudd'); if (!straks) k.querySelectorAll('.medalje').forEach((m, n, l) => c.anim(m, { transform: 'translateY(-60px)', opacity: 0 }, 500, 450 + (l.length - 1 - n) * 220)); })); },
}, {
  id: 'raskest', tema: 'natt', kanVises: d => d.topplister.raskest.rader.length > 0,
  html: ({ d }) => {
    return `<svg class="abs" style="left:70px;top:205px;width:620px" viewBox="0 0 400 400"><circle cx="200" cy="200" r="196" fill="${F.p}"/><circle cx="200" cy="200" r="180" fill="#fff"/>${serie(51, i => { const v = i * 2; return `<path d="M${paaSkive(v, 172)} ${paaSkive(v, v % 10 ? 162 : 150)}" stroke="${F.natt}" stroke-width="${v % 10 ? 1.5 : 4}"/>${v % 20 ? '' : `<text class="bc" x="${paaSkive(v, 126)[0]}" y="${paaSkive(v, 126)[1] + 9}" text-anchor="middle" fill="${F.natt}" font-size="28">${v}</text>`}`; }).join('')}<path d="M${paaSkive(d.klubbfart, 178)} ${paaSkive(d.klubbfart, 146)}" stroke="${F.p}" stroke-width="7"/>
      <g id="nal" style="transform-origin:200px 200px;transform:rotate(${grad(d.klubbfart)}deg)"><path d="M193 220 198 58h4L207 220Z" fill="${F.s}"/></g><circle cx="200" cy="200" r="15" fill="${F.natt}"/><text id="fart" class="bc" x="200" y="290" text-anchor="middle" fill="${F.natt}" font-size="58">${nf(d.klubbfart, 1)}</text><text id="hva" x="200" y="318" text-anchor="middle" fill="${F.natt}" font-size="18" font-weight="600">km/t, hele klubben</text></svg>
      <h2 class="inn">Hvem holder høyest snittfart?</h2><div class="abs" style="left:770px;right:80px;top:215px">${liste(d.topplister.raskest, v => `${nf(v, 1)} <small>km/t</small>`, { steg: 1, klasse: 'vinner' })}</div>
      <p class="abs liten inn" style="--d:6;left:770px;bottom:40px;font-size:26px;font-weight:400">Samlet snittfart på turer over 30 km. Uten terreng.</p>`;
  },
  start(c) {
    const nal = c.q('#nal'), fart = c.q('#fart'), hva = c.q('#hva'); let na = c.d.klubbfart;
    const til = (v: number, tekst: string) => (straks: boolean) => {
      nal.style.transform = `rotate(${grad(v)}deg)`; hva.textContent = tekst; fart.textContent = nf(v, 1);
      if (!straks) { c.anim(nal, { transform: `rotate(${grad(na)}deg)` }, 1900, 0, 'cubic-bezier(.3,1.3,.4,1)'); c.tell(fart, v, { d: 1, fra: na, tid: 1200 }); }
      na = v;
    };
    c.anim(nal, { transform: 'rotate(-120deg)' }, 1800, 0, 'cubic-bezier(.3,1.3,.4,1)');
    c.steg(1, til(c.d.topplister.raskest.rader[0].verdi, 'km/t'));
  },
}, {
  id: 'toppfart', tema: 'gronn', kanVises: d => d.topplister.toppfart.rader.length > 0,
  html: ({ d }) => `<svg class="fyll" viewBox="0 0 1600 900"><path d="M372 500H388V720H372Z" fill="${F.mel}"/><path d="M0 640 1600 920H0Z" fill="${F.natt}"/><g transform="translate(0 640) rotate(9.93)"><g id="fartsstreker" stroke="${F.mel}" stroke-width="6" stroke-linecap="round">${serie(3, i => `<path d="M${880 + i * 45} ${-140 + i * 48}h130"/>`).join('')}</g><g id="utfor"><g transform="translate(1080 -185) scale(1.35)">${rytter('#fff', F.mel, F.mint)}</g></g></g></svg>
    <h2 class="inn">Hvem hadde høyest toppfart?</h2>
    <div class="abs inn" style="left:80px;top:215px;width:600px;height:300px;background:var(--natt);border:10px solid #fff;border-radius:26px;display:flex;flex-direction:column;align-items:center;justify-content:center"><div class="stor" id="skilt" style="font-size:180px">?</div><p class="under" style="font-size:36px;margin-top:22px">km/t</p></div>
    <div class="abs" style="left:770px;right:80px;top:215px">${liste(d.topplister.toppfart, v => `${nf(v, 1)} <small>km/t</small>`, { steg: 1, klasse: 'vinner' })}</div>
    <p class="kred">Høyeste fart på én tur. Åpenbare GPS-feil er tatt bort.</p>`,
  start(c) {
    const g = c.q('#utfor'), s = c.q('#fartsstreker'), skilt = c.q('#skilt'), v = c.d.topplister.toppfart.rader[0].verdi;
    traakk(g, 0); c.anim(g, { transform: 'translateX(-1500px)' }, 1300, 0, 'cubic-bezier(.1,.7,.3,1)');
    c.loop(t => { traakk(g, 0, t * 9); s.setAttribute('transform', `translate(${-(t * 500 % 160)})`); }); // Triller utfor uten å tråkke.
    c.steg(1, straks => { skilt.textContent = nf(v, 1); if (!straks) c.tell(skilt, v, { d: 1, tid: 1600 }); });
  },
}, {
  id: 'watt', tema: 'hvit', kanVises: d => d.topplister.snittwatt.rader.length > 1,
  html: ({ d }) => {
    const l = d.topplister.snittwatt.rader, maks = l[0].verdi, B = 1440 / l.length, rekke = [3, 1, 0, 2, 4].filter(i => i < l.length);
    return `<h2 class="inn">Hvem har høyest snittwatt?</h2><div style="display:grid;grid-template-columns:repeat(${l.length},1fr);gap:26px;margin-top:22px">${rekke.map(i => {
      const r = l[i], n = Math.round(r.verdi / maks * 20), en = r.plass === 1, s = en ? 'data-steg="1"' : '';
      return `<div class="sayle" data-en="${en ? 1 : ''}"><svg viewBox="0 0 ${B - 26} 420" style="width:100%">${serie(20, k => `<rect class="${k < n ? 'pa' : ''}" x="0" y="${400 - k * 20}" width="${B - 26}" height="14" rx="4" fill="${k < n && !en ? F.p : '#e3efec'}"/>`).join('')}${en ? `<path id="lyn" d="M${B / 2 - 6} 90l-46 84h34l-14 66 58-94h-36l22-56z" fill="${F.p}" opacity=".35"/>` : ''}</svg>
        <div ${s} style="text-align:center;margin-top:14px"><div class="stor" style="font-size:${en ? 88 : 66}px">${nf(r.verdi)} <span style="font-size:.5em">W</span></div><h3 class="tilpass" style="font-size:38px;height:80px;margin-top:8px">${r.plass}. ${esc(r.navn)}</h3></div></div>`;
    }).join('')}</div>
      <p class="kred">Snittwatt på turer med wattmåler, minst ti turer.</p>`;
  },
  start(c) {
    c.qa('.sayle').forEach((s, i) => { if (!s.dataset.en) s.querySelectorAll('.pa').forEach((e, k) => c.anim(e, { fill: '#e3efec' }, 200, 100 + i * 120 + k * 60)); });
    c.steg(1, straks => c.qa('[data-en="1"]').forEach(s => { s.querySelector('#lyn')?.remove(); s.querySelectorAll('.pa').forEach((e, k, l) => { e.setAttribute('fill', k === l.length - 1 ? F.s : F.p); if (!straks) c.anim(e, { fill: '#e3efec' }, 200, k * 75); }); }));
  },
}, {
  id: 'makswatt', tema: 'dyp', kanVises: d => d.topplister.makswatt.rader.length > 0,
  html: ({ d }) => {
    const n = Math.min(40, Math.round(d.topplister.makswatt.rader[0].verdi / 50));
    return `<h2 class="inn">Hvem har høyest makswatt?</h2><svg class="abs inn" style="--d:1;left:80px;top:225px;width:620px" viewBox="0 0 620 580">${serie(40, i => `<g transform="translate(${i % 8 * 78 + 8} ${Math.floor(i / 8) * 116})"><path class="paere" d="M20 68C20 54 4 48 4 28a26 26 0 0 1 52 0C56 48 40 54 40 68Z" fill="${F.p}"/><path d="M21 76h18M24 85h12" stroke="${F.mel}" stroke-width="5" stroke-linecap="round"/></g>`).join('')}</svg>
      <div class="abs" style="left:770px;right:80px;top:215px">${liste(d.topplister.makswatt, v => `${nf(v)} <small>watt</small>`, { steg: 1, klasse: 'vinner' })}</div>
      <p class="abs under" data-steg="1" style="left:770px;right:80px;top:680px;font-size:36px">Nok til rundt ${n} lyspærer på 50 watt, et lite øyeblikk.</p>
      <p class="kred">Høyeste effekt på én tur, bare målt med wattmåler og uten åpenbare feilmålinger.</p>`;
  },
  start(c) {
    const n = Math.min(40, Math.round(c.d.topplister.makswatt.rader[0].verdi / 50));
    c.steg(1, straks => c.qa('.paere').slice(0, n).forEach((e, i) => { e.setAttribute('fill', '#fff'); if (!straks) c.anim(e, { fill: F.p }, 200, i * 50); }));
  },
}, {
  id: 'klatring', tema: 'mint',
  html: ({ d }) => {
    const l = d.topplister.klatring.rader, X = [800, 490, 1110, 180, 1420];
    return `<svg class="fyll" viewBox="0 0 1600 900">${[3, 4, 1, 2, 0].filter(k => k < l.length).map(k => {
      const x = X[k], y = 742 - l[k].verdi / l[0].verdi * 385, h = 742 - y, w = .46 * h + 40, en = l[k].plass === 1;
      return `<g class="fjell"><path d="M${x - w} 752 ${x} ${y} ${x + w} 752Z" fill="${en ? F.p : F.gra}"/><path d="M${x} ${y} ${x + w} 752H${x + w * .25}L${x + w * .12} ${y + h * .5}Z" fill="${en ? F.dyp : '#37847c'}"/><path d="M${x} ${y} ${x - w * .2} ${y + h * .2} ${x - w * .07} ${y + h * .17} ${x + w * .03} ${y + h * .23} ${x + w * .2} ${y + h * .2}Z" fill="#fff"/>${en ? `<g class="flagg" data-steg="1"><path d="M${x} ${y + 4}V${y - 74}" stroke="${F.natt}" stroke-width="6"/><path d="M${x + 3} ${y - 74}l62 20-62 20z" fill="${F.s}"/><text class="bc" x="${x}" y="${y - 90}" font-size="88" text-anchor="middle" fill="${F.natt}">${nf(l[k].verdi)}</text></g>` : `<text class="bc" x="${x}" y="${y - 22}" font-size="56" text-anchor="middle" fill="${F.natt}">${nf(l[k].verdi)}</text>`}</g>`;
    }).join('')}<path d="M0 746H1600V900H0Z" fill="${F.natt}"/></svg><h2 class="inn">Hvem klatret mest?</h2>
      ${l.map((r, k) => `<h3 class="abs tilpass" ${r.plass === 1 ? 'data-steg="1"' : ''} style="left:${X[k] - 145}px;width:290px;top:760px;height:124px;padding-top:10px;text-align:center;color:#fff;font-size:${r.plass === 1 ? 54 : 42}px">${r.plass}. ${esc(r.navn)}</h3>`).join('')}<p class="abs liten" style="right:80px;top:110px;font-weight:600">Høydemeter i år</p>`;
  },
  start(c) { c.qa('.fjell').forEach((f, i) => c.anim(f, { transform: 'translateY(560px)' }, 900, 50 + i * 200)); },
}, {
  id: 'private', tema: 'natt', kanVises: d => d.topplister.private.rader.length > 0,
  html: ({ d }) => `<style>#ark{left:640px;top:120px;width:880px;height:690px;background:#fff;color:var(--natt);padding:44px 56px;transform:rotate(1.2deg)}#ark li{display:grid;grid-template-columns:50px 1fr 90px 250px;column-gap:8px;align-items:center;height:98px;border-top:3px solid #03211f33;font:800 50px/1 "Barlow Condensed",sans-serif;position:relative}#ark .n{height:84px;display:flex;align-items:center;font-size:42px}#ark li small{font:500 28px/1.1 Barlow,sans-serif}
      #ark .sladd{position:absolute;left:44px;right:-10px;top:3px;bottom:1px;background:var(--natt);transform-origin:100% 50%;transition:transform .7s cubic-bezier(.6,0,.2,1)}.straks #ark .sladd{transition:none}#ark .vekk .sladd{transform:scaleX(0)}</style>
      <h2 class="inn" style="width:520px">Hvem trener i skjul?</h2><div class="stor inn" id="antall" style="--d:1;font-size:230px;margin-top:56px">${nf(d.private.turer)}</div><p class="under inn" style="--d:2;width:500px">turer var bare synlige for den som syklet dem. Det er ${d.private.andel} % av alle turene.</p>
      <div id="ark" class="abs"><h3 style="font-size:58px;margin-bottom:22px">Flest private turer</h3><ol>${d.topplister.private.rader.map(r => `<li data-plass="${r.plass}"><span style="opacity:.6">${r.plass}</span><span class="n"><span class="tilpass" style="max-height:70px">${esc(r.navn)}</span></span><span>${nf(r.verdi)}</span><small>${nf(Number(r.andel))} % av egne turer</small><span class="sladd"></span></li>`).join('')}</ol></div>`,
  start(c) {
    c.tell(c.q('#antall'), c.d.private.turer); c.anim(c.q('#ark'), { transform: 'translateY(900px) rotate(14deg)' }, 900, 50);
    const l = c.qa('#ark li'), bak = l.filter(x => x.dataset.plass !== '1'), vis = (r: HTMLElement[]) => (straks: boolean) => [...r].reverse().forEach((x, i) => { (x.querySelector('.sladd') as HTMLElement).style.transitionDelay = straks ? '0s' : `${i * .35}s`; x.classList.add('vekk'); });
    if (bak.length) c.steg(1, vis(bak)); c.steg(bak.length ? 2 : 1, vis(l.filter(x => x.dataset.plass === '1')));
  },
}, {
  id: 'lengst', tema: 'mint',
  html: ({ d }) => `<style>#lop{left:80px;right:80px;top:212px;height:640px}.bane{position:absolute;left:0;right:0;height:calc(var(--bane) - 1px);border-bottom:4px solid var(--natt)}.bane .n{position:absolute;left:0;bottom:4px;width:330px;height:calc(var(--bane) - 10px);display:flex;align-items:flex-end;font:800 calc(18px + var(--bane)*.225)/1 "Barlow Condensed",sans-serif}.bane .n span{max-height:calc(var(--bane) - 10px);width:100%}.bane i{position:absolute;left:340px;bottom:0;height:calc(var(--bane)*.13);background:var(--p)}.bane svg{position:absolute;bottom:-1px;width:calc(var(--bane)*1.215);height:calc(var(--bane)*.916)}.bane b{position:absolute;bottom:calc(var(--bane)*.13);font:800 calc(var(--bane)*.56)/1 "Barlow Condensed",sans-serif;white-space:nowrap}.bane.en i{background:var(--s)}.bane.en b{font-size:calc(var(--bane)*.75)}</style>
      <h2 class="inn">Hvem syklet lengst utendørs?</h2><div class="abs stor" id="mnd" style="right:80px;top:96px;font-size:70px;color:var(--p)"></div><div id="lop" class="abs" style="--bane:${bane(Math.min(PLASSER, d.lopet.ryttere.length))}px">${d.lopet.ryttere.map(r => `<div class="bane"><div class="n"><span class="tilpass">${esc(r.navn)}</span></div><i></i><svg viewBox="0 0 185 140">${rytter(F.p)}</svg><b></b></div>`).join('')}</div>`,
  start(c) {
    const { ryttere: R, datoer } = c.d.lopet, baner = c.qa('.bane'), mnd = c.q('#mnd'), siste = datoer.length - 1, maks = R[0].km[siste];
    const B = bane(Math.min(PLASSER, R.length)), y = R.map((_, i) => i * B);
    const tegn = (u: number, myk: number) => {
      const a = Math.floor(u), f = u - a, km = R.map(r => r.km[a] + (r.km[Math.min(a + 1, siste)] - r.km[a]) * f), rekke = R.map((_, i) => i).sort((i, j) => km[j] - km[i] || i - j);
      rekke.forEach((i, plass) => {
        // De ti beste akkurat nå vises. Resten venter rett under den nederste banen, og tones inn når de rykker opp.
        const maal = Math.min(plass, PLASSER) * B; y[i] += (maal - y[i]) * myk; if (Math.abs(maal - y[i]) < .3) y[i] = maal;
        const b = baner[i], w = km[i] / maks * 700, synlig = km[i] > 0 ? Math.min(1, Math.max(0, PLASSER - y[i] / B)) : 0;
        b.style.display = synlig ? '' : 'none'; if (!synlig) return;
        b.style.opacity = `${synlig}`; b.style.transform = `translateY(${y[i]}px)`;
        (b.querySelector('i') as HTMLElement).style.width = `${w + 40}px`; b.querySelector('svg')!.style.left = `${330 + w}px`;
        const t = b.querySelector('b')!; t.style.left = `${342 + B * 1.215 + w}px`; t.textContent = `${nf(km[i])} km`;
        traakk(b.querySelector('svg')!, km[i] / maks * 70 + i);
      });
      mnd.textContent = u >= siste ? dato(datoer[siste]) : stor(MND[+datoer[Math.round(u)].slice(5, 7) - 1]);
    };
    let ferdig = false;
    const slutt = () => { ferdig = true; tegn(siste, 1); R.forEach((r, i) => { baner[i].classList.toggle('en', r.plass === 1); if (baner[i].style.display === 'none') baner[i].remove(); }); };
    c.steg(0, slutt); // Kommer man bakover til siden, står resultatet klart.
    if (c.rolig) return slutt();
    tegn(0, 1);
    c.loop(t => { if (ferdig) return; const k = Math.min(1, Math.max(0, t - .4) / LOPSTID); if (t > LOPSTID + 1.2) slutt(); else tegn(siste * k, .14); });
  },
}];
