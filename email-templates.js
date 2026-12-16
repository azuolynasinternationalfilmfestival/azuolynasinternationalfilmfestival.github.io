/**
 * Ąžuolynas International Students Film Festival
 * Premium Responsive HTML Email Templates
 * 
 * Compatible with all major email clients:
 * - Gmail (Web, iOS, Android)
 * - Apple Mail (macOS, iOS)
 * - Outlook (Windows desktop, macOS, Outlook.com, Office 365)
 * - Yahoo Mail, ProtonMail, Thunderbird
 */

// HTML entity escaper to protect against broken email rendering
function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// Visual theme palette (Unified Dark-Oak Design Tokens)
const EMAIL_THEME = {
  outerBg: "#09140E",
  cardBg: "#102218",
  boxBg: "#0D1B13",
  headerBg: "#09140E",
  headerBorder: "#234632",
  accent: "#234632",
  accentSage: "#7FA67E",
  accentLight: "#9FB09D",
  accentGold: "#C2AA7E",
  textDark: "#DDE3D0",
  textMuted: "#9FB09D",
  textHeader: "#DDE3D0",
  textDim: "#8C6E49",
  borderLight: "#234632",
  borderAccent: "#C2AA7E",
  fontHeading: "'Bricolage Grotesque', 'Schibsted Grotesk', sans-serif",
  fontBody: "'Schibsted Grotesk', sans-serif",
  logoUrl: "https://www.azuolynasfilmfestival.lt/assets/azuolynas-logo-tamsiam-fonui.png",
  siteUrl: "https://www.azuolynasfilmfestival.lt/",
  adminUrl: "https://www.azuolynasfilmfestival.lt/admin.html",
  liveStreamUrl: "https://www.azuolynasfilmfestival.lt/live.html",
  instagramUrl: "https://www.instagram.com/azuolynas.iff",
  instagramHandle: "@azuolynas.iff",
  themeLt: "Mano pašaukimas",
  themeEn: "MY PURPOSE",
  submissionPeriodLt: "2026 m. lapkričio 1 d. – 2027 m. balandžio 5 d.",
  submissionPeriodEn: "November 1st, 2026 – April 5th, 2027",
  eventDateLt: "2027 m. balandžio 27 d.",
  eventDateEn: "April 27th, 2027",
  venueLt: "Kauno tarptautinė gimnazija (Vytauto pr. 50, Kaunas)",
  venueEn: "Kaunas International Gymnasium (Vytauto pr. 50, Kaunas, Lithuania)",
  contactEmail: "azuolynasfilmfestival@gmail.com"
};

// Status badges metadata (color, icon, Lithuanian & English labels)
const STATUS_BADGES = {
  submissionReceived: {
    icon: "",
    color: "#7FA67E",
    bg: "rgba(127, 166, 126, 0.16)",
    border: "#7FA67E",
    labelLt: "PARAIŠKA GAUTA",
    labelEn: "SUBMISSION RECEIVED"
  },
  accepted: {
    icon: "",
    color: "#7FA67E",
    bg: "rgba(127, 166, 126, 0.18)",
    border: "#7FA67E",
    labelLt: "PRIIMTA Į KONKURSĄ",
    labelEn: "OFFICIALLY ACCEPTED"
  },
  semiFinalist: {
    icon: "",
    color: "#7FA67E",
    bg: "rgba(127, 166, 126, 0.18)",
    border: "#7FA67E",
    labelLt: "PUSFINALIS",
    labelEn: "SEMI-FINALIST"
  },
  finalist: {
    icon: "",
    color: "#C2AA7E",
    bg: "rgba(194, 170, 126, 0.18)",
    border: "#C2AA7E",
    labelLt: "FESTIVALIO FINALAS",
    labelEn: "FESTIVAL FINALIST"
  },
  winner: {
    icon: "",
    color: "#C2AA7E",
    bg: "rgba(194, 170, 126, 0.2)",
    border: "#C2AA7E",
    labelLt: "FESTIVALIO LAUREATAS",
    labelEn: "FESTIVAL LAUREATE"
  },
  rejected: {
    icon: "",
    color: "#9FB09D",
    bg: "rgba(159, 176, 157, 0.14)",
    border: "#9FB09D",
    labelLt: "ATRANKOS INFORMACIJA",
    labelEn: "SELECTION UPDATE"
  },
  eventReminder: {
    icon: "",
    color: "#7FA67E",
    bg: "rgba(127, 166, 126, 0.18)",
    border: "#7FA67E",
    labelLt: "CEREMONIJOS ĮRAŠAS",
    labelEn: "FESTIVAL BROADCAST"
  },
  remoteLivePass: {
    icon: "",
    color: "#C2AA7E",
    bg: "rgba(194, 170, 126, 0.18)",
    border: "#C2AA7E",
    labelLt: "TRANSLIACIJOS ŽETONAS",
    labelEn: "LIVE STREAM PASS"
  },
  broadcastReminder: {
    icon: "",
    color: "#C2AA7E",
    bg: "rgba(194, 170, 126, 0.18)",
    border: "#C2AA7E",
    labelLt: "TIESIOGINĖS TRANSLIACIJOS PRIMINIMAS",
    labelEn: "LIVE BROADCAST REMINDER"
  },
  userInvite: {
    icon: "",
    color: "#DDE3D0",
    bg: "rgba(221, 227, 208, 0.12)",
    border: "#8C6E49",
    labelLt: "KOMANDOS KVIETIMAS",
    labelEn: "TEAM INVITATION"
  },
  adminNotification: {
    icon: "",
    color: "#7FA67E",
    bg: "rgba(127, 166, 126, 0.18)",
    border: "#7FA67E",
    labelLt: "NAUJA DALYVIO PARAIŠKA",
    labelEn: "NEW APPLICANT DOSSIER"
  },
  accessRequest: {
    icon: "",
    color: "#C2AA7E",
    bg: "rgba(194, 170, 126, 0.18)",
    border: "#8C6E49",
    labelLt: "PRIEIGOS UŽKLAUSA",
    labelEn: "ACCESS REQUEST"
  },
  accessGranted: {
    icon: "",
    color: "#7FA67E",
    bg: "rgba(127, 166, 126, 0.18)",
    border: "#7FA67E",
    labelLt: "PRIEIGA SUTEIKTA",
    labelEn: "ACCESS GRANTED"
  }
};

