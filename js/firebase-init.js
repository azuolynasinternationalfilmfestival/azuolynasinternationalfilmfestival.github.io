const firebaseConfig = {
  apiKey: "AIzaSyDDKEzn0jN_xUTDw5aXABU79ZEYKIACfdE",
  authDomain: "filmfest-509606.firebaseapp.com",
  projectId: "filmfest-509606",
  storageBucket: "filmfest-509606.firebasestorage.app",
  messagingSenderId: "230564112771",
  appId: "1:230564112771:web:a3e4ff9d47bf0ff3fb2eb6",
  firestoreDatabaseId: "ai-studio-azuolynasinterna-cd7ce36e-5213-4751-8aa0-a7141d397a83",
  recaptchaSiteKey: ""
};

export function resolveAppCheckSiteKey() {
  if (typeof window !== "undefined" && typeof window.FIREBASE_APPCHECK_SITE_KEY === "string" && window.FIREBASE_APPCHECK_SITE_KEY.trim()) {
    return window.FIREBASE_APPCHECK_SITE_KEY.trim();
  }
  if (firebaseConfig && typeof firebaseConfig.recaptchaSiteKey === "string" && firebaseConfig.recaptchaSiteKey.trim()) {
    return firebaseConfig.recaptchaSiteKey.trim();
  }
  return "";
}

let appCheckInstance = null;
export function getFirebaseAppCheck() {
  const siteKey = resolveAppCheckSiteKey();
  if (!siteKey || typeof firebase === "undefined" || typeof firebase.appCheck !== "function") {
    return null;
  }
  try {
    if (!firebase.apps || !firebase.apps.length) {
      firebase.initializeApp(firebaseConfig);
    }
    if (!appCheckInstance) {
      appCheckInstance = firebase.appCheck();
      if (appCheckInstance && typeof appCheckInstance.activate === "function") {
        appCheckInstance.activate(siteKey, true);
      }
    }
    return appCheckInstance;
  } catch (e) {
    console.warn("Firebase App Check initialization notice:", e);
    return null;
  }
}

export async function getFirebaseAppCheckToken(forceRefresh = false) {
  try {
    const ac = getFirebaseAppCheck();
    if (ac && typeof ac.getToken === "function") {
      const res = await Promise.race([
        ac.getToken(forceRefresh),
        new Promise((resolve) => setTimeout(() => resolve(null), 1500))
      ]);
      return (res && res.token) ? res.token : null;
    }
  } catch (e) {
    console.warn("Firebase App Check token notice:", e);
  }
  return null;
}

if (typeof firebase !== "undefined") {
  if (!firebase.apps || !firebase.apps.length) {
    try {
      firebase.initializeApp(firebaseConfig);
    } catch (e) {
      console.warn("Firebase initializeApp note:", e);
    }
  }
  getFirebaseAppCheck();
}

function getFirestoreInstance() {
  if (typeof firebase === "undefined" || typeof firebase.firestore !== "function") return null;
  try {
    const dbId = firebaseConfig.firestoreDatabaseId;
    const origFirestore = firebase.firestore;

    if (dbId && dbId !== "(default)" && typeof firebase.app === "function") {
      try {
        const app = firebase.app();
        if (app && app._delegate && app._delegate.container) {
          const modularDb = app._delegate.container.getProvider("firestore").getImmediate({ identifier: dbId });
          const appCompat = app._delegate.container.getProvider("app-compat").getImmediate();
          const compatDb = (origFirestore && origFirestore.Firestore)
            ? new origFirestore.Firestore(appCompat, modularDb)
            : null;

          if (compatDb) {
            const customFirestore = function(targetApp) {
              if (targetApp && targetApp !== app && typeof origFirestore === "function") {
                return origFirestore(targetApp);
              }
              return compatDb;
            };
            Object.assign(customFirestore, origFirestore);
            firebase.firestore = customFirestore;

            app.firestore = function(targetId) {
              if (targetId && targetId !== dbId && typeof origFirestore === "function") {
                return origFirestore(app);
              }
              return compatDb;
            };

            return compatDb;
          }
        }
      } catch (e) {
        console.warn("Custom databaseId initialization notice:", e);
      }
    }
    return firebase.firestore();
  } catch (err) {
    console.warn("Firestore initialization notice:", err);
    return null;
  }
}

