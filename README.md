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

Legg bilder i `bilder/` og skriv filnavnet i feltet `bilde` på siden. Sidene `apning` (logo), `bildekudos` og `fellestur` kan ha bilde. Mangler bildet på de to siste, vises en tegning.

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