const emailTexts = {
  lt: {
    accessRequest: {
      sub: "AISFF | Nauja prieigos užklausa",
      preheader: "Pateikta nauja užklausa dėl prieigos prie festivalio administravimo sistemos.",
      heading: "Gauta nauja prieigos užklausa",
      body: "Naujas naudotojas pateikė prašymą prisijungti prie festivalio administravimo portalo. Peržiūrėkite pareiškėjo duomenis ir nuspręskite, ar suteikti prieigą.",
      detailsTitle: "Užklausos duomenys",
      note: "Patvirtinti arba atmesti užklausą galite administravimo portalo skiltyje „Vartotojai ir prieiga“.",
      ctaText: "Atverti vartotojų valdymą"
    },
    accessGranted: {
      sub: "AISFF | Prieiga prie portalo patvirtinta",
      preheader: "Jūsų prieiga prie AISFF administravimo portalo patvirtinta.",
      heading: "Sveiki, {{name}}",
      body: "Jūsų prašymas naudotis AISFF (Kauno tarptautinė gimnazija) administravimo portalu buvo patvirtintas. Žemiau pateikiama jūsų paskyros rolė.",
      detailsTitle: "Paskyros informacija",
      note: "Prisijunkite naudodami nurodytą el. pašto adresą arba su juo susietą Google paskyrą.",
      ctaText: "Prisijungti prie portalo"
    },
    submissionReceived: {
      sub: "AISFF | Filmo paraiška gauta",
      preheader: "Jūsų filmo paraiška temai „Mano pašaukimas“ užregistruota. Pridedama PDF kopija.",
      heading: "Sveiki, {{name}}",
      body: "Ačiū už pateiktą darbą. Jūsų filmo paraiška festivalio temai „Mano pašaukimas“ sėkmingai pasiekė organizacinį komitetą. Prie šio laiško pridėtas PDF dokumentas su visais jūsų pateiktais duomenimis, o atsakymą dėl atrankos atsiųsime {{responseTime}}.",
      detailsTitle: "Pateiktos paraiškos suvestinė",
      note: "Festivalio filmų peržiūra ir apdovanojimai vyks 2027 m. balandžio 27 d. Kauno tarptautinėje gimnazijoje (Vytauto pr. 50, Kaunas) bei tiesioginėje transliacijoje svetainėje.",
      ctaText: "Atverti festivalio svetainę"
    },
    adminNotification: {
      sub: "AISFF | Nauja dalyvio paraiška",
      preheader: "Užregistruota nauja mokinio paraiška temai „Mano pašaukimas“.",
      heading: "Gauta nauja filmo paraiška",
      body: "Per festivalio platformą ką tik pateikta nauja paraiška temai „Mano pašaukimas“. Prie šio pranešimo pridėta PDF paraiškos kopija, o žemiau pateikiami kūrybinės grupės, įrangos ir vaizdo įrašo duomenys.",
      detailsTitle: "Dalyvio ir filmo byla",
      ctaText: "Peržiūrėti administravimo portale"
    },
    accepted: {
      sub: "AISFF | Filmas priimtas į konkursinę programą",
      preheader: "Jūsų filmas atitiko reikalavimus ir yra įtrauktas į AISFF 2027 konkursinę programą.",
      heading: "Sveiki, {{name}}",
      body: "Informuojame, kad jūsų pateiktas filmas atitiko visus techninius ir amžiaus reikalavimus bei yra oficialiai priimtas į festivalio konkursinę programą tema „Mano pašaukimas“. Toliau darbą vertins tarptautinė komisija.",
      detailsTitle: "Priėmimo duomenys",
      note: "Kitas etapas — pusfinalininkų ir finalininkų atranka. Renginys ir laureatų paskelbimas vyks 2027 m. balandžio 27 d. Kauno tarptautinėje gimnazijoje bei tiesioginėje transliacijoje.",
      ctaText: "Peržiūrėti programą"
    },
    semiFinalist: {
      sub: "AISFF | Jūsų filmas pateko į pusfinalį",
      preheader: "Atrankos komisija atrinko jūsų filmą tarp AISFF pusfinalio darbų.",
      heading: "Sveikiname, {{name}}",
      body: "Festivalio komisija atrinko jūsų darbą į AISFF pusfinalį (tema „Mano pašaukimas“). Galutinį finalininkų sąrašą ir tolesnę eigą pranešime artėjant renginiui.",
      detailsTitle: "Pusfinalio duomenys",
      note: "Festivalio programa ir apdovanojimai vyks 2027 m. balandžio 27 d. Kaune ir tiesiogiai internetu adresu live.html.",
      ctaText: "Sekti festivalio naujienas"
    },
    finalist: {
      sub: "AISFF | Jūsų filmas pateko į finalą",
      preheader: "Jūsų filmas atrinktas į AISFF finalą ir pretenduoja į apdovanojimus.",
      heading: "Sveikiname, {{name}}",
      body: "Jūsų filmas tema „Mano pašaukimas“ oficialiai pateko į festivalio finalą. Finaliniai darbai bus rodomi ceremonijos metu ir varžysis dėl komisijos prizų bei žiūrovų simpatijų apdovanojimo.",
      detailsTitle: "Finalo informacija",
      note: "Apdovanojimų ceremonija vyks 2027 m. balandžio 27 d. Kauno tarptautinėje gimnazijoje (Vytauto pr. 50) ir bus transliuojama internetu per live.html.",
      ctaText: "Atverti finalininkų programą"
    },
    winner: {
      sub: "AISFF | Oficialus apdovanojimas festivalyje",
      preheader: "Komisijos arba žiūrovų sprendimu jūsų filmui skirtas AISFF apdovanojimas.",
      heading: "Sveikiname, {{name}}",
      body: "Komisijos vertinimu ir festivalio žiūrovų balsavimu jūsų filmas paskelbtas oficialiu AISFF laureatu (tema „Mano pašaukimas“). Ačiū už savarankišką darbą ir aiškiai papasakotą istoriją.",
      detailsTitle: "Apdovanojimo įrašas",
      note: "Dėl ąžuolinės statulėlės ir diplomų perdavimo ar pristatymo su jumis asmeniškai susisieks organizatorių komanda. Ceremonijos įrašą rasite svetainėje.",
      ctaText: "Žiūrėti laureatus svetainėje"
    },
    rejected: {
      sub: "AISFF | Sprendimas dėl jūsų filmo paraiškos",
      preheader: "Informacija apie jūsų filmo atranką šių metų AISFF programoje.",
      heading: "Sveiki, {{name}}",
      body: "Dėkojame, kad pateikėte savo filmą festivaliui tema „Mano pašaukimas“. Šį sezoną gavome daug darbų, todėl dėl ribotos programos vietų skaičiaus jūsų filmas šįkart nepateko į konkursinį sąrašą.",
      detailsTitle: "Paraiškos įrašas",
      note: "Jei norėsite pamatyti atrinktus filmus ir ceremoniją, 2027 m. balandžio 27 d. kviečiame stebėti tiesioginę transliaciją svetainėje.",
      ctaText: "Atverti festivalio svetainę"
    },
    eventReminder: {
      sub: "AISFF | Paskelbtas festivalio ceremonijos įrašas",
      preheader: "Oficialus AISFF peržiūros ir apdovanojimų ceremonijos vaizdo įrašas jau svetainėje.",
      heading: "Sveiki, {{name}}",
      body: "Festivalio filmų peržiūros ir apdovanojimų ceremonijos vaizdo įrašas jau paskelbtas mūsų svetainėje. Jame galite peržiūrėti mokinių darbus ir paskelbtus rezultatus.",
      detailsTitle: "Įrašo informacija",
      note: "Kilus klausimų dėl rezultatų ar archyvo, susisiekite su mumis el. paštu.",
      ctaText: "Žiūrėti ceremonijos įrašą"
    },
    remoteLivePass: {
      sub: "AISFF | Jūsų tiesioginės transliacijos kodas",
      preheader: "Jūsų paraiška gauta; žemiau pateikiamas asmeninis transliacijos kodas 2027 m. balandžio 27 d. renginiui.",
      heading: "Sveiki, {{name}}",
      body: "Paraiškoje pažymėjote, kad ceremonijoje dalyvausite nuotoliniu būdu, todėl iš anksto paruošėme jums prieigą prie tiesioginės transliacijos. Prie šio laiško pridėta PDF paraiškos kopija, atsakymą dėl atrankos atsiųsime {{responseTime}}, o renginio dieną su žemiau esančiu kodu galėsite stebėti peržiūrą ir balsuoti.",
      detailsTitle: "Nuotolinio dalyvio duomenys",
      note: "Transliacija vyks 2027 m. balandžio 27 d. adresu https://www.azuolynasfilmfestival.lt/live.html. Prisijungimui naudokite žetoną arba savo el. pašto adresą.",
      ctaText: "Atverti transliacijos puslapį"
    },
    broadcastReminder: {
      sub: "AISFF | Priminimas apie tiesioginę transliaciją",
      preheader: "Jūsų asmeninis arba klasės transliacijos kodas, tiesioginė nuoroda ir balsavimo instrukcija.",
      heading: "Sveiki, {{name}}",
      body: "Primename, kad Ąžuolyno tarptautinio mokinių filmų festivalio (AISFF) filmų peržiūra ir apdovanojimų ceremonija vyks {{eventTime}}. Žemiau pateikiamas jūsų transliacijos kodas, nuoroda ir trumpa balsavimo tvarka.",
      detailsTitle: "Transliacijos ir balsavimo duomenys",
      note: "Jei prisijungdami prie transliacijos ar balsuodami susidurtumėte su nesklandumais, rašykite adresu azuolynasfilmfestival@gmail.com.",
      ctaText: "Atverti tiesioginę transliaciją"
    },
    userInvite: {
      sub: "AISFF | Kvietimas prisijungti prie festivalio komandos",
      preheader: "Jums sukurtas kvietimas į AISFF administravimo portalą.",
      heading: "Sveiki, {{name}}",
      body: "Esate pakviestas prisijungti prie AISFF (Kauno tarptautinė gimnazija) organizacinio portalo. Žemiau pateikiama jūsų paskyros rolė ir patvirtinimo kodas paskyros aktyvavimui.",
      detailsTitle: "Kvietimo informacija",
      note: "Kvietimas galioja tik jūsų paskyrai. Aktyvuokite prieigą paspaudę mygtuką ir nustatę slaptažodį.",
      ctaText: "Aktyvuoti paskyrą"
    }
  },
  en: {
    accessRequest: {
      sub: "AISFF | New Dashboard Access Request",
      preheader: "A new request to access the festival administration portal has been submitted.",
      heading: "New Access Request",
      body: "A user has requested access to the AISFF administration portal. Please review their details and approve or decline access.",
      detailsTitle: "Request Summary",
      note: "You can review pending requests inside the administration portal under Users & Access.",
      ctaText: "Open Users & Access"
    },
    accessGranted: {
      sub: "AISFF | Dashboard Access Approved",
      preheader: "Your request for access to the AISFF administration portal has been approved.",
      heading: "Hello, {{name}}",
      body: "Your request to access the AISFF administration portal (Kaunas International Gymnasium) has been approved. Your assigned role details appear below.",
      detailsTitle: "Account Access Details",
      note: "Sign in using your registered email address or the linked Google account.",
      ctaText: "Sign In to Dashboard"
    },
    submissionReceived: {
      sub: "AISFF | Film Submission Received",
      preheader: "Your entry for the theme “MY PURPOSE” has been registered. PDF copy attached.",
      heading: "Hello, {{name}}",
      body: "Thank you for submitting your film. Your entry for the theme “MY PURPOSE” has reached the AISFF organizing committee. A PDF copy of your submission is attached, and our team will respond {{responseTime}}.",
      detailsTitle: "Submission Summary",
      note: "The screening and awards ceremony take place on April 27, 2027 at Kaunas International Gymnasium (Vytauto pr. 50, Kaunas) and via live stream on our website.",
      ctaText: "Visit Festival Website"
    },
    adminNotification: {
      sub: "AISFF | New Student Film Submission",
      preheader: "A new film entry has been registered for the theme “MY PURPOSE”.",
      heading: "New Film Submission Received",
      body: "A new student entry has been submitted for the theme “MY PURPOSE”. A PDF summary is attached, and the crew credits, filming device, and video link are recorded below.",
      detailsTitle: "Applicant Dossier",
      ctaText: "Open Admin Portal"
    },
    accepted: {
      sub: "AISFF | Film Accepted into Competition",
      preheader: "Your entry meets festival criteria and is officially part of the AISFF 2027 program.",
      heading: "Hello, {{name}}",
      body: "Your submitted film meets all age and technical requirements and is officially accepted into the AISFF competition program under the theme “MY PURPOSE”. Your entry now advances to jury review.",
      detailsTitle: "Acceptance Details",
      note: "Next, our jury selects semi-finalists and finalists. The ceremony takes place on April 27, 2027 in Kaunas and on our live stream.",
      ctaText: "View Competition Program"
    },
    semiFinalist: {
      sub: "AISFF | Your Film Reached the Semi-Finals",
      preheader: "The jury has selected your film for the AISFF semi-final list.",
      heading: "Congratulations, {{name}}",
      body: "Our selection jury has placed your film among the AISFF semi-finalists under the theme “MY PURPOSE”. We will notify all semi-finalists before the ceremony.",
      detailsTitle: "Semi-Final Record",
      note: "The ceremony and live screening take place on April 27, 2027 in Kaunas and online at live.html.",
      ctaText: "View Festival Updates"
    },
    finalist: {
      sub: "AISFF | Your Film Reached the Finals",
      preheader: "Your film is an official AISFF finalist competing for category awards.",
      heading: "Congratulations, {{name}}",
      body: "Your film for “MY PURPOSE” has been selected for the AISFF finals. Finalist works are screened during the ceremony and are eligible for category honors and the Audience Choice Award.",
      detailsTitle: "Finalist Record",
      note: "Winners are announced on April 27, 2027 at Kaunas International Gymnasium (Vytauto pr. 50) and streamed at live.html.",
      ctaText: "Open Finalist Program"
    },
    winner: {
      sub: "AISFF | Official Festival Award",
      preheader: "Your film has been selected for an official award at AISFF 2027.",
      heading: "Congratulations, {{name}}",
      body: "Following the international jury evaluation and audience vote, your film has been named an official laureate of AISFF (“MY PURPOSE”). Thank you for your independent work and clear storytelling.",
      detailsTitle: "Award Record",
      note: "Our organizing team will contact you directly to arrange delivery of your oak statuette and diploma. A replay will be available on our site.",
      ctaText: "View Laureates Showcase"
    },
    rejected: {
      sub: "AISFF | Update on Your Film Submission",
      preheader: "Selection update regarding your entry to this season's AISFF program.",
      heading: "Hello, {{name}}",
      body: "Thank you for submitting your film for the theme “MY PURPOSE”. Because program slots are limited this season, your entry was not selected for the competition shortlist.",
      detailsTitle: "Submission Record",
      note: "If you would like to watch the selected films and awards ceremony, join the stream on April 27, 2027 on our website.",
      ctaText: "Visit Festival Website"
    },
    eventReminder: {
      sub: "AISFF | Festival Screening Recording Published",
      preheader: "The official AISFF screening and ceremony recording is now available on our site.",
      heading: "Hello, {{name}}",
      body: "The recording of the AISFF student film screening and awards ceremony is now available on our website, along with the full list of recognized films.",
      detailsTitle: "Recording Details",
      note: "If you have questions about the program or archive, please write to our organizing team.",
      ctaText: "Watch Ceremony Recording"
    },
    remoteLivePass: {
      sub: "AISFF | Your Live Stream Access Code",
      preheader: "Your submission is registered; your personal live stream code for April 27, 2027 is below.",
      heading: "Hello, {{name}}",
      body: "Because you chose remote attendance, we have generated your live stream access pass ahead of the event. A PDF copy of your entry is attached, we will send your selection update {{responseTime}}, and on April 27, 2027 you can use the code below to watch and vote.",
      detailsTitle: "Remote Participant Details",
      note: "The ceremony streams live on April 27, 2027 at https://www.azuolynasfilmfestival.lt/live.html using your token or registered email.",
      ctaText: "Open Live Stream Page"
    },
    broadcastReminder: {
      sub: "AISFF | Reminder: Live Broadcast & Access Code",
      preheader: "Your personal or classroom stream code, direct link, and quick voting instructions.",
      heading: "Hello, {{name}}",
      body: "This is a reminder that the Ąžuolynas International Students Film Festival (AISFF) screening and awards ceremony begins on {{eventTime}}. Below are your stream access code, direct link, and voting instructions.",
      detailsTitle: "Broadcast & Voting Details",
      note: "If you need help connecting to the stream or voting, contact azuolynasfilmfestival@gmail.com.",
      ctaText: "Open Live Broadcast"
    },
    userInvite: {
      sub: "AISFF | Invitation to Festival Team Portal",
      preheader: "You have been invited to join the AISFF administration portal.",
      heading: "Hello, {{name}}",
      body: "You have been invited to join the organizing team workspace for AISFF at Kaunas International Gymnasium. Your assigned role and verification code are listed below.",
      detailsTitle: "Invitation Details",
      note: "This invitation is personal to your email address. Use the button below to activate your account and set a password.",
      ctaText: "Activate Account"
    }
  }
};