export function getFirebaseAuth() {
  if (typeof firebase !== "undefined" && typeof firebase.auth === "function") {
    try {
      if (!firebase.apps || !firebase.apps.length) {
        firebase.initializeApp(firebaseConfig);
      }
      return firebase.auth();
    } catch (e) {
      console.warn("Auth initialization notice:", e);
      return null;
    }
  }
  return null;
}

export function getFirebaseFirestore() {
  return getFirestoreInstance();
}

export function getFirebaseStorage() {
  if (typeof firebase !== "undefined" && typeof firebase.storage === "function") {
    try {
      if (!firebase.apps || !firebase.apps.length) {
        firebase.initializeApp(firebaseConfig);
      }
      return firebase.storage();
    } catch (e) {
      return null;
    }
  }
  return null;
}

export function getFirebaseFunctions() {
  if (typeof firebase !== "undefined" && typeof firebase.functions === "function") {
    try {
      if (!firebase.apps || !firebase.apps.length) {
        firebase.initializeApp(firebaseConfig);
      }
      return firebase.functions("europe-west1");
    } catch (e) {
      return null;
    }
  }
  return null;
}

export const auth = getFirebaseAuth();
export const db = getFirestoreInstance();
export const storage = getFirebaseStorage();
export const functions = getFirebaseFunctions();
export const appCheck = getFirebaseAppCheck();

export const OperationType = Object.freeze({
  CREATE: "create",
  UPDATE: "update",
  DELETE: "delete",
  LIST: "list",
  GET: "get",
  WRITE: "write"
});

export function handleFirestoreError(error, operationType, path, { rethrow = false } = {}) {
  const currentUser = auth && auth.currentUser ? auth.currentUser : null;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType: operationType || OperationType.GET,
    path: path || "",
    authInfo: {
      userId: currentUser ? currentUser.uid : null,
      email: currentUser ? currentUser.email : null,
      emailVerified: currentUser ? Boolean(currentUser.emailVerified) : false,
      isAnonymous: currentUser ? Boolean(currentUser.isAnonymous) : false,
      providerInfo: currentUser && Array.isArray(currentUser.providerData)
        ? currentUser.providerData.map((p) => ({
            providerId: p.providerId,
            displayName: p.displayName,
            email: p.email
          }))
        : []
    }
  };
  console.error("Firestore Error:", JSON.stringify(errInfo));
  if (rethrow) {
    throw new Error(JSON.stringify(errInfo));
  }
  return errInfo;
}

export async function testFirestoreConnection() {
  if (!db || typeof db.collection !== "function") return false;
  try {
    await db.collection("settings").doc("festival").get({ source: "server" });
    return true;
  } catch (err) {
    const msg = String(err && err.message ? err.message : "");
    if (msg.includes("the client is offline") || msg.includes("Failed to get document because the client is offline")) {
      console.error("Please check your Firebase configuration (Firestore client is offline).");
    }
    return false;
  }
}

export const PRIMARY_SUPERADMIN_EMAIL = "azuolynasfilmfestival@gmail.com";

export const AUTHORIZED_ADMIN_EMAILS = [
  "azuolynasfilmfestival@gmail.com",
  "karina.brdar@gmail.com"
];

export const SUBMISSION_RESPONSE_CONFIG = {
  lt: "per 5 darbo dienas",
  en: "within 5 business days",
  businessDays: 5
};

