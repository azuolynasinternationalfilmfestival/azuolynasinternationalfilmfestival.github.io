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

function resolveAppCheckSiteKey() {
  if (typeof window !== "undefined" && typeof window.FIREBASE_APPCHECK_SITE_KEY === "string" && window.FIREBASE_APPCHECK_SITE_KEY.trim()) {
    return window.FIREBASE_APPCHECK_SITE_KEY.trim();
  }
  if (firebaseConfig && typeof firebaseConfig.recaptchaSiteKey === "string" && firebaseConfig.recaptchaSiteKey.trim()) {
    return firebaseConfig.recaptchaSiteKey.trim();
  }
  return "";
}

function initFirebaseAppCheck() {
  const siteKey = resolveAppCheckSiteKey();
  if (!siteKey || typeof firebase === "undefined" || typeof firebase.appCheck !== "function") return null;
  try {
    const appCheck = firebase.appCheck();
    if (appCheck && typeof appCheck.activate === "function") {
      appCheck.activate(siteKey, true);
    }
    return appCheck;
  } catch (e) {
    console.warn("Firebase App Check notice:", e);
    return null;
  }
}

async function getFirebaseAppCheckToken(forceRefresh = false) {
  try {
    if (typeof firebase !== "undefined" && typeof firebase.appCheck === "function") {
      const appCheck = initFirebaseAppCheck() || firebase.appCheck();
      if (appCheck && typeof appCheck.getToken === "function") {
        const res = await Promise.race([
          appCheck.getToken(forceRefresh),
          new Promise((resolve) => setTimeout(() => resolve(null), 1500))
        ]);
        return (res && res.token) ? res.token : null;
      }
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
  initFirebaseAppCheck();
}

function getFirestoreInstance() {
  if (typeof firebase === "undefined" || typeof firebase.firestore !== "function") return null;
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
          // Point firebase.firestore and app.firestore to the named database instance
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
}

var auth = (typeof firebase !== "undefined" && typeof firebase.auth === "function") ? firebase.auth() : null;
var db = getFirestoreInstance();
var storage = (typeof firebase !== "undefined" && typeof firebase.storage === "function") ? firebase.storage() : null;

var PRIMARY_SUPERADMIN_EMAIL = "azuolynasfilmfestival@gmail.com";

var AUTHORIZED_ADMIN_EMAILS = [
  "azuolynasfilmfestival@gmail.com",
  "karina.brdar@gmail.com"
];

const SUBMISSION_RESPONSE_CONFIG = {
  // Single central place to edit how long it takes to receive a response after automatic submission
  lt: "per 5 darbo dienas",
  en: "within 5 business days",
  businessDays: 5
};

const VIDEO_VALIDATION_RULES = {
  maxDurationSeconds: 180,
  maxSizeBytes: null, // No file size limit (any size accepted if format matches)
  maxSizeMB: null,
  allowedExtensions: ["mp4", "mov", "webm"],
  allowedMimeTypes: ["video/mp4", "video/quicktime", "video/webm"],
  minWidth: 320,
  minHeight: 240,
  allowedLinkHosts: [
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "youtu.be",
    "vimeo.com",
    "player.vimeo.com",
    "drive.google.com",
    "docs.google.com",
    "cloudflarestream.com"
  ]
};

const DEFAULT_CONTENT = {
  lt: {
    heroBadge: "7-asis Tarptautinis Mokinių Filmų Festivalis",
    topic: "Mano pašaukimas",
    topicDesc: "Ką norite veikti savo gyvenime ir kaip atrasti tikrąjį pašaukimą? Ieškome istorijų apie savo kelio paieškas, karjeros pasirinkimus ir vidinių abejonių įveikimą. Papasakokite, ko reikia, kad sektumėte savo aistra, kai aplinkiniai tikisi kažko kito – ar tai būtų šeimos spaudimas rinktis „rimtą“ profesiją, pavyzdžiui, mediciną ar teisę, ar jūsų pačių baimė žengti į meną, muziką ar kūrybines sritis. Parodykite šios kelionės tikrovę, kliūtis pakeliui ir tą akimirką, kai jūs ar jūsų herojai suprato, ką iš tiesų lemta daryti.",
    openingDate: "2026 m. lapkričio 1 d.",
    deadlineDate: "2027 m. balandžio 5 d.",
    eventDate: "2027 m. balandžio 27 d.",
    aboutText: "„Ąžuolyno“ filmų festivalis pavadintas vieno iš Kauno lankytinų vietų – Ąžuolyno parko – garbei, kurio papėdėje yra įsikūrusi mūsų studija. Kviečiame 10–18 m. moksleivius kurti trumpametražius filmus iki 3 min. išmaniaisiais įrenginiais.",
    datesSubmissions: "Nuo 2026 m. lapkričio 1 d. iki 2027 m. balandžio 5 d.",
    dateEvent: "2027 m. balandžio 27 d. (Kino festivalis ir tiesioginė transliacija)",
    targetAudience: "Mokiniai (10–18 m.)",
    rule1: "Filmas privalo būti nufilmuotas išmaniuoju telefonu arba planšete.",
    rule2: "Maksimali filmo trukmė – griežtai iki 3 minučių (180 s).",
    rule3: "Vienas dalyvis gali pateikti ne daugiau kaip vieną darbą.",
    rule4: "Kiekvienas filmas privalo turėti integruotus subtitrus anglų kalba.",
    policyText: "Kadangi mums svarbi vaikų kūrybinė vizija ir jų saviraiška, darbai su dominuojančiu suaugusiųjų dalyvavimu festivalyje nepriimami. Pirmenybė bus teikiama filmams, kuriuos sukūrė tik patys vaikai.",
    cat1Age: "Nuo 10 iki 13 metų amžiaus",
    cat1Desc: "Pradedančiųjų kino kūrėjų vizualiniai ieškojimai ir autorinis pasakojimas.",
    cat2Age: "Nuo 14 iki 18 metų amžiaus",
    cat2Desc: "Vyresniųjų moksleivių kinematografinė kalba, gilesnė dramaturgija ir savitas braižas.",
    recordingPlaceholder: "Festivalio ir tiesioginės transliacijos vaizdo įrašas bus pasiekiamas 2027 m. balandžio 27 d.",
    submissionResponseTime: SUBMISSION_RESPONSE_CONFIG.lt
  },
  en: {
    heroBadge: "The 7th International Students Film Festival",
    topic: "MY PURPOSE",
    topicDesc: "What do you want to do with your life, and how do you find your true calling? We are looking for stories about discovering your path, making career choices, and overcoming self-doubt. Tell us what it takes to follow your passion when the people around you expect something different—whether it is family pressure to pursue a \"serious\" career like medicine or law, or your own fear of stepping into the arts, music, or creative fields. Show the reality of this journey, the obstacles along the way, and the exact moment you or your characters realized what you were meant to do.",
    openingDate: "November 1, 2026",
    deadlineDate: "April 5, 2027",
    eventDate: "April 27, 2027",
    aboutText: "The «Ažuolynas» Film Festival is named after one of the sights of Kaunas, at the foot of which our studio is located. We invite youth directors aged 10–18 to submit smartphone short films up to 3 minutes.",
    datesSubmissions: "November 1, 2026 – April 5, 2027",
    dateEvent: "April 27th, 2027 (Film Festival & Live Stream)",
    targetAudience: "Students (10–18 yrs)",
    rule1: "The film must be shot on a smartphone or tablet;",
    rule2: "The film must be strictly up to 3 minutes (180s);",
    rule3: "From one participant no more than one work;",
    rule4: "All films must include burned-in or embedded English subtitles;",
    policyText: "Since the creative vision of children and their self-expression are important to us, works with the dominant participation of adults are not accepted at the festival. Films made only by children will be given priority.",
    cat1Age: "From 10 to 13 years old",
    cat1Desc: "For budding visual artists beginning their cinematic storytelling journey.",
    cat2Age: "From 14 to 18 years old",
    cat2Desc: "For youth directors exploring bold perspectives and nuanced compositions.",
    recordingPlaceholder: "The official festival recording and live stream replay will be published here on April 27th, 2027.",
    submissionResponseTime: SUBMISSION_RESPONSE_CONFIG.en
  },
  selectedYear: "2027",
  submissionResponseTime: {
    lt: SUBMISSION_RESPONSE_CONFIG.lt,
    en: SUBMISSION_RESPONSE_CONFIG.en,
    businessDays: SUBMISSION_RESPONSE_CONFIG.businessDays
  },
  showAbout: true,
  showTerms: true,
  showFaq: true,
  showCategories: true,
  showEditions: true,
  showArchive: true,
  showCurrentEdition: true,
  showResults: false,
  showVoting: true,
  votingActive: true,
  showScreening: true,
  showSubmit: true,
  maintenanceMode: false,
  archiveVisibility: true,
  recordingVideoUrl: ""
};

if (typeof window !== "undefined") {
  window.firebaseConfig = firebaseConfig;
  window.auth = auth;
  window.db = db;
  window.storage = storage;
  window.initFirebaseAppCheck = initFirebaseAppCheck;
  window.getFirebaseAppCheckToken = getFirebaseAppCheckToken;
  window.PRIMARY_SUPERADMIN_EMAIL = PRIMARY_SUPERADMIN_EMAIL;
  window.AUTHORIZED_ADMIN_EMAILS = AUTHORIZED_ADMIN_EMAILS;
  window.SUBMISSION_RESPONSE_CONFIG = SUBMISSION_RESPONSE_CONFIG;
  window.VIDEO_VALIDATION_RULES = VIDEO_VALIDATION_RULES;
  window.DEFAULT_CONTENT = DEFAULT_CONTENT;
}

if (typeof globalThis !== "undefined") {
  globalThis.SUBMISSION_RESPONSE_CONFIG = SUBMISSION_RESPONSE_CONFIG;
  globalThis.VIDEO_VALIDATION_RULES = VIDEO_VALIDATION_RULES;
  globalThis.DEFAULT_CONTENT = DEFAULT_CONTENT;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    firebaseConfig,
    resolveAppCheckSiteKey,
    initFirebaseAppCheck,
    getFirebaseAppCheckToken,
    PRIMARY_SUPERADMIN_EMAIL,
    AUTHORIZED_ADMIN_EMAILS,
    SUBMISSION_RESPONSE_CONFIG,
    VIDEO_VALIDATION_RULES,
    DEFAULT_CONTENT
  };
}