const TEMPLATE_KEY_MAP = {
  submitted: "submissionReceived",
  submissionReceived: "submissionReceived",
  accepted: "accepted",
  semifinal: "semiFinalist",
  semiFinalist: "semiFinalist",
  "semi-final": "semiFinalist",
  final: "finalist",
  finalist: "finalist",
  winner: "winner",
  rejected: "rejected",
  remoteLivePass: "remoteLivePass",
  remote: "remoteLivePass",
  live_pass: "remoteLivePass",
  broadcastReminder: "broadcastReminder",
  broadcast_reminder: "broadcastReminder",
  streamReminder: "broadcastReminder",
  preEventReminder: "broadcastReminder",
  eventReminder: "eventReminder",
  userInvite: "userInvite",
  invite: "userInvite",
  accessRequest: "accessRequest",
  accessGranted: "accessGranted",
  adminNotification: "adminNotification"
};

/**
 * Normalizes input arguments so functions support flexibly:
 * (templateKey, lang, data), (templateKey, data), (lang, data), or (data)
 * Ensures variables like authorName, filmTitle, duration, RSVP never disappear.
 */
function normalizeParams(p1, p2, p3, defaultKey = "submissionReceived") {
  let templateKey = defaultKey;
  let lang = "lt";
  let data = {};

  if (p1 && typeof p1 === "object") {
    // Pattern: (data)
    data = p1;
    templateKey = data.templateKey || data.statusKey || data.status || defaultKey;
    lang = (data.lang === "en" || data.submissionLang === "en" || data.language === "en") ? "en" : "lt";
  } else if (typeof p1 === "string") {
    if (p1 === "lt" || p1 === "en") {
      // Pattern: (lang, data) or (lang, templateKey, data)
      lang = p1;
      if (typeof p2 === "string") {
        templateKey = p2;
        data = (p3 && typeof p3 === "object") ? p3 : {};
      } else if (p2 && typeof p2 === "object") {
        data = p2;
        templateKey = data.templateKey || data.statusKey || data.status || defaultKey;
      }
    } else {
      // Pattern: (templateKey, lang, data) or (templateKey, data)
      templateKey = p1;
      if (p2 === "lt" || p2 === "en") {
        lang = p2;
        data = (p3 && typeof p3 === "object") ? p3 : {};
      } else if (p2 && typeof p2 === "object") {
        data = p2;
        if (data.lang === "en" || data.submissionLang === "en" || data.language === "en") {
          lang = "en";
        }
      } else if (typeof p2 === "string") {
        lang = p2.toLowerCase().startsWith("en") ? "en" : "lt";
        data = (p3 && typeof p3 === "object") ? p3 : {};
      }
    }
  }

  // Map alias keys if found
  if (TEMPLATE_KEY_MAP[templateKey]) {
    templateKey = TEMPLATE_KEY_MAP[templateKey];
  }

  // Guarantee cross-field aliases so no template variable is ever lost
  if (data && typeof data === "object") {
    const directorFull = [data.directorFirstName, data.directorLastName].filter(Boolean).join(" ").trim();
    if (!data.directorName && directorFull) data.directorName = directorFull;
    if (!data.name && directorFull) data.name = directorFull;
    if (!data.filmTitle && data.title) data.filmTitle = data.title;
    if (!data.name && data.authorName) data.name = data.authorName;
    if (!data.name && data.author) data.name = data.author;
    if (!data.name && data.userName) data.name = data.userName;
    if (!data.cameraOperatorName) {
      data.cameraOperatorName = [data.cameraOperatorFirstName, data.cameraOperatorLastName].filter(Boolean).join(" ").trim() || data.cameraOperator || "";
    }
    if (!data.ideaAuthorName) {
      data.ideaAuthorName = [data.ideaAuthorFirstName, data.ideaAuthorLastName].filter(Boolean).join(" ").trim() || data.ideaAuthor || "";
    }
    if (!data.screenwriterName) {
      data.screenwriterName = [data.screenwriterFirstName, data.screenwriterLastName].filter(Boolean).join(" ").trim() || data.screenwriter || "";
    }
    if (!data.videoDurationSeconds && data.duration) data.videoDurationSeconds = data.duration;
    if (!data.location && data.countryCity) data.location = data.countryCity;
    if (!data.attendanceType && data.rsvp) data.attendanceType = data.rsvp;
    if (!data.liveToken) {
      data.liveToken = String(data.streamCode || data.token || "").trim();
    }
    if (!data.liveStreamUrl && data.streamLink) {
      data.liveStreamUrl = data.streamLink;
    }
    if (!data.eventTime && data.eventDate) {
      data.eventTime = data.eventDate;
    }
  }

  return { templateKey, lang, data };
}

function buildKickerLabel(templateKey, lang, data, badge) {
  const isLt = lang === "lt";
  const defaultLabel = isLt ? badge.labelLt : badge.labelEn;
  const responseWindow = data.responseTimeText || (isLt ? "per 5 darbo dienas" : "within 5 business days");
  if (templateKey === "submissionReceived") {
    return isLt ? `${defaultLabel} · Atsakymas ${responseWindow}` : `${defaultLabel} · Reply ${responseWindow}`;
  }
  if (templateKey === "remoteLivePass") {
    return isLt ? "Nuotolinio dalyvio prieiga · 2027 m. balandžio 27 d." : "Remote Participant Pass · April 27, 2027";
  }
  if (templateKey === "broadcastReminder") {
    const evTime = data.eventTime || (isLt ? EMAIL_THEME.eventDateLt : EMAIL_THEME.eventDateEn);
    return `${defaultLabel} · ${evTime}`;
  }
  if (templateKey === "adminNotification") {
    return data.id ? `${defaultLabel} · ID: ${data.id}` : defaultLabel;
  }
  if (templateKey === "winner") {
    return isLt ? `${defaultLabel} · AISFF 2027` : `${defaultLabel} · AISFF 2027`;
  }
  return defaultLabel;
}

/**
 * Deduplicates identical names across Director, Camera Operator, Idea Author, and Screenwriter
 * so single-author films display one clean combined row while distinct collaborators stay listed separately.
 */
function buildCrewRowsHtml(data, isLt, opts = {}) {
  const showDirectorSeparate = opts.showDirectorSeparate === true;
  const directorName = data.directorName || [data.directorFirstName, data.directorLastName].filter(Boolean).join(" ").trim() || data.name || (isLt ? "Dalyvis" : "Filmmaker");
  const roles = [
    { name: directorName, labelLt: "Režisierius", labelEn: "Director" },
    { name: data.cameraOperatorName, labelLt: "Operatorius", labelEn: "Camera Operator" },
    { name: data.ideaAuthorName, labelLt: "Idėjos autorius", labelEn: "Idea Author" },
    { name: data.screenwriterName, labelLt: "Scenarijaus autorius", labelEn: "Screenwriter" }
  ];

  const groups = [];
  const byKey = new Map();

  for (const r of roles) {
    const cleanName = String(r.name || "").trim();
    if (!cleanName) continue;
    const key = cleanName.toLowerCase().replace(/\s+/g, " ");
    if (!byKey.has(key)) {
      const entry = { name: cleanName, labels: [isLt ? r.labelLt : r.labelEn] };
      byKey.set(key, entry);
      groups.push(entry);
    } else {
      byKey.get(key).labels.push(isLt ? r.labelLt : r.labelEn);
    }
  }

  let html = "";
  if (groups.length === 1 && !showDirectorSeparate) {
    const g = groups[0];
    const roleSummary = g.labels.length > 1
      ? g.labels.join(", ")
      : (isLt ? "Režisierius / Autorius" : "Director / Author");
    html += buildMetaRow(
      isLt ? "Autorius ir kūryba" : "Author & Credits",
      `<strong style="color:#DDE3D0;">${escapeHtml(g.name)}</strong><br /><span style="font-size:12px; color:#9FB09D;">${escapeHtml(roleSummary)}</span>`
    );
    return html;
  }

  groups.forEach((g, idx) => {
    const label = idx === 0 && g.labels.length === 1
      ? (isLt ? "Dalyvis / Režisierius" : "Director / Author")
      : g.labels.join(" · ");
    const nameHtml = idx === 0
      ? `<strong style="color:#DDE3D0;">${escapeHtml(g.name)}</strong>`
      : escapeHtml(g.name);
    html += buildMetaRow(label, nameHtml);
  });
  return html;
}

/**
 * Builds the top-level HTML email wrapper with fluid responsive table architecture,
 * Outlook mso conditions, dark matte dark-oak palette, self-hosted fonts, and zero-width preheader.
 */
