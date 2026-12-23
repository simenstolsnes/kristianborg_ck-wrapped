# Kristianborg Wrapped

Årsoppsummering for Kristianborg sykkelklubb. Alt kjører lokalt, og selve visningen trenger ikke internett.

**Status:** Henting fra Strava og Frost, beregning, kontrollrapport og visning er ferdige.

## Kom i gang

Du trenger Node 22.18 eller nyere, og Microsoft Edge for skjermbildene.

```powershell
npm install
```

## Prøv med oppdiktede data

```powershell
node klubb.ts syntetisk
```

```powershell
node klubb.ts beregn --syntetisk
```

```powershell
node klubb.ts vis --syntetisk
```

Åpne adressen som skrives ut. Uten `--syntetisk` brukes de ekte dataene i `data/`.

## Bruk ekte data

Legg `<FORSTAVELSE>_CLIENT_ID`, `_CLIENT_SECRET` og `_REFRESH_TOKEN` i `.env` for hvert medlem. Bruk samme forstavelse i `medlemmer.json`. Skriptene leser `.env`, men endrer den aldri.

1. Test nøklene:

```powershell
node klubb.ts sjekk
```

2. La dem som mangler tilgang, logge inn selv. Strava-appen må ha `localhost` som «Authorization Callback Domain». Bruk et privat nettleservindu.

```powershell
node klubb.ts godkjenn --medlem SIMEN
```

3. Hent ett medlem og kontroller tallene før du henter resten:

```powershell
node klubb.ts hent --medlem SIMEN
```

```powershell
node klubb.ts hent
```

4. Hent været. Legg `FROST_ID` i `.env` først. Klient-ID er gratis på frost.met.no.

```powershell
node klubb.ts vaer
```

5. Regn ut og vis:

```powershell
node klubb.ts beregn
```

```powershell
node klubb.ts vis
```

`hent` fortsetter der den slapp hvis du stopper den. Kudosgivere krever ett kall per tur og kan ta tid. Bruk `--uten-kudos` for å hoppe over dem, og `--paa-nytt` for å hente ferske aktiviteter.

`vaer` sender bare stasjons-ID-er og hele kvartaler til Frost, aldri steder eller tidspunkter for turer. Kjør den på nytt hvis du henter flere medlemmer.

**Tidligere år** (`utvikling`, `endring` og `trening`): `node klubb.ts historikk` henter de tre foregående årene med samme regler for hva som teller. For kilometer lagres bare summen per dag. Alle årene regnes fram til samme dato, ellers ville et uferdig år sett dårligere ut. Tallene gjelder dagens medlemmer, også fra før de ble med i klubben. `trening` sammenligner timer med all trening i år og i fjor, fordelt på idrett. Der lagres bare tid per idrett og dag. `endring` rangerer kilometer per person mot i fjor, største nedgang først. Sidene vises ikke hvis noen mangler. Kjør `beregn` etterpå.

**Sa Calobra** (`formtopp` og `sacalobra`): `node klubb.ts sacalobra` henter alle forsøkene på segmentet, og beste watt i 5, 10, 20 og 30 minutter fra årets turer med wattmåler, ute og inne. Kjør `hent` først. Bare de som har kjørt segmentet er med. Wattstrømmene lagres ikke.
- Formen (eFTP) er det høyeste av 77,5 % av beste 5 min, 91 % av 10 min, 95 % av 20 min og 99 % av 30 min.
- Hver rytter kalibreres mot sitt siste forsøk med målt watt fra i år eller i fjor. Mangler det, brukes formen rundt forsøket (`kalibreringDager` før og etter). Så regnes tiden opp høydeprofilen med årets beste eFTP. Kom årets beste watt på selve forsøket, brukes den ekte tiden.
- `medvind` er antatt medvind i m/s for forsøk det året. Den brukes bare i kalibreringen.
- «Ca.» står ved dem uten målt forsøk, og ved dem der 20 og 30 minutter ligger mer enn `maksSprik` under toppen.
- Typisk bom er målt ved å skjule dagen for årets forsøk og anslå tiden fra resten av året. Kontrollrapporten viser grunnlaget for hver rytter.

Innstillingene ligger under `sacalobra` i `konfig.json`. Kjør `beregn` etterpå.

**Heatmapet** (`varmekart`) bygger på rutelinjene fra Strava. De ligger bare i `data/raw/`. `wrapped.json` får antall turer per kartrute, aldri hele ruter, navn eller startsteder. Reglene står i `konfig.json`:

- `skjulMeter`: minst så mye skjules rundt start og slutt på hver tur. Midten av det skjulte området er flyttet tilfeldig, så den ikke peker på hjemmet.
- `minRyttere`: en vei vises bare hvis minst så mange har syklet der. Står på 1, så alles soloturer er med. Sett den til 2 for å skjule veier bare én har syklet. Naboruter teller med, fordi linjene fra Strava er forenklet.
- `minTurer`, `maksOmraader` og `faste`: hvilke områder som får eget kart. De faste går foran de andre.
- Private turer er aldri med, og rutelinjene deres lagres ikke.

Utsnittet utvides automatisk til det dekker nesten alle veiene som vises, opptil 2,2 ganger minste bredde. Områdene er definert i `kart/lag-kart.py`. Kjør `python kart/lag-kart.py` hvis du endrer dem (krever cartopy og geopandas). Kystlinjene er fra Natural Earth. Samme skript lager `visning/jord.json` til jordkloden på side 2.

**Makswatt:** En måling tas ut når den er mer enn 1,35 ganger (`watt.maksSprang`) medianen av rytterens fem neste, eller over `watt.maksWatt`. Turen teller ellers som vanlig, og kontrollrapporten viser hva som er tatt ut.

**Kudosanalysen** (`kudosplott`, `kudosmodell` og `kudosfunn`) trener en liten maskinlæringsmodell lokalt når du kjører `beregn`. Den består av 220 små beslutningstrær som retter opp hverandres feil.

- Hver tur sammenlignes med rytterens egne turer, så antall følgere ikke avgjør.
- Treffsikkerheten måles på turer modellen ikke har sett. Er den for lav (`minTreff`), vises ikke sidene.
- Hvor mye hver faktor trekker opp eller ned, er regnet ut med Shapley-verdier.
- En overraskelse vises bare hvis den går samme vei i minst 90 % av omkampene (`minStabil`), der modellen trenes på nytt med tilfeldig trukne ryttere, og utgjør minst 10 % (`minEffekt`).
- Turnavnet lagres aldri. `hent` lagrer bare lengden, om det har emoji, og om det ser ut til å være skrevet selv.
- `wrapped.json` får bare prikker uten navn og dato. Private turer og turer uten kudos er ikke med. De siste er trolig skjult fra feeden.

`data/kontrollrapport.md` viser tallene bak hver side, hva som er fjernet, hvor mange turer som fikk værdata, og avstanden til stasjonene. Den advarer hvis været er ukjent for mer enn 20 % av turene.

**Sju dager:** Strava tillater ikke lengre lagring. `beregn` stopper hvis dataene er eldre. Slett gamle data med `node klubb.ts rydd`, eller alt med `node klubb.ts rydd --alt`.

**Hente på egen maskin:** Et medlem kan ha bare sine egne nøkler i `.env` og kjøre `hent --medlem X` uten `medlemmer.json`. Filen `data/raw/strava/X.json` legges så i `data/raw/` hos den som lager presentasjonen. Den inneholder startsteder, så del den privat.

## Styring

| Tast | Hva skjer |
| --- | --- |
| Høyre pil, Page Down, mellomrom eller museklikk | Vis neste svar, og gå videre når alt er vist |
| Klikk på et kort | Snu det kortet |
| Pil ned | Hopp til neste side uten å vise svarene |
| Venstre pil, Page Up | Forrige side, med alle svar vist |
| Home, End | Første eller siste side |
| F | Fullskjerm |

Prikkene øverst til høyre viser hvor mange svar som gjenstår.

## Sider og bilder

`sider.config.json` bestemmer rekkefølgen. Sett `paa` til `false` for å skjule en side. Sider uten nok data hoppes over.

Legg bilder i `bilder/` og skriv filnavnet i feltet `bilde` på siden. Forsiden (`apning`) viser tre bilder fra listen `bilder`: det store først, så øverst og nederst til høyre. `fokus` er punktet i bildet som skal synes, og `zoom` forstørrer rundt det. Sidene `apning` (logo), `bildekudos` og `fellestur` kan ha bilde. Mangler bildet på de to siste, vises en tegning.

## Medlemmer

`medlemmer.json` styrer hvem som er med. Nøkkelen er forstavelsen fra `.env`.

- `navn`: navnet som vises
- `med`: `false` holder personen utenfor alle lister og summer
- `folgere`: antall følgere på Strava. Siden om følgere vises når minst tre har et tall.
- `kudosnavn`: valgfri liste hvis Strava viser et annet navn enn «Fornavn E.»

Grenser og definisjoner ligger i `konfig.json`.

## Kontroller

```powershell
npm test
```

```powershell
npm run skjermbilder
```

```powershell
npm run styring
```

```powershell
npm run flyt
```

De tre siste bruker bare oppdiktede data. Skjermbildene havner i `skjermbilder/`.

`data/`, `bilder/`, `medlemmer.json` og nøklene i `.env` er holdt utenfor Git.
