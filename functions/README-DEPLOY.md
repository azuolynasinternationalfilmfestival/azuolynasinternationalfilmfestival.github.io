# AISFF Cloud Functions (`functions/`)

Šis aplankas parengtas lokaliai ir **nėra automatiškai diegiamas** į Firebase be jūsų patvirtinimo.

## Paskirtis

Kai administratorius atnaujina viešus tekstus ar nustatymus Firestore duomenų bazėje:
- Vieša svetainė (`js/content-public.js`) tuoj pat atsiunčia naujausią `content` dokumentą per Firestore REST API (nelaukdama pilno SDK įkėlimo).
- Funkcija `onContentWrittenSyncSeo` (`content/{docId}`) ir `onSettingsWrittenSyncSeo` (`settings/festival`) papildomai išsiunčia GitHub `repository_dispatch` įvykį `sync-seo`, kad statinės `<title>` ir `<meta>` žymos HTML failuose taip pat automatiškai atsinaujintų.

## Diegimo žingsniai (kai nuspręsite diegti)

1. Įdiekite priklausomybes:
   ```bash
   cd functions && npm install
   ```
2. Išsaugokite GitHub Personal Access Token (su `repo` arba `actions:write` teise) Firebase Secret Manager saugykloje:
   ```bash
   firebase functions:secrets:set GITHUB_DISPATCH_TOKEN
   ```
3. Įdiekite funkcijas:
   ```bash
   firebase deploy --only functions
   ```