function buildEmailDocument({ lang, preheader, statusKey, statusKicker, isAdminMail, childrenHtml }) {
  const badge = STATUS_BADGES[statusKey] || STATUS_BADGES.submissionReceived;
  const isLt = lang === "lt";
  const kickerText = statusKicker || (isLt ? badge.labelLt : badge.labelEn);
  const topBorderColor = "#C2AA7E";
  const homeUrl = isLt ? `${EMAIL_THEME.siteUrl}lt/` : `${EMAIL_THEME.siteUrl}en/`;

  return `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" lang="${isLt ? "lt" : "en"}" xml:lang="${isLt ? "lt" : "en"}">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="format-detection" content="telephone=no, date=no, address=no, email=no" />
  <meta name="color-scheme" content="dark" />
  <meta name="supported-color-schemes" content="dark" />
  <title>AISFF · Ąžuolynas Film Festival</title>
  <!--[if mso]>
  <noscript>
    <xml>
      <o:OfficeDocumentSettings>
        <o:PixelsPerInch>96</o:PixelsPerInch>
      </o:OfficeDocumentSettings>
    </xml>
  </noscript>
  <![endif]-->
  <style type="text/css">
    @font-face {
      font-family: 'Bricolage Grotesque';
      font-style: normal;
      font-weight: 700;
      font-display: swap;
      src: url('https://www.azuolynasfilmfestival.lt/fonts/bricolage-grotesque-700-latin-ext.woff2') format('woff2');
    }
    @font-face {
      font-family: 'Schibsted Grotesk';
      font-style: normal;
      font-weight: 400 700;
      font-display: swap;
      src: url('https://www.azuolynasfilmfestival.lt/fonts/schibsted-grotesk-var-latin-ext.woff2') format('woff2');
    }
    body, table, td, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; outline: none; text-decoration: none; }
    body { margin: 0 !important; padding: 0 !important; width: 100% !important; min-width: 100% !important; background-color: #09140E; font-family: ${EMAIL_THEME.fontBody}; color: #DDE3D0; }
    a { color: #C2AA7E; text-decoration: none; }
    a:hover { text-decoration: underline !important; }
    .btn-primary { transition: background-color 0.4s cubic-bezier(.2,.8,.2,1), color 0.4s cubic-bezier(.2,.8,.2,1); }
    .btn-primary:hover { background-color: #8C6E49 !important; color: #DDE3D0 !important; }
    @media screen and (max-width: 600px) {
      .email-shell { width: 100% !important; max-width: 100% !important; }
      .outer-pad { padding: 14px 8px 28px 8px !important; }
      .header-pad { padding: 20px 18px !important; }
      .card-pad { padding: 24px 18px !important; }
      .section-pad { padding: 16px 14px !important; }
      .meta-grid-label, .meta-grid-value { display: block !important; width: 100% !important; text-align: left !important; }
      .meta-grid-label { padding: 10px 0 2px 0 !important; border-bottom: none !important; font-size: 11px !important; }
      .meta-grid-value { padding: 0 0 10px 0 !important; }
      .cta-table { width: 100% !important; }
      .btn-primary { display: block !important; width: 100% !important; box-sizing: border-box !important; text-align: center !important; padding: 14px 16px !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #09140E; color: #DDE3D0; font-family: ${EMAIL_THEME.fontBody};">

  <!-- Preheader -->
  <div style="display: none; font-size: 1px; color: #09140E; line-height: 1px; max-height: 0px; max-width: 0px; opacity: 0; overflow: hidden; mso-hide: all;">
    ${escapeHtml(preheader || "Ąžuolynas International Students Film Festival")}
    &#847; &zwnj; &nbsp; &#8199; &#847; &zwnj; &nbsp; &#8199;
  </div>

  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color: #09140E; table-layout: fixed;">
    <tr>
      <td align="center" class="outer-pad" style="padding: 28px 12px 40px 12px;">
        <!--[if (gte mso 9)|(IE)]>
        <table role="presentation" align="center" border="0" cellspacing="0" cellpadding="0" width="600"><tr><td>
        <![endif]-->

        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" class="email-shell" style="max-width: 600px; margin: 0 auto; background-color: #102218; border: 1px solid #234632; border-radius: 4px; overflow: hidden;">

          <!-- DARK MATTE BRAND HEADER -->
          <tr>
            <td class="header-pad" style="background-color: #09140E; padding: 22px 28px; border-bottom: 3px solid ${topBorderColor};">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                <tr>
                  <td width="58" valign="middle" style="padding-right: 14px;">
                    <a href="${homeUrl}" target="_blank" style="text-decoration: none;">
                      <img src="${EMAIL_THEME.logoUrl}" alt="AISFF" width="50" height="44" style="display: block; width: 50px; height: auto; border: 0;" />
                    </a>
                  </td>
                  <td valign="middle">
                    <p style="margin: 0; font-family: ${EMAIL_THEME.fontHeading}; font-size: 17px; font-weight: 700; color: #DDE3D0; letter-spacing: -0.02em; line-height: 1.25;">
                      Ąžuolynas Film Festival
                    </p>
                    <p style="margin: 4px 0 0 0; font-family: ${EMAIL_THEME.fontBody}; font-size: 12px; color: #9FB09D; line-height: 1.35;">
                      ${isAdminMail
                        ? (isLt ? "Vidinis organizatorių pranešimas &middot; AISFF 2027" : "Internal Organizers Notice &middot; AISFF 2027")
                        : `AISFF 2027 &middot; ${isLt ? "Tema: " : "Theme: "}<strong style="color: #C2AA7E;">${isLt ? "„Mano pašaukimas“" : "“MY PURPOSE”"}</strong>`}
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- MAIN SURFACE CARD BODY -->
          <tr>
            <td class="card-pad" style="padding: 30px 28px; background-color: #102218; font-family: ${EMAIL_THEME.fontBody}; color: #DDE3D0;">

              <!-- Unboxed Status Kicker -->
              <p style="margin: 0 0 10px 0; font-family: ${EMAIL_THEME.fontBody}; font-size: 11px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: #C2AA7E;">
                ${escapeHtml(kickerText)}
              </p>

              ${childrenHtml}

            </td>
          </tr>

          <!-- FOOTER -->
          <tr>
            <td style="padding: 20px 24px 24px 24px; background-color: #09140E; border-top: 1px solid #234632; text-align: center; font-family: ${EMAIL_THEME.fontBody};">
              <p style="margin: 0 0 6px 0; font-size: 12px; font-weight: 700; color: #DDE3D0;">
                ${isLt
                  ? "AISFF &middot; Kauno tarptautinė gimnazija &middot; Vytauto pr. 50, Kaunas"
                  : "AISFF &middot; Kaunas International Gymnasium &middot; Vytauto pr. 50, Kaunas"}
              </p>
              <p style="margin: 0 0 8px 0; font-size: 12px; line-height: 1.6; color: #9FB09D;">
                ${isAdminMail
                  ? `<a href="${EMAIL_THEME.adminUrl}" target="_blank" style="color: #C2AA7E; font-weight: 700;">${isLt ? "Administravimo portalas" : "Admin Portal"}</a> &nbsp;&middot;&nbsp; <a href="${homeUrl}" target="_blank" style="color: #9FB09D;">${isLt ? "Vieša svetainė" : "Public Site"}</a> &nbsp;&middot;&nbsp; <a href="mailto:${EMAIL_THEME.contactEmail}" style="color: #C2AA7E;">${EMAIL_THEME.contactEmail}</a>`
                  : `<a href="${homeUrl}" target="_blank" style="color: #C2AA7E; font-weight: 700;">${isLt ? "Svetainė" : "Website"}</a> &nbsp;&middot;&nbsp; <a href="${EMAIL_THEME.liveStreamUrl}" target="_blank" style="color: #C2AA7E; font-weight: 700;">${isLt ? "Transliacija" : "Live Stream"}</a> &nbsp;&middot;&nbsp; <a href="mailto:${EMAIL_THEME.contactEmail}" style="color: #9FB09D;">${EMAIL_THEME.contactEmail}</a>`}
              </p>
              <p style="margin: 0; font-size: 11px; color: #9FB09D;">
                ${isAdminMail
                  ? (isLt ? "Automatinis sistemos pranešimas festivalio komandai." : "Automated system notification for festival staff.")
                  : (isLt
                      ? "2027 m. balandžio 27 d. &middot; Pranešimas išsiųstas pagal jūsų paraišką arba registraciją."
                      : "April 27, 2027 &middot; Sent in connection with your festival entry or registration.")}
              </p>
            </td>
          </tr>

        </table>

        <!--[if (gte mso 9)|(IE)]>
        </td></tr></table>
        <![endif]-->
      </td>
    </tr>
  </table>

</body>
</html>`;
}

/**
 * Builds a styled metadata row for tables inside the unified dossier surface.
 */
function buildMetaRow(label, valueHtml, isLast) {
  const borderStyle = isLast ? "" : " border-bottom: 1px solid #234632;";
  const padBottom = isLast ? "0" : "9px";
  return `
    <tr>
      <td valign="top" class="meta-grid-label" style="padding: 9px 12px ${padBottom} 0; color: #9FB09D; font-family: ${EMAIL_THEME.fontBody}; font-size: 12px; font-weight: 700; width: 38%;${borderStyle}">
        ${escapeHtml(label)}
      </td>
      <td valign="top" class="meta-grid-value" style="padding: 9px 0 ${padBottom} 0; color: #DDE3D0; font-family: ${EMAIL_THEME.fontBody}; font-size: 13px; font-weight: 500;${borderStyle}">
        ${valueHtml}
      </td>
    </tr>
  `;
}

/**
 * Generates an applicant-facing notification email HTML string.
 * Supports: (templateKey, lang, data), (templateKey, data), or (data)
 */