export const DEFAULT_CONTENT = {
  lt: {
    heroBadge: "7-asis Tarptautinis Mokinių Filmų Festivalis",
    topic: "Mano pašaukimas",
    topicDesc: "Ką norėtum veikti ateityje ir kaip suprasti, kas iš tiesų yra tavo? Kviečiame sukurti istoriją apie savo kelio paieškas, pasirinkimus ir drąsą bandyti – net kai aplinkiniai siūlo rinktis kitą, „saugesnį“ kelią ar pačiam kirba abejonės. Parodyk tikrąją šios kelionės pusę: su kuo susiduri pakeliui ir tą akimirką, kai herojus pagaliau supranta, kur jo širdis.",
    openingDate: "2026 m. lapkričio 1 d.",
    deadlineDate: "2027 m. balandžio 5 d.",
    eventDate: "2027 m. balandžio 27 d.",
    aboutText: "„Ąžuolyno“ filmų festivalis pavadintas Kauno Ąžuolyno parko garbei – būtent jo papėdėje dirba mūsų kino studija. Kviečiame 10–18 metų mokinius mobiliuoju telefonu ar planšete sukurti trumpametražį filmą iki 3 minučių.",
    datesSubmissions: "Nuo 2026 m. lapkričio 1 d. iki 2027 m. balandžio 5 d.",
    dateEvent: "2027 m. balandžio 27 d. (Kino festivalis ir tiesioginė transliacija)",
    targetAudience: "Mokiniai (10–18 m.)",
    rule1: "Filmas privalo būti nufilmuotas išmaniuoju telefonu arba planšete.",
    rule2: "Maksimali filmo trukmė – griežtai iki 3 minučių (180 s), įskaitant titrus.",
    rule3: "Vienas dalyvis gali pateikti tik vieną savo sukurtą filmą.",
    rule4: "Kiekvienas filmas privalo turėti integruotus subtitrus anglų kalba.",
    rule5: "Dirbtinį intelektą (AI) galima naudoti tik pagalbinei grafikai arba muzikai/garsui, kai to reikia – jį GRIEŽTAI draudžiama naudoti vaizdo įrašui (scenoms) generuoti ar kitoms pagrindinėms filmo dalims. Visą filmą turi sukurti pats vaikas / mokinys be suaugusiojo pagalbos.",
    policyText: "Festivalyje vertiname paties mokinio kūrybą, todėl visą filmą nuo idėjos iki montažo turi sukurti pats vaikas ar mokinys be suaugusiųjų pagalbos. Dirbtinis intelektas leidžiamas tik pagalbinei grafikai ar garsui, bet ne vaizdo scenoms kurti.",
    recordingPlaceholder: "Festivalio ir tiesioginės transliacijos vaizdo įrašas bus pasiekiamas 2027 m. balandžio 27 d.",
    submissionResponseTime: SUBMISSION_RESPONSE_CONFIG.lt
  },
  en: {
    heroBadge: "The 7th International Students Film Festival",
    topic: "MY PURPOSE",
    topicDesc: "What do you want to do with your life, and how do you figure out what truly matters to you? We are looking for honest stories about finding your path, making choices, and staying true to yourself—even when family or others expect a \"safer\" route, or when self-doubt gets in the way. Show the real ups and downs of that journey and the moment your character realizes where they belong.",
    openingDate: "November 1, 2026",
    deadlineDate: "April 5, 2027",
    eventDate: "April 27, 2027",
    aboutText: "Named after Kaunas’s Ąžuolynas Oak Park at the foot of our studio, our festival invites students aged 10–18 to make a short film up to 3 minutes using only a smartphone or tablet.",
    datesSubmissions: "November 1, 2026 – April 5, 2027",
    dateEvent: "April 27th, 2027 (Film Festival & Live Stream)",
    targetAudience: "Students (10–18 yrs)",
    rule1: "The film must be shot on a smartphone or tablet.",
    rule2: "The maximum runtime is strictly 3 minutes (180 seconds), including titles and credits.",
    rule3: "Each participant may submit only one film.",
    rule4: "Every film must include burned-in or embedded English subtitles.",
    rule5: "Artificial intelligence (AI) may ONLY be used for auxiliary graphics or music/sound when needed—it is STRICTLY NOT allowed for generating video (scenes) or other main parts of the film. The entire film must be created by the child/student themselves without adult help.",
    policyText: "We celebrate genuine student filmmaking: the entire film must be created by the child or student themselves without adult help. AI may only assist with supporting graphics or music/sound when needed—never to generate video scenes or core film elements.",
    recordingPlaceholder: "The official festival recording and live stream replay will be published here on April 27th, 2027.",
    submissionResponseTime: SUBMISSION_RESPONSE_CONFIG.en
  },
  selectedYear: "2027",
  submissionResponseTime: { ...SUBMISSION_RESPONSE_CONFIG },
  showAbout: true,
  showTerms: true,
  showFaq: true,
  showCategories: true,
  showEditions: true,
  showArchive: true,
  showCurrentEdition: true,
  showResults: false,
  showVoting: false,
  showVotingResults: false,
  votingActive: false,
  showScreening: true,
  showSubmit: true,
  maintenanceMode: false,
  archiveVisibility: true,
  recordingVideoUrl: "",
  prizesPhotoUrl: "https://i.postimg.cc/25ttPB5q/laureatai-2026-04-30-01.jpg"
};