function generateEmailHtml(p1, p2, p3) {
  const { templateKey, lang, data } = normalizeParams(p1, p2, p3);
  const texts = emailTexts[lang] || emailTexts.lt;
  const t = texts[templateKey] || texts.submissionReceived;
  const isLt = lang === "lt";
  const badge = STATUS_BADGES[templateKey] || STATUS_BADGES.submissionReceived;

  const combinedDirectorName = [data.directorFirstName, data.directorLastName].filter(Boolean).join(" ").trim();
  const applicantName = data.directorName || combinedDirectorName || data.name || (isLt ? "Dalyvi" : "Filmmaker");
  const filmTitle = data.filmTitle || "-";
  const category = data.category || "-";
  const deviceModel = data.deviceModel || "";
  const duration = data.videoDurationSeconds ? `${data.videoDurationSeconds} s` : null;
  const responseTimeDisplay = data.responseTimeText || (isLt ? "per 5 darbo dienas" : "within 5 business days");
  const eventTimeDisplay = data.eventTime || data.eventDate || (isLt ? EMAIL_THEME.eventDateLt : EMAIL_THEME.eventDateEn);

  const headingText = t.heading.replace("{{name}}", escapeHtml(applicantName));
  const bodyText = t.body
    .replace("{{responseTime}}", escapeHtml(responseTimeDisplay))
    .replace("{{eventTime}}", escapeHtml(eventTimeDisplay));

  const juryPlaceNum = Number(data.juryPlace || data.place || 0);
  const juryPlaceLabel = juryPlaceNum > 0
    ? (isLt ? `${juryPlaceNum}-oji vieta` : `${juryPlaceNum}${juryPlaceNum === 1 ? "st" : juryPlaceNum === 2 ? "nd" : juryPlaceNum === 3 ? "rd" : "th"} Place`)
    : "";

  let metaRows = "";
  if (templateKey !== "broadcastReminder" || (filmTitle && filmTitle !== "-")) {
    metaRows += buildMetaRow(isLt ? "Filmo pavadinimas" : "Film Title", `<span style="color:#C2AA7E; font-weight:700;">„${escapeHtml(filmTitle)}“</span>`);
  }
  if (templateKey !== "broadcastReminder") {
    metaRows += buildCrewRowsHtml({ ...data, directorName: applicantName }, isLt);
  } else {
    metaRows += buildMetaRow(isLt ? "Gavėjas / Klasė" : "Recipient / Class", `<strong style="color:#DDE3D0;">${escapeHtml(applicantName)}</strong>`);
    const resolvedStreamUrl = data.liveStreamUrl || (data.liveToken ? `${EMAIL_THEME.liveStreamUrl}?t=${encodeURIComponent(data.liveToken)}` : EMAIL_THEME.liveStreamUrl);
    const votingUrl = `${EMAIL_THEME.siteUrl}voting.html`;
    metaRows += buildMetaRow(isLt ? "Renginio laikas" : "Event Date & Time", `<strong style="color:#DDE3D0;">${escapeHtml(eventTimeDisplay)}</strong>`);
    metaRows += buildMetaRow(
      isLt ? "Transliacijos kodas" : "Broadcast Code",
      data.liveToken
        ? `<code style="background:#09140E; padding:2px 8px; border-radius:4px; border:1px solid #C2AA7E; color:#C2AA7E; font-weight:700;">${escapeHtml(data.liveToken)}</code>`
        : (isLt ? "Pateiktas atskiru kvietimu" : "Provided with your stream pass")
    );
    metaRows += buildMetaRow(
      isLt ? "Tiesioginė transliacija" : "Direct Stream Link",
      `<a href="${escapeHtml(resolvedStreamUrl)}" target="_blank" style="color:#C2AA7E; font-weight:700; word-break:break-all;">${escapeHtml(resolvedStreamUrl)}</a>`
    );
    metaRows += buildMetaRow(
      isLt ? "Žiūrovų balsavimas" : "Audience Voting",
      isLt
        ? `Peržiūros metu atidarykite <a href="${votingUrl}" target="_blank" style="color:#C2AA7E; font-weight:700;">voting.html</a> ir savo amžiaus kategorijoje išsirinkite labiausiai patikusį filmą (vienas balsas iš įrenginio).`
        : `During the screening, open <a href="${votingUrl}" target="_blank" style="color:#C2AA7E; font-weight:700;">voting.html</a> and cast one vote per device in your category.`
    );
    metaRows += buildMetaRow(
      isLt ? "Pagalba ir kontaktai" : "Help & Support",
      `<a href="mailto:${EMAIL_THEME.contactEmail}" style="color:#C2AA7E; font-weight:600;">${EMAIL_THEME.contactEmail}</a>`
    );
  }

  if (data.awardTitle) {
    metaRows += buildMetaRow(
      isLt ? "Apdovanojimas" : "Award",
      `<strong style="color:#C2AA7E; font-weight:700;">${escapeHtml(data.awardTitle)}</strong>`
    );
  }
  if (juryPlaceLabel) {
    metaRows += buildMetaRow(
      isLt ? "Komisijos įvertinimas" : "Jury Ranking",
      `<strong style="color:#DDE3D0;">${escapeHtml(juryPlaceLabel)}</strong>`
    );
  }
  if (data.email) {
    metaRows += buildMetaRow(isLt ? "El. paštas" : "Email", escapeHtml(data.email));
  }

  const catAgeParts = [category !== "-" ? category : "", data.age ? `${data.age} ${isLt ? "m." : "yrs"}` : ""].filter(Boolean);
  if (catAgeParts.length) {
    metaRows += buildMetaRow(isLt ? "Kategorija ir amžius" : "Category & Age", escapeHtml(catAgeParts.join(" · ")));
  }

  const locParts = [data.institution, data.location || data.countryCity].filter(Boolean);
  if (locParts.length) {
    metaRows += buildMetaRow(isLt ? "Mokykla / Studija" : "School / Location", escapeHtml(locParts.join(" · ")));
  }

  const techParts = [
    deviceModel && deviceModel !== "-" ? deviceModel : "",
    duration ? `${duration} (≤ 180 s)` : "",
    data.videoResolution || ""
  ].filter(Boolean);
  if (techParts.length) {
    metaRows += buildMetaRow(isLt ? "Įranga ir trukmė" : "Device & Runtime", escapeHtml(techParts.join(" · ")));
  }

  if (data.videoFileName) {
    const sizeText = data.videoSizeBytes ? ` (${(Number(data.videoSizeBytes) / (1024 * 1024)).toFixed(2)} MB)` : "";
    metaRows += buildMetaRow(isLt ? "Vaizdo failas" : "Video File", `${escapeHtml(data.videoFileName)}${escapeHtml(sizeText)}`);
  }
  if (data.videoUrl) {
    metaRows += buildMetaRow(isLt ? "Vaizdo nuoroda" : "Video Link", `<a href="${escapeHtml(data.videoUrl)}" style="color:#C2AA7E; font-weight:600; word-break:break-all;" target="_blank">${escapeHtml(data.videoUrl)}</a>`);
  }
  if (data.submittedAt) {
    metaRows += buildMetaRow(isLt ? "Pateikimo laikas" : "Submitted At", escapeHtml(new Date(data.submittedAt).toLocaleString(isLt ? "lt-LT" : "en-US")));
  }
  if (templateKey === "submissionReceived" || templateKey === "remoteLivePass") {
    metaRows += buildMetaRow(isLt ? "Atsakymo terminas" : "Response Window", `<strong style="color:#7FA67E;">${escapeHtml(responseTimeDisplay)}</strong>`);
  }
  if (data.attendanceType) {
    const isRemote = data.attendanceType === "remote";
    const rsvpLabel = isRemote
      ? (isLt ? "Nuotolinis stebėtojas (su balsavimo žetonu)" : "Remote participant (live stream & vote)")
      : (isLt ? "Dalyvausiu gyvai Kaune (Vytauto pr. 50)" : "Attending in person (Vytauto pr. 50, Kaunas)");
    metaRows += buildMetaRow(isLt ? "Dalyvavimas (RSVP)" : "Attendance (RSVP)", `<strong style="color:${isRemote ? "#C2AA7E" : "#DDE3D0"};">${rsvpLabel}</strong>`);
  } else if (templateKey === "remoteLivePass" || templateKey === "winner" || templateKey === "finalist") {
    metaRows += buildMetaRow(isLt ? "Ceremonijos vieta" : "Ceremony Venue", isLt ? EMAIL_THEME.venueLt : EMAIL_THEME.venueEn);
  }
  if (data.synopsis) {
    metaRows += buildMetaRow(isLt ? "Sinopsis" : "Synopsis", `<span style="color:#9FB09D; line-height:1.55;">„${escapeHtml(data.synopsis)}“</span>`, true);
  }

  let tokenSpotlightHtml = "";
  if (data.liveToken) {
    const streamUrl = data.liveStreamUrl || `${EMAIL_THEME.liveStreamUrl}?t=${encodeURIComponent(data.liveToken)}`;
    const tokenLabel = templateKey === "broadcastReminder"
      ? (isLt ? "Jūsų asmeninis / klasės transliacijos kodas" : "Your Personal / Classroom Broadcast Code")
      : (isLt ? "Jūsų transliacijos žetonas" : "Your Live Stream Pass Token");
    tokenSpotlightHtml = `
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color: #09140E; border: 1px solid #C2AA7E; border-radius: 4px; margin-bottom: 20px;">
        <tr>
          <td style="padding: 20px; text-align: center;">
            <p style="margin: 0 0 6px 0; font-family: ${EMAIL_THEME.fontBody}; font-size: 11px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: #7FA67E;">
              ${tokenLabel}
            </p>
            <p style="margin: 0 0 8px 0; font-family: ${EMAIL_THEME.fontHeading}; font-variant-numeric: tabular-nums; font-size: 24px; font-weight: 700; letter-spacing: 2px; color: #C2AA7E;">
              ${escapeHtml(data.liveToken)}
            </p>
            <p style="margin: 0; font-size: 12px; color: #DDE3D0;">
              <a href="${escapeHtml(streamUrl)}" target="_blank" style="color: #9FB09D; text-decoration: underline;">${escapeHtml(streamUrl)}</a>
            </p>
          </td>
        </tr>
      </table>
    `;
  }

  let awardHighlightBlock = "";
  if (templateKey === "winner" || data.awardTitle) {
    const awardHeadline = data.awardTitle || (isLt ? "Oficialus Festivalio Laureatas" : "Official Festival Laureate");
    awardHighlightBlock = `
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color: #09140E; border: 1px solid #C2AA7E; border-radius: 4px; margin: 0 0 20px 0;">
        <tr>
          <td style="padding: 18px 20px; text-align: center;">
            <p style="margin: 0 0 4px 0; font-family: ${EMAIL_THEME.fontBody}; font-size: 11px; color: #C2AA7E; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em;">
              ${isLt ? "APDOVANOJIMAS / NOMINACIJA" : "OFFICIAL AWARD / NOMINATION"}
            </p>
            <p style="margin: 0 0 4px 0; font-family: ${EMAIL_THEME.fontHeading}; font-size: 18px; font-weight: 700; color: #DDE3D0;">
              ${escapeHtml(awardHeadline)}${juryPlaceLabel ? ` &middot; ${escapeHtml(juryPlaceLabel)}` : ""}
            </p>
            <p style="margin: 0; font-size: 13px; color: #9FB09D;">
              „${escapeHtml(filmTitle)}“ &mdash; ${escapeHtml(applicantName)}
            </p>
          </td>
        </tr>
      </table>
    `;
  }

  let customMessageBlock = "";
  if (data.customMessage) {
    customMessageBlock = `
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color: #0D1B13; border: 1px solid #234632; border-top: 2px solid #C2AA7E; border-radius: 4px; margin: 0 0 20px 0;">
        <tr>
          <td style="padding: 16px 20px;">
            <p style="margin: 0 0 6px 0; font-family: ${EMAIL_THEME.fontBody}; font-size: 11px; font-weight: 700; color: #C2AA7E; text-transform: uppercase; letter-spacing: 0.1em;">
              ${isLt ? "Komisijos pastaba" : "Note from the Committee"}
            </p>
            <p style="margin: 0; font-family: ${EMAIL_THEME.fontBody}; font-size: 13px; color: #DDE3D0; line-height: 1.6;">
              ${escapeHtml(data.customMessage)}
            </p>
          </td>
        </tr>
      </table>
    `;
  }

  const defaultHomeUrl = isLt ? `${EMAIL_THEME.siteUrl}lt/` : `${EMAIL_THEME.siteUrl}en/`;
  const fallbackStreamUrl = data.liveToken
    ? `${EMAIL_THEME.liveStreamUrl}?t=${encodeURIComponent(data.liveToken)}`
    : EMAIL_THEME.liveStreamUrl;
  const ctaUrl = data.ctaUrl || data.liveStreamUrl || data.streamLink || (data.liveToken || templateKey === "broadcastReminder" ? fallbackStreamUrl : defaultHomeUrl);
  const ctaButtonHtml = `
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" class="cta-table" style="margin: 4px auto 18px auto;">
      <tr>
        <td align="center" style="border-radius: 4px; background-color: #C2AA7E; border: 1px solid #8C6E49;">
          <a href="${escapeHtml(ctaUrl)}" target="_blank" class="btn-primary" style="display: inline-block; padding: 13px 28px; font-family: ${EMAIL_THEME.fontBody}; font-size: 14px; font-weight: 700; color: #09140E; text-decoration: none; border-radius: 4px;">
            ${escapeHtml(t.ctaText)} &rarr;
          </a>
        </td>
      </tr>
    </table>
  `;

  const childrenHtml = `
    <h1 style="margin: 0 0 12px 0; font-family: ${EMAIL_THEME.fontHeading}; font-size: 23px; font-weight: 700; letter-spacing: -0.02em; color: #DDE3D0; line-height: 1.25;">
      ${headingText}
    </h1>
    <p style="margin: 0 0 22px 0; font-family: ${EMAIL_THEME.fontBody}; font-size: 15px; color: #9FB09D; line-height: 1.65;">
      ${bodyText}
    </p>

    ${awardHighlightBlock}
    ${tokenSpotlightHtml}

    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color: #0D1B13; border: 1px solid #234632; border-radius: 4px; margin-bottom: 24px;">
      <tr>
        <td class="section-pad" style="padding: 18px 20px;">
          <p style="margin: 0 0 8px 0; font-family: ${EMAIL_THEME.fontBody}; font-size: 11px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: #7FA67E;">
            ${escapeHtml(t.detailsTitle)}
          </p>
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
            ${metaRows}
          </table>
        </td>
      </tr>
    </table>

    ${customMessageBlock}

    ${ctaButtonHtml}

    <p style="margin: 0; font-family: ${EMAIL_THEME.fontBody}; font-size: 12px; color: #9FB09D; line-height: 1.6; text-align: center;">
      ${escapeHtml(t.note || "")}
    </p>
  `;

  return buildEmailDocument({
    lang,
    preheader: t.preheader,
    statusKey: templateKey,
    statusKicker: buildKickerLabel(templateKey, lang, data, badge),
    childrenHtml
  });
}

/**
 * Generates an administrative notification email sent to the festival committee.
 * Supports: (lang, data), (data), (templateKey, lang, data), or (templateKey, data)
 */
function generateAdminNotificationHtml(p1, p2, p3) {
  const { lang, data } = normalizeParams(p1, p2, p3, "adminNotification");
  const texts = emailTexts[lang] || emailTexts.lt;
  const t = texts.adminNotification;
  const isLt = lang === "lt";
  const badge = STATUS_BADGES.adminNotification;

  const adminUrl = EMAIL_THEME.adminUrl;
  const filmTitle = data.filmTitle || "-";
  const authorName = data.directorName || data.name || "-";
  const applicantEmail = data.email || "-";
  const duration = data.videoDurationSeconds ? `${data.videoDurationSeconds} s` : "-";

  let teamRows = buildCrewRowsHtml({ ...data, directorName: authorName }, isLt);
  teamRows += buildMetaRow(isLt ? "El. paštas" : "Email", `<a href="mailto:${escapeHtml(applicantEmail)}" style="color:#C2AA7E; font-weight:600;">${escapeHtml(applicantEmail)}</a>`);
  teamRows += buildMetaRow(
    isLt ? "Kategorija ir įstaiga" : "Category & School",
    `${escapeHtml(data.category || "-")} (${escapeHtml(data.age || "-")} ${isLt ? "m." : "yrs"}) · ${escapeHtml(data.institution || "-")} · ${escapeHtml(data.location || data.countryCity || "-")}`,
    true
  );

  const fileSizeMb = data.videoSizeBytes ? `${(Number(data.videoSizeBytes) / (1024 * 1024)).toFixed(2)} MB` : "";
  const sourceStr = data.videoSourceType === "link" ? (isLt ? "Nuoroda" : "External Link") : (isLt ? "Įkeltas failas" : "Uploaded File");
  const fileDetailParts = [sourceStr, data.videoFileName || "", fileSizeMb ? `(${fileSizeMb})` : ""].filter(Boolean);

  let videoRows = "";
  videoRows += buildMetaRow(isLt ? "Šaltinis ir failas" : "Source & File", escapeHtml(fileDetailParts.join(" · ")));
  videoRows += buildMetaRow(
    isLt ? "Specifikacija" : "Specification",
    escapeHtml([`${duration}${data.videoDurationSeconds && Number(data.videoDurationSeconds) <= 180 ? " (≤ 180 s)" : ""}`, data.videoResolution || "", data.deviceModel || ""].filter(Boolean).join(" · "))
  );
  if (data.attendanceType) {
    const isRemote = data.attendanceType === "remote";
    const rsvpText = isRemote
      ? (isLt ? `Nuotolinis stebėtojas${data.liveToken ? ` · ${data.liveToken}` : ""}` : `Remote participant${data.liveToken ? ` · ${data.liveToken}` : ""}`)
      : (isLt ? "Dalyvaus gyvai Kaune" : "Attending in person (Kaunas)");
    videoRows += buildMetaRow(isLt ? "RSVP ir žetonas" : "RSVP & Token", `<strong style="color:${isRemote ? "#C2AA7E" : "#DDE3D0"};">${escapeHtml(rsvpText)}</strong>`);
  }
  if (data.storagePath) {
    videoRows += buildMetaRow(isLt ? "Saugyklos kelias" : "Storage Path", `<code style="font-size:11px; color:#9FB09D;">${escapeHtml(data.storagePath)}</code>`);
  }
  if (data.videoUrl) {
    videoRows += buildMetaRow(isLt ? "Vaizdo nuoroda" : "Video URL", `<a href="${escapeHtml(data.videoUrl)}" target="_blank" style="color:#C2AA7E; font-weight:600; word-break:break-all;">${escapeHtml(data.videoUrl)}</a>`, !data.synopsis);
  }
  if (data.synopsis) {
    videoRows += buildMetaRow(isLt ? "Sinopsis" : "Synopsis", `<span style="color:#9FB09D; line-height:1.55;">${escapeHtml(data.synopsis)}</span>`, true);
  }

  const childrenHtml = `
    <h1 style="margin: 0 0 10px 0; font-family: ${EMAIL_THEME.fontHeading}; font-size: 23px; font-weight: 700; letter-spacing: -0.02em; color: #DDE3D0; line-height: 1.25;">
      „${escapeHtml(filmTitle)}“
    </h1>
    <p style="margin: 0 0 22px 0; font-family: ${EMAIL_THEME.fontBody}; font-size: 14px; color: #9FB09D; line-height: 1.65;">
      ${escapeHtml(t.body)}
    </p>

    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color: #0D1B13; border: 1px solid #234632; border-radius: 4px; margin-bottom: 22px;">
      <tr>
        <td class="section-pad" style="padding: 18px 20px;">
          <p style="margin: 0 0 8px 0; font-family: ${EMAIL_THEME.fontBody}; font-size: 11px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: #7FA67E;">
            ${isLt ? "Kūrybinė komanda ir kontaktai" : "Creative Team & Contacts"}
          </p>
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-bottom: 18px;">
            ${teamRows}
          </table>

          <p style="margin: 0 0 8px 0; font-family: ${EMAIL_THEME.fontBody}; font-size: 11px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: #7FA67E;">
            ${isLt ? "Vaizdo įrašas ir dalyvavimas" : "Video & Attendance"}
          </p>
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
            ${videoRows}
          </table>
        </td>
      </tr>
    </table>

    <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" class="cta-table" style="margin: 4px auto 8px auto;">
      <tr>
        <td align="center" style="border-radius: 4px; background-color: #C2AA7E; border: 1px solid #8C6E49;">
          <a href="${adminUrl}" target="_blank" class="btn-primary" style="display: inline-block; padding: 13px 28px; font-family: ${EMAIL_THEME.fontBody}; font-size: 14px; font-weight: 700; color: #09140E; text-decoration: none; border-radius: 4px;">
            ${escapeHtml(t.ctaText)} &rarr;
          </a>
        </td>
      </tr>
    </table>
  `;

  return buildEmailDocument({
    lang,
    preheader: `${t.preheader} „${filmTitle}“ (${authorName})`,
    statusKey: "adminNotification",
    statusKicker: buildKickerLabel("adminNotification", lang, data, badge),
    isAdminMail: true,
    childrenHtml
  });
}

/**
 * Generates team invitation email.
 * Supports: (lang, data), (data), (templateKey, lang, data), or (templateKey, data)
 */
function generateInviteEmailHtml(p1, p2, p3) {
  const { lang, data } = normalizeParams(p1, p2, p3, "userInvite");
  const texts = emailTexts[lang] || emailTexts.lt;
  const t = texts.userInvite;
  const isLt = lang === "lt";
  const badge = STATUS_BADGES.userInvite;

  const inviteeName = [data.name || "", data.surname || ""].filter(Boolean).join(" ") || (isLt ? "Būsimas komandos narys" : "New Team Member");
  const email = data.email || "-";
  const role = data.role || "moderator";
  const code = data.code || Math.floor(100000 + Math.random() * 900000).toString();
  const token = data.token || "";
  const inviteUrl = data.inviteUrl || `${EMAIL_THEME.adminUrl}?invite_token=${encodeURIComponent(token)}&code=${encodeURIComponent(code)}`;

  const roleLabels = {
    admin: isLt ? "Administratorius (Super Admin)" : "Administrator (Full Access)",
    moderator: isLt ? "Moderatorius (Paraiškos ir turinys)" : "Moderator (Content & Submissions)",
    judge: isLt ? "Žiuri / Teisėjas (Vertinimas)" : "Jury / Judge (Scoring)",
    accountant: isLt ? "Buhalteris / Sąskaitos" : "Accountant / Finance",
    viewer: isLt ? "Žiūrovas (Tik peržiūra)" : "Viewer (Read Only)"
  };
  const roleDisplay = roleLabels[role] || role;

  let metaRows = "";
  metaRows += buildMetaRow(isLt ? "Gavėjas" : "Invitee", `<strong style="color:#DDE3D0;">${escapeHtml(inviteeName)}</strong> (<a href="mailto:${escapeHtml(email)}" style="color:#C2AA7E;">${escapeHtml(email)}</a>)`);
  metaRows += buildMetaRow(isLt ? "Priskirta rolė" : "Assigned Role", `<strong style="color:#7FA67E;">${escapeHtml(roleDisplay)}</strong>`);
  if (data.invitedBy) {
    metaRows += buildMetaRow(isLt ? "Pakvietė" : "Invited By", escapeHtml(data.invitedBy));
  }
  metaRows += buildMetaRow(isLt ? "Galiojimas" : "Valid For", isLt ? "7 dienas nuo išsiuntimo" : "7 days from dispatch", true);

  const childrenHtml = `
    <h1 style="margin: 0 0 12px 0; font-family: ${EMAIL_THEME.fontHeading}; font-size: 24px; font-weight: 700; letter-spacing: -0.02em; color: #DDE3D0; line-height: 1.25;">
      ${t.heading.replace("{{name}}", escapeHtml(inviteeName))}
    </h1>
    <p style="margin: 0 0 20px 0; font-family: ${EMAIL_THEME.fontBody}; font-size: 15px; color: #9FB09D; line-height: 1.65;">
      ${escapeHtml(t.body)}
    </p>

    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color: #09140E; border: 1px solid #C2AA7E; border-radius: 4px; margin-bottom: 20px;">
      <tr>
        <td style="padding: 20px; text-align: center;">
          <p style="margin: 0 0 6px 0; font-family: ${EMAIL_THEME.fontBody}; font-size: 11px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: #7FA67E;">
            ${isLt ? "Patvirtinimo kodas" : "Verification Code"}
          </p>
          <p style="margin: 0 0 8px 0; font-family: ${EMAIL_THEME.fontHeading}; font-variant-numeric: tabular-nums; font-size: 26px; font-weight: 700; letter-spacing: 6px; color: #C2AA7E;">
            ${escapeHtml(code)}
          </p>
          <p style="margin: 0; font-family: ${EMAIL_THEME.fontBody}; font-size: 12px; color: #DDE3D0;">
            ${isLt ? "Įveskite šį kodą arba spauskite aktyvavimo mygtuką žemiau" : "Enter this code or click the activation button below"}
          </p>
        </td>
      </tr>
    </table>

    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color: #0D1B13; border: 1px solid #234632; border-radius: 4px; margin-bottom: 24px;">
      <tr>
        <td class="section-pad" style="padding: 18px 20px;">
          <p style="margin: 0 0 8px 0; font-family: ${EMAIL_THEME.fontBody}; font-size: 11px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: #7FA67E;">
            ${escapeHtml(t.detailsTitle)}
          </p>
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
            ${metaRows}
          </table>
        </td>
      </tr>
    </table>

    <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" class="cta-table" style="margin: 4px auto 18px auto;">
      <tr>
        <td align="center" style="border-radius: 4px; background-color: #C2AA7E; border: 1px solid #8C6E49;">
          <a href="${escapeHtml(inviteUrl)}" target="_blank" class="btn-primary" style="display: inline-block; padding: 13px 28px; font-family: ${EMAIL_THEME.fontBody}; font-size: 14px; font-weight: 700; color: #09140E; text-decoration: none; border-radius: 4px;">
            ${escapeHtml(t.ctaText)} &rarr;
          </a>
        </td>
      </tr>
    </table>

    <p style="margin: 0; font-family: ${EMAIL_THEME.fontBody}; font-size: 12px; color: #9FB09D; line-height: 1.6; text-align: center;">
      ${escapeHtml(t.note)}
    </p>
  `;

  return buildEmailDocument({
    lang,
    preheader: `${t.preheader} (${inviteeName} · ${roleDisplay})`,
    statusKey: "userInvite",
    statusKicker: isLt ? badge.labelLt : badge.labelEn,
    isAdminMail: true,
    childrenHtml
  });
}

/**
 * Generates an email notification for a new dashboard access request.
 */
function generateAccessRequestEmailHtml(p1, p2, p3) {
  const { lang, data } = normalizeParams(p1, p2, p3, "accessRequest");
  const texts = emailTexts[lang] || emailTexts.lt;
  const t = texts.accessRequest;
  const isLt = lang === "lt";
  const badge = STATUS_BADGES.accessRequest;

  const applicantName = data.name || (isLt ? "Pareiškėjas" : "Applicant");
  const email = data.email || "-";
  const reason = data.reason || "-";
  const submittedAt = data.submittedAt || new Date().toLocaleString(isLt ? "lt-LT" : "en-US");
  const adminUrl = data.adminUrl || EMAIL_THEME.adminUrl;

  let metaRows = "";
  metaRows += buildMetaRow(isLt ? "Pareiškėjas" : "Applicant", `<strong style="color:#DDE3D0;">${escapeHtml(applicantName)}</strong>`);
  metaRows += buildMetaRow(isLt ? "El. paštas" : "Email", `<a href="mailto:${escapeHtml(email)}" style="color:#C2AA7E;">${escapeHtml(email)}</a>`);
  metaRows += buildMetaRow(isLt ? "Pateikimo laikas" : "Submitted At", escapeHtml(submittedAt));
  metaRows += buildMetaRow(isLt ? "Nurodyta priežastis" : "Stated Reason", `<span style="color:#DDE3D0;">${escapeHtml(reason)}</span>`, true);

  const childrenHtml = `
    <h1 style="margin: 0 0 12px 0; font-family: ${EMAIL_THEME.fontHeading}; font-size: 24px; font-weight: 700; letter-spacing: -0.02em; color: #DDE3D0; line-height: 1.25;">
      ${escapeHtml(t.heading)}
    </h1>
    <p style="margin: 0 0 22px 0; font-family: ${EMAIL_THEME.fontBody}; font-size: 15px; color: #9FB09D; line-height: 1.65;">
      ${escapeHtml(t.body)}
    </p>

    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color: #0D1B13; border: 1px solid #234632; border-radius: 4px; margin-bottom: 24px;">
      <tr>
        <td class="section-pad" style="padding: 18px 20px;">
          <p style="margin: 0 0 8px 0; font-family: ${EMAIL_THEME.fontBody}; font-size: 11px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: #7FA67E;">
            ${escapeHtml(t.detailsTitle)}
          </p>
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
            ${metaRows}
          </table>
        </td>
      </tr>
    </table>

    <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" class="cta-table" style="margin: 4px auto 18px auto;">
      <tr>
        <td align="center" style="border-radius: 4px; background-color: #C2AA7E; border: 1px solid #8C6E49;">
          <a href="${escapeHtml(adminUrl)}" target="_blank" class="btn-primary" style="display: inline-block; padding: 13px 28px; font-family: ${EMAIL_THEME.fontBody}; font-size: 14px; font-weight: 700; color: #09140E; text-decoration: none; border-radius: 4px;">
            ${escapeHtml(t.ctaText)} &rarr;
          </a>
        </td>
      </tr>
    </table>

    <p style="margin: 0; font-family: ${EMAIL_THEME.fontBody}; font-size: 12px; color: #9FB09D; line-height: 1.6; text-align: center;">
      ${escapeHtml(t.note)}
    </p>
  `;

  return buildEmailDocument({
    lang,
    preheader: `${t.preheader} (${applicantName} · ${email})`,
    statusKey: "accessRequest",
    statusKicker: isLt ? badge.labelLt : badge.labelEn,
    isAdminMail: true,
    childrenHtml
  });
}

/**
 * Generates an email notification confirming that dashboard access has been granted to a user.
 */
function generateAccessGrantedEmailHtml(p1, p2, p3) {
  const { lang, data } = normalizeParams(p1, p2, p3, "accessGranted");
  const texts = emailTexts[lang] || emailTexts.lt;
  const t = texts.accessGranted;
  const isLt = lang === "lt";
  const badge = STATUS_BADGES.accessGranted;

  const userName = data.name || (isLt ? "Vartotojas" : "Team Member");
  const email = data.email || "-";
  const role = data.role || "Administratorius";
  const adminUrl = data.adminUrl || EMAIL_THEME.adminUrl;
  const grantedBy = data.grantedBy || "AISFF Administratorius";

  let metaRows = "";
  metaRows += buildMetaRow(isLt ? "Vartotojas" : "User", `<strong style="color:#DDE3D0;">${escapeHtml(userName)}</strong>`);
  metaRows += buildMetaRow(isLt ? "Paskyros el. paštas" : "Account Email", `<a href="mailto:${escapeHtml(email)}" style="color:#C2AA7E;">${escapeHtml(email)}</a>`);
  metaRows += buildMetaRow(isLt ? "Suteikta rolė" : "Assigned Role", `<strong style="color:#7FA67E;">${escapeHtml(role)}</strong>`);
  metaRows += buildMetaRow(isLt ? "Patvirtino" : "Approved By", escapeHtml(grantedBy), true);

  const childrenHtml = `
    <h1 style="margin: 0 0 12px 0; font-family: ${EMAIL_THEME.fontHeading}; font-size: 24px; font-weight: 700; letter-spacing: -0.02em; color: #DDE3D0; line-height: 1.25;">
      ${t.heading.replace("{{name}}", escapeHtml(userName))}
    </h1>
    <p style="margin: 0 0 22px 0; font-family: ${EMAIL_THEME.fontBody}; font-size: 15px; color: #9FB09D; line-height: 1.65;">
      ${escapeHtml(t.body)}
    </p>

    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color: #0D1B13; border: 1px solid #234632; border-radius: 4px; margin-bottom: 24px;">
      <tr>
        <td class="section-pad" style="padding: 18px 20px;">
          <p style="margin: 0 0 8px 0; font-family: ${EMAIL_THEME.fontBody}; font-size: 11px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: #7FA67E;">
            ${escapeHtml(t.detailsTitle)}
          </p>
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
            ${metaRows}
          </table>
        </td>
      </tr>
    </table>

    <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" class="cta-table" style="margin: 4px auto 18px auto;">
      <tr>
        <td align="center" style="border-radius: 4px; background-color: #C2AA7E; border: 1px solid #8C6E49;">
          <a href="${escapeHtml(adminUrl)}" target="_blank" class="btn-primary" style="display: inline-block; padding: 13px 28px; font-family: ${EMAIL_THEME.fontBody}; font-size: 14px; font-weight: 700; color: #09140E; text-decoration: none; border-radius: 4px;">
            ${escapeHtml(t.ctaText)} &rarr;
          </a>
        </td>
      </tr>
    </table>

    <p style="margin: 0; font-family: ${EMAIL_THEME.fontBody}; font-size: 12px; color: #9FB09D; line-height: 1.6; text-align: center;">
      ${escapeHtml(t.note)}
    </p>
  `;

  return buildEmailDocument({
    lang,
    preheader: `${t.preheader} (${userName})`,
    statusKey: "accessGranted",
    statusKicker: isLt ? badge.labelLt : badge.labelEn,
    isAdminMail: true,
    childrenHtml
  });
}

/**
 * Returns the localized email subject line for any given template key.
 */
function getEmailSubject(p1, p2, p3) {
  const { templateKey, lang, data } = normalizeParams(p1, p2, p3, "submissionReceived");
  const texts = emailTexts[lang] || emailTexts.lt;
  const t = texts[templateKey] || texts.submissionReceived;

  if (t && t.sub) {
    if (data && data.filmTitle) {
      if (templateKey === "winner" && data.awardTitle) {
        return `${t.sub}: „${data.filmTitle}“ (${data.awardTitle})`;
      }
      return `${t.sub}: „${data.filmTitle}“`;
    }
    return t.sub;
  }
  return lang === "en" ? "AISFF 2027 Notification" : "AISFF 2027 Pranešimas";
}

/**
 * Builds a complete plain-text representation of all submitted film & author details.
 */
function generateSubmissionPlainText(p1, p2, p3) {
  const { templateKey, lang, data } = normalizeParams(p1, p2, p3, "submissionReceived");
  const isLt = lang === "lt";
  const directorName = data.directorName || [data.directorFirstName, data.directorLastName].filter(Boolean).join(" ") || data.name || "-";
  const texts = emailTexts[lang] || emailTexts.lt;
  const t = texts[templateKey] || texts.submissionReceived;
  const responseTime = data.responseTimeText || (isLt ? "per 5 darbo dienas" : "within 5 business days");
  const eventTimeDisplay = data.eventTime || data.eventDate || (isLt ? EMAIL_THEME.eventDateLt : EMAIL_THEME.eventDateEn);

  if (templateKey === "broadcastReminder") {
    const streamUrl = data.liveStreamUrl || data.streamLink || (data.liveToken ? `${EMAIL_THEME.liveStreamUrl}?t=${encodeURIComponent(data.liveToken)}` : EMAIL_THEME.liveStreamUrl);
    const votingUrl = `${EMAIL_THEME.siteUrl}voting.html`;
    return [
      isLt ? "AISFF | Priminimas apie tiesioginę transliaciją" : "AISFF | Festival Live Broadcast Reminder",
      "================================================================",
      isLt ? `Sveiki, ${directorName}` : `Hello, ${directorName}`,
      "",
      t.body.replace("{{eventTime}}", eventTimeDisplay),
      "",
      `${isLt ? "Renginio laikas" : "Event time"}: ${eventTimeDisplay}`,
      data.liveToken ? `${isLt ? "Transliacijos kodas" : "Broadcast code"}: ${data.liveToken}` : null,
      `${isLt ? "Tiesioginė transliacija" : "Direct stream link"}: ${streamUrl}`,
      `${isLt ? "Žiūrovų balsavimas" : "Audience voting"}: ${isLt ? `atidarykite ${votingUrl} ir balsuokite savo kategorijoje (1 balsas iš įrenginio).` : `open ${votingUrl} and cast one vote per device in your category.`}`,
      data.customMessage ? `${isLt ? "Pastaba" : "Note"}: ${data.customMessage}` : null,
      "",
      `${isLt ? "Pagalba" : "Help contact"}: ${EMAIL_THEME.contactEmail}`
    ].filter(Boolean).join("\n");
  }

  if (templateKey === "userInvite") {
    const invitee = [data.name || "", data.surname || ""].filter(Boolean).join(" ") || directorName;
    const inviteUrl = data.inviteUrl || `${EMAIL_THEME.adminUrl}?invite_token=${encodeURIComponent(data.token || "")}&code=${encodeURIComponent(data.code || "")}`;
    return [
      t.sub,
      "================================================================",
      t.heading.replace("{{name}}", invitee),
      "",
      t.body,
      "",
      `${isLt ? "El. paštas" : "Email"}: ${data.email || "-"}`,
      `${isLt ? "Rolė" : "Role"}: ${data.role || "moderator"}`,
      data.code ? `${isLt ? "Patvirtinimo kodas" : "Verification code"}: ${data.code}` : null,
      `${isLt ? "Aktyvavimo nuoroda" : "Activation link"}: ${inviteUrl}`,
      "",
      `AISFF · ${EMAIL_THEME.contactEmail}`
    ].filter(Boolean).join("\n");
  }

  if (templateKey === "accessRequest") {
    return [
      t.sub,
      "================================================================",
      t.heading,
      "",
      t.body,
      "",
      `${isLt ? "Pareiškėjas" : "Applicant"}: ${data.name || "-"}`,
      `${isLt ? "El. paštas" : "Email"}: ${data.email || "-"}`,
      `${isLt ? "Priežastis" : "Reason"}: ${data.reason || "-"}`,
      `${isLt ? "Portalas" : "Admin portal"}: ${data.adminUrl || EMAIL_THEME.adminUrl}`,
      "",
      `AISFF · ${EMAIL_THEME.contactEmail}`
    ].filter(Boolean).join("\n");
  }

  if (templateKey === "accessGranted") {
    return [
      t.sub,
      "================================================================",
      t.heading.replace("{{name}}", directorName),
      "",
      t.body,
      "",
      `${isLt ? "Paskyros el. paštas" : "Account email"}: ${data.email || "-"}`,
      `${isLt ? "Rolė" : "Assigned role"}: ${data.role || "-"}`,
      `${isLt ? "Prisijungimas" : "Sign in"}: ${data.adminUrl || EMAIL_THEME.adminUrl}`,
      "",
      `AISFF · ${EMAIL_THEME.contactEmail}`
    ].filter(Boolean).join("\n");
  }

  if (["accepted", "semiFinalist", "finalist", "winner", "rejected", "eventReminder"].includes(templateKey)) {
    const defaultHomeUrl = isLt ? `${EMAIL_THEME.siteUrl}lt/` : `${EMAIL_THEME.siteUrl}en/`;
    const actionUrl = data.ctaUrl || data.liveStreamUrl || data.streamLink || defaultHomeUrl;
    return [
      getEmailSubject(templateKey, lang, data),
      "================================================================",
      t.heading.replace("{{name}}", directorName),
      "",
      t.body.replace("{{responseTime}}", responseTime).replace("{{eventTime}}", eventTimeDisplay),
      "",
      data.filmTitle ? `${isLt ? "Filmas" : "Film"}: „${data.filmTitle}“` : null,
      data.category ? `${isLt ? "Kategorija" : "Category"}: ${data.category}` : null,
      data.awardTitle ? `${isLt ? "Apdovanojimas" : "Award"}: ${data.awardTitle}` : null,
      data.juryPlace ? `${isLt ? "Komisijos vieta" : "Jury Ranking"}: ${data.juryPlace}` : null,
      data.customMessage ? `${isLt ? "Komisijos pastaba" : "Committee Note"}: ${data.customMessage}` : null,
      "",
      `${isLt ? "Ceremonija" : "Ceremony"}: ${isLt ? `${EMAIL_THEME.eventDateLt} · ${EMAIL_THEME.venueLt}` : `${EMAIL_THEME.eventDateEn} · ${EMAIL_THEME.venueEn}`}`,
      `${isLt ? "Nuoroda" : "Link"}: ${actionUrl}`,
      `AISFF · www.azuolynasfilmfestival.lt · ${EMAIL_THEME.contactEmail}`
    ].filter(Boolean).join("\n");
  }

  const cameraName = data.cameraOperatorName || [data.cameraOperatorFirstName, data.cameraOperatorLastName].filter(Boolean).join(" ") || "-";
  const ideaName = data.ideaAuthorName || [data.ideaAuthorFirstName, data.ideaAuthorLastName].filter(Boolean).join(" ") || "-";
  const writerName = data.screenwriterName || [data.screenwriterFirstName, data.screenwriterLastName].filter(Boolean).join(" ") || "-";
  const sizeMb = data.videoSizeBytes ? `${(Number(data.videoSizeBytes) / (1024 * 1024)).toFixed(2)} MB` : "-";
  const isAdmin = templateKey === "adminNotification";

  const lines = [
    isLt
      ? (isAdmin ? "AISFF 2027 | Nauja dalyvio paraiška („Mano pašaukimas“)" : "AISFF 2027 | Filmo paraiška gauta („Mano pašaukimas“)")
      : (isAdmin ? "AISFF 2027 | New Film Submission Dossier (MY PURPOSE)" : "AISFF 2027 | Film Submission Received (MY PURPOSE)"),
    "================================================================",
    `${isLt ? "Paraiškos ID" : "Submission ID"}: ${data.id || "-"}`,
    `${isLt ? "Pateikimo data" : "Submitted At"}: ${data.submittedAt || new Date().toISOString()}`,
    `${isLt ? "Kalba" : "Language"}: ${lang.toUpperCase()}`,
    `${isLt ? "Atsakymo terminas" : "Expected Response Time"}: ${responseTime}`,
    "",
    isLt ? "--- FILMO DUOMENYS ---" : "--- FILM DETAILS ---",
    `${isLt ? "Filmo pavadinimas" : "Film Title"}: ${data.filmTitle || "-"}`,
    data.awardTitle ? `${isLt ? "Apdovanojimas / Nominacija" : "Award / Nomination"}: ${data.awardTitle}` : null,
    data.juryPlace ? `${isLt ? "Komisijos vieta" : "Jury Ranking"}: ${data.juryPlace}` : null,
    `${isLt ? "Kategorija" : "Category"}: ${data.category || "-"}`,
    `${isLt ? "Amžius" : "Age"}: ${data.age || "-"}`,
    `${isLt ? "Šalis ir miestas" : "Location"}: ${data.location || data.countryCity || "-"}`,
    `${isLt ? "Mokykla / Studija" : "Institution"}: ${data.institution || "-"}`,
    `${isLt ? "Filmavimo įranga" : "Filming Device"}: ${data.deviceModel || "-"}`,
    `${isLt ? "Sinopsis" : "Synopsis"}: ${data.synopsis || "-"}`,
    "",
    isLt ? "--- AUTORIAI IR KŪRYBINĖ KOMANDA ---" : "--- AUTHORS & CREATIVE TEAM ---",
    `${isLt ? "Režisierius / Autorius" : "Director / Author"}: ${directorName}${data.directorFirstName ? ` (Vardas: ${data.directorFirstName}, Pavardė: ${data.directorLastName || ""})` : ""}`,
    `${isLt ? "Operatorius" : "Camera Operator"}: ${cameraName}`,
    `${isLt ? "Idėjos autorius" : "Author of the Idea"}: ${ideaName}`,
    `${isLt ? "Scenarijaus autorius" : "Screenwriter"}: ${writerName}`,
    `${isLt ? "El. paštas" : "Email"}: ${data.email || "-"}`,
    "",
    isLt ? "--- VAIZDO ĮRAŠO DUOMENYS ---" : "--- VIDEO DETAILS ---",
    `${isLt ? "Šaltinis" : "Source Type"}: ${data.videoSourceType === "link" ? (isLt ? "Vaizdo nuoroda" : "Video Link") : (isLt ? "Įkeltas failas" : "Uploaded File")}`,
    `${isLt ? "Failo pavadinimas" : "File Name"}: ${data.videoFileName || "-"}`,
    `${isLt ? "Trukmė" : "Duration"}: ${data.videoDurationSeconds ? `${data.videoDurationSeconds} s` : "-"}`,
    `${isLt ? "Dydis" : "File Size"}: ${sizeMb}`,
    `${isLt ? "Raiška" : "Resolution"}: ${data.videoResolution || "-"}`,
    `${isLt ? "Nuoroda / URL" : "Video URL"}: ${data.videoUrl || "-"}`,
    isAdmin && data.storagePath ? `${isLt ? "Saugyklos kelias" : "Storage Path"}: ${data.storagePath}` : null,
    "",
    isLt ? "--- DALYVAVIMAS IR VIETA ---" : "--- CEREMONY & VENUE ---",
    `${isLt ? "Dalyvavimas (RSVP)" : "Attendance"}: ${data.attendanceType === "remote" ? (isLt ? "Nuotolinis stebėtojas" : "Remote participant") : (isLt ? "Dalyvaus gyvai" : "Attending in person")}`,
    `${isLt ? "Data ir vieta" : "Date & Venue"}: ${isLt ? `2027 m. balandžio 27 d. · ${EMAIL_THEME.venueLt}` : `April 27, 2027 · ${EMAIL_THEME.venueEn}`}`,
    data.liveToken ? `${isLt ? "Transliacijos žetonas" : "Live Stream Token"}: ${data.liveToken}` : null,
    data.liveStreamUrl ? `${isLt ? "Transliacijos nuoroda" : "Live Stream URL"}: ${data.liveStreamUrl}` : null,
    "",
    "AISFF · www.azuolynasfilmfestival.lt · azuolynasfilmfestival@gmail.com"
  ].filter(Boolean);

  return lines.join("\n");
}

// Global browser and runtime scope compatibility
if (typeof window !== "undefined") {
  window.emailTexts = emailTexts;
  window.generateEmailHtml = generateEmailHtml;
  window.getEmailSubject = getEmailSubject;
  window.generateAdminNotificationHtml = generateAdminNotificationHtml;
  window.generateInviteEmailHtml = generateInviteEmailHtml;
  window.generateAccessRequestEmailHtml = generateAccessRequestEmailHtml;
  window.generateAccessGrantedEmailHtml = generateAccessGrantedEmailHtml;
  window.generateSubmissionPlainText = generateSubmissionPlainText;
}
if (typeof globalThis !== "undefined") {
  globalThis.emailTexts = emailTexts;
  globalThis.generateEmailHtml = generateEmailHtml;
  globalThis.getEmailSubject = getEmailSubject;
  globalThis.generateAdminNotificationHtml = generateAdminNotificationHtml;
  globalThis.generateInviteEmailHtml = generateInviteEmailHtml;
  globalThis.generateAccessRequestEmailHtml = generateAccessRequestEmailHtml;
  globalThis.generateAccessGrantedEmailHtml = generateAccessGrantedEmailHtml;
  globalThis.generateSubmissionPlainText = generateSubmissionPlainText;
}

// Node / CommonJS module export compatibility (for backend/tests)
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    emailTexts,
    generateEmailHtml,
    getEmailSubject,
    generateAdminNotificationHtml,
    generateInviteEmailHtml,
    generateAccessRequestEmailHtml,
    generateAccessGrantedEmailHtml,
    generateSubmissionPlainText
  };
}
