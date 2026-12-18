/**
 * content-public.js
 * Public website loader & dynamic hydrator backed primarily by Firestore `content` collection,
 * with clean fallbacks to `editions`, `settings/festival`, and `data/editions.json`.
 */
(function (global) {
  "use strict";

  var DEFAULT_HERO = "https://i.postimg.cc/vmKKp6m6/ceremonija-2026-03-6612.jpg";
  var COVER_2026 = "https://i.postimg.cc/vmKKp6m6/ceremonija-2026-03-6612.jpg";
  var DEFAULT_PRIZES_PHOTO = "https://i.postimg.cc/25ttPB5q/laureatai-2026-04-30-01.jpg";

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeUrl(raw, fallback) {
    var val = String(raw || "").trim();
    if (!val) return fallback || "";
    if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,/i.test(val)) return val;
    if (/^https?:\/\//i.test(val) || val.charAt(0) === "/" || val.indexOf("./") === 0 || val.indexOf("../") === 0) {
      return val;
    }
    return fallback || "";
  }

  function sanitizeEditorialStory(raw) {
    var escaped = String(raw || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
    return escaped
      .replace(/&lt;(\/?(b|strong|i|em|blockquote|u))&gt;/gi, "<$1>")
      .split(/\n{2,}/)
      .map(function (p) {
        return '<p style="margin:0 0 12px 0;">' + p.replace(/\n/g, "<br>") + "</p>";
      })
      .join("");
  }

  function filterVisiblePhotos(list) {
    if (!Array.isArray(list)) return [];
    return list.filter(function (p) {
      return p && p.url && p.hidden !== true && String(p.url).indexOf("firebasestorage.app/o/IMG_") === -1;
    });
  }

  function isLegacyOutdated2026(ed) {
    if (!ed) return false;
    var hero = String(ed.heroImage || "");
    var dt = String(ed.date || "");
    var dtEn = String(ed.dateEn || "");
    var updated = String(ed.updatedAt || "");
    return (
      (!updated || updated < "2026-11-23T09:00:00.000Z") &&
      (!hero || hero.indexOf("firebasestorage.app/o/IMG_") !== -1 || dt.indexOf("balandžio 17") !== -1 || dtEn.indexOf("April 17") !== -1)
    );
  }

  function isInLangSubdir() {
    if (typeof location === "undefined") return true;
    return /\/(lt|en)\//.test(location.pathname || "");
  }

  function resolveEditionUrl(year, lang, ed) {
    var yr = String(year || (ed && ed.year) || "2027").trim();
    var targetLang = lang === "en" ? "en" : "lt";
    var inSubdir = isInLangSubdir();
    var prefix = inSubdir ? "" : targetLang + "/";
    if (yr === "2027" || yr === "2026" || yr === "2025" || yr === "2022") {
      return prefix + "azuolynas-fest-" + yr + ".html";
    }
    return prefix + "index.html#editions";
  }

  function applyDynamicSeo(doc, lang) {
    if (!doc || typeof document === "undefined") return;
    var isEn = lang === "en";
    var title = (isEn ? doc.seoTitleEn || doc.seoTitle : doc.seoTitle || doc.seoTitleEn) || "";
    var desc = (isEn ? doc.seoDescriptionEn || doc.seoDescription : doc.seoDescription || doc.seoDescriptionEn) || "";
    if (title && String(title).trim()) {
      document.title = String(title).trim();
      var ogTitle = document.querySelector('meta[property="og:title"]');
      var twTitle = document.querySelector('meta[name="twitter:title"]');
      if (ogTitle) ogTitle.setAttribute("content", String(title).trim());
      if (twTitle) twTitle.setAttribute("content", String(title).trim());
    }
    if (desc && String(desc).trim()) {
      var metaDesc = document.querySelector('meta[name="description"]');
      var ogDesc = document.querySelector('meta[property="og:description"]');
      var twDesc = document.querySelector('meta[name="twitter:description"]');
      if (metaDesc) metaDesc.setAttribute("content", String(desc).trim());
      if (ogDesc) ogDesc.setAttribute("content", String(desc).trim());
      if (twDesc) twDesc.setAttribute("content", String(desc).trim());
    }
  }

  function setTextIfChanged(el, nextText) {
    if (!el) return;
    var val = String(nextText == null ? "" : nextText);
    if (el.textContent !== val) el.textContent = val;
  }

  function setHtmlIfChanged(el, nextHtml) {
    if (!el) return;
    var val = String(nextHtml == null ? "" : nextHtml);
    if (el.innerHTML !== val) el.innerHTML = val;
  }

  function renderPublicJuryMembers(members, lang) {
    if (typeof document === "undefined") return;
    var section = document.getElementById("jurySection");
    var grid = document.getElementById("juryMembersGrid");
    if (!section || !grid) return;

    var visible = (Array.isArray(members) ? members : [])
      .filter(function (m) {
        return m && m.showOnSite === true && String(m.name || "").trim();
      })
      .sort(function (a, b) {
        var oa = Number.isFinite(Number(a.order)) ? Number(a.order) : 99;
        var ob = Number.isFinite(Number(b.order)) ? Number(b.order) : 99;
        if (oa !== ob) return oa - ob;
        return String(a.name || "").localeCompare(String(b.name || ""), lang === "en" ? "en" : "lt");
      });

    if (visible.length === 0) {
      section.classList.add("d-none");
      setHtmlIfChanged(grid, "");
      return;
    }

    var isEn = lang === "en";
    var html = visible
      .map(function (m) {
        var name = escapeHtml(m.name || "");
        var role = escapeHtml((isEn ? m.roleEn || m.role : m.role || m.roleEn) || "");
        var orgParts = [m.organization, m.country].filter(Boolean).map(escapeHtml);
        var orgLine = orgParts.join(" · ");
        var bio = escapeHtml((isEn ? m.bioEn || m.bio : m.bio || m.bioEn) || "");
        var photo = safeUrl(m.photoUrl, "");
        var initials = escapeHtml(
          String(m.name || "J")
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map(function (part) {
              return part.charAt(0).toUpperCase();
            })
            .join("") || "J"
        );

        var avatar = photo
          ? '<img src="' + escapeHtml(photo) + '" alt="' + name + '" class="jury-card-avatar" width="88" height="88" loading="lazy" decoding="async">'
          : '<div class="jury-card-monogram" aria-hidden="true">' + initials + "</div>";

        return (
          '<article class="jury-member-card">' +
          '<div class="jury-card-top">' +
          avatar +
          '<div class="jury-card-identity">' +
          '<h3 class="jury-card-name">' +
          name +
          "</h3>" +
          (role ? '<div class="jury-card-role">' + role + "</div>" : "") +
          (orgLine ? '<div class="jury-card-org">' + orgLine + "</div>" : "") +
          "</div>" +
          "</div>" +
          (bio ? '<p class="jury-card-bio">' + bio + "</p>" : "") +
          "</article>"
        );
      })
      .join("");

    setHtmlIfChanged(grid, html);
    section.classList.remove("d-none");
  }

  function updateHeaderEditionNav(catalogMap, lang, activeYear) {
    if (typeof document === "undefined" || !catalogMap) return;
    var nav = document.querySelector("header .header-edition-nav");
    if (!nav) return;

    var years = Object.keys(catalogMap)
      .filter(function (k) {
        if (k === "home" || k.indexOf("_") !== -1) return false;
        var item = catalogMap[k] || {};
        var n = Number(k);
        if (n >= 2026 || n === 2025 || n === 2022) return true;
        return item._fromContentDoc === true && item.status !== "archived";
      })
      .sort(function (a, b) {
        return Number(b) - Number(a);
      });

    if (years.length === 0) return;

    var nextNavHtml = years
      .map(function (yr) {
        var href = resolveEditionUrl(yr, lang, catalogMap[yr]);
        var isActive = String(activeYear || "") === String(yr);
        return (
          '<a href="' +
          escapeHtml(href) +
          '" class="header-edition-link' +
          (isActive ? " active" : "") +
          '">' +
          escapeHtml(yr) +
          "</a>"
        );
      })
      .join("");
    setHtmlIfChanged(nav, nextNavHtml);
  }

  function sanitizeVideoUrl(raw) {
    var val = String(raw || "").trim();
    if (!val) return "";
    if (/youtube\.com\/watch\?v=INGtv\b|listType=search/i.test(val)) return "";
    return val;
  }

  function normalizeEditionForLang(doc, lang) {
    if (!doc) return doc;
    var yr = String(doc.year || doc.id || "").trim();
    var rich2026StoryLt =
      "2026 m. balandžio 30 d. Kauno tarptautinėje gimnazijoje (Vytauto pr. 50, Kaunas) vyko šeštasis tarptautinis mokinių kino festivalis „Ąžuolynas“. Tema – „What If“.\n\nKonkurse dalyvavo mokiniai iš Europos, Azijos, Šiaurės Amerikos ir Afrikos. Filmus vertino komisija iš Italijos, Serbų Respublikos ir Lietuvos. Pasak direktoriaus pavaduotojos ugdymui, atliekančios direktoriaus funkcijas, Marijos Daunorienės, dalyvių geografija išsiplėtė iki keturių žemynų.";
    var rich2026StoryEn =
      "On April 30, 2026, Kaunas International Gymnasium (Vytauto pr. 50, Kaunas) hosted the sixth Ąžuolynas International Students Film Festival. Theme: 'What If'.\n\nStudents from Europe, Asia, North America, and Africa took part in the competition. Films were evaluated by a jury from Italy, Republika Srpska, and Lithuania. According to Deputy Director for Education acting as Director Marija Daunorienė, participation expanded across four continents.";

    if (yr === "2026" && isLegacyOutdated2026(doc)) {
      return {
        id: "2026",
        year: "2026",
        title: "FEST 2026",
        titleEn: "FEST 2026",
        date: "2026 m. balandžio 30 d.",
        dateEn: "April 30, 2026",
        subtitle: "Tema: „What If“",
        subtitleEn: "Theme: 'What If'",
        story: rich2026StoryLt,
        storyEn: rich2026StoryEn,
        heroImage: COVER_2026,
        videoUrl: sanitizeVideoUrl(doc.videoUrl),
        photos: filterVisiblePhotos(doc.photos)
      };
    }
    var rawHero = String(doc.heroImage || "");
    var cleanHero = rawHero.indexOf("firebasestorage.app/o/IMG_") !== -1 ? "" : rawHero;
    var out = {
      ...doc,
      year: yr || doc.year,
      videoUrl: sanitizeVideoUrl(doc.videoUrl),
      heroImage: safeUrl(cleanHero, yr === "2026" ? COVER_2026 : DEFAULT_HERO),
      photos: filterVisiblePhotos(doc.photos)
    };
    if (Array.isArray(doc.archivePhotos)) {
      out.archivePhotos = filterVisiblePhotos(doc.archivePhotos);
    }
    if (yr === "2026") {
      if (!out.story || String(out.story).trim().length < 60) out.story = rich2026StoryLt;
      if (!out.storyEn || String(out.storyEn).trim().length < 60) out.storyEn = rich2026StoryEn;
    }
    if (lang === "lt") {
      if (typeof out.subtitle === "string") {
        out.subtitle = out.subtitle.replace(/\s*\((?:angl\.\s*)?MY PURPOSE\)/gi, "").trim();
      }
      if (typeof out.story === "string") {
        out.story = out.story.replace(/\s*\((?:angl\.\s*)?MY PURPOSE\)/gi, "");
      }
    }
    return out;
  }

  function attachPublicContentSync(opts) {
    var lang = (opts && opts.lang) === "en" ? "en" : "lt";
    var targetYear = opts && opts.year ? String(opts.year) : "";
    var onHomeContent = opts && typeof opts.onHomeContent === "function" ? opts.onHomeContent : null;
    var onEditionDoc = opts && typeof opts.onEditionDoc === "function" ? opts.onEditionDoc : null;
    var onCatalog = opts && typeof opts.onCatalog === "function" ? opts.onCatalog : null;

    var catalog = {};
    var hasFirestoreContent = false;

    function emitCatalog() {
      updateHeaderEditionNav(catalog, lang, targetYear);
      if (onCatalog) {
        var list = Object.keys(catalog)
          .filter(function (k) {
            return k !== "home" && k.indexOf("_") === -1;
          })
          .map(function (k) {
            return normalizeEditionForLang(catalog[k], lang);
          })
          .sort(function (a, b) {
            return Number(b.year || 0) - Number(a.year || 0);
          });
        if (list.length > 0) onCatalog(list);
      }
    }

    function absorbContentDoc(id, data, fromContentCollection) {
      if (!data || typeof data !== "object") return;
      var key = String(id || data.year || "").trim();
      if (!key || key.indexOf("_") !== -1) return;

      if (key === "home") {
        var homePrize = String(data.prizesPhotoUrl || "");
        var cleanPrize = homePrize && homePrize.indexOf("firebasestorage.app/o/IMG_") === -1 ? homePrize : DEFAULT_PRIZES_PHOTO;
        catalog.home = {
          ...data,
          id: "home",
          heroImage: safeUrl(String(data.heroImage || "").indexOf("firebasestorage.app/o/IMG_") !== -1 ? "" : data.heroImage, DEFAULT_HERO),
          prizesPhotoUrl: cleanPrize,
          photos: filterVisiblePhotos(data.photos),
          archivePhotos: Array.isArray(data.archivePhotos) ? filterVisiblePhotos(data.archivePhotos) : undefined,
          _fromContentDoc: !!fromContentCollection
        };
        if (onHomeContent) onHomeContent(catalog.home);
        if (!targetYear) applyDynamicSeo(catalog.home, lang);
        return;
      }

      var existing = catalog[key];
      if (!fromContentCollection && existing && existing._fromContentDoc) {
        return;
      }

      var merged = {
        ...(existing || {}),
        ...data,
        id: key,
        year: key,
        _fromContentDoc: fromContentCollection || (existing && existing._fromContentDoc) || false
      };
      catalog[key] = merged;

      if (targetYear && key === targetYear) {
        var norm = normalizeEditionForLang(merged, lang);
        if (onEditionDoc) onEditionDoc(norm);
        applyDynamicSeo(norm, lang);
      }
    }

    var FIRESTORE_REST_BASE =
      "https://firestore.googleapis.com/v1/projects/filmfest-509606/databases/ai-studio-azuolynasinterna-cd7ce36e-5213-4751-8aa0-a7141d397a83/documents";

    function decodeRestValue(val) {
      if (!val || typeof val !== "object") return null;
      if ("stringValue" in val) return val.stringValue;
      if ("booleanValue" in val) return Boolean(val.booleanValue);
      if ("integerValue" in val) return Number(val.integerValue);
      if ("doubleValue" in val) return Number(val.doubleValue);
      if ("timestampValue" in val) return val.timestampValue;
      if ("nullValue" in val) return null;
      if (val.arrayValue) {
        var arr = Array.isArray(val.arrayValue.values) ? val.arrayValue.values : [];
        return arr.map(decodeRestValue);
      }
      if (val.mapValue) {
        return decodeRestFields(val.mapValue.fields || {});
      }
      return null;
    }

    function decodeRestFields(fields) {
      var out = {};
      if (!fields || typeof fields !== "object") return out;
      Object.keys(fields).forEach(function (k) {
        out[k] = decodeRestValue(fields[k]);
      });
      return out;
    }

    function fetchImmediateRestContent() {
      if (typeof fetch !== "function") return;
      var runFetch = function (appCheckToken) {
        var headers = {};
        if (appCheckToken) headers["X-Firebase-AppCheck"] = appCheckToken;
        fetch(FIRESTORE_REST_BASE + "/content?pageSize=50", { headers: headers })
          .then(function (r) {
            return r && r.ok ? r.json() : null;
          })
          .then(function (payload) {
            if (!payload || !Array.isArray(payload.documents) || payload.documents.length === 0) return;
            hasFirestoreContent = true;
            for (var i = 0; i < payload.documents.length; i++) {
              var doc = payload.documents[i];
              var nameParts = String(doc.name || "").split("/");
              var docId = nameParts[nameParts.length - 1];
              var decoded = decodeRestFields(doc.fields || {});
              absorbContentDoc(docId, decoded, true);
            }
            emitCatalog();
          })
          .catch(function () {});

          if (opts && typeof opts.onSettings === "function") {
          fetch(FIRESTORE_REST_BASE + "/settings/festival", { headers: headers })
            .then(function (r) {
              return r && r.ok ? r.json() : null;
            })
            .then(function (doc) {
              if (doc && doc.fields) {
                opts.onSettings(decodeRestFields(doc.fields));
              }
            })
            .catch(function () {});
        }

        if (typeof document !== "undefined" && document.getElementById("jurySection")) {
          fetch(FIRESTORE_REST_BASE + "/jury_members?pageSize=50", { headers: headers })
            .then(function (r) {
              return r && r.ok ? r.json() : null;
            })
            .then(function (payload) {
              if (!payload || !Array.isArray(payload.documents)) return;
              var list = payload.documents.map(function (doc) {
                var parts = String(doc.name || "").split("/");
                var docId = parts[parts.length - 1];
                return { id: docId, ...decodeRestFields(doc.fields || {}) };
              });
              renderPublicJuryMembers(list, lang);
              if (opts && typeof opts.onJuryMembers === "function") opts.onJuryMembers(list);
            })
            .catch(function () {});
        }
      };

      if (global.FestivalFirebasePublic && typeof global.FestivalFirebasePublic.getAppCheckToken === "function") {
        var settled = false;
        var timer = setTimeout(function () {
          if (!settled) {
            settled = true;
            runFetch("");
          }
        }, 350);
        Promise.resolve(global.FestivalFirebasePublic.getAppCheckToken(false))
          .then(function (tok) {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              runFetch(tok || "");
            }
          })
          .catch(function () {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              runFetch("");
            }
          });
      } else {
        runFetch("");
      }
    }

    // 1. Immediate Firestore REST hydration + JSON baseline fallback
    fetchImmediateRestContent();
    var jsonRel = isInLangSubdir() ? "../data/editions.json" : "data/editions.json";
    if (typeof fetch === "function") {
      fetch(jsonRel)
        .then(function (r) {
          return r && r.ok && (r.headers.get("content-type") || "").indexOf("application/json") !== -1 ? r.json() : null;
        })
        .then(function (payload) {
          if (hasFirestoreContent || !payload || !Array.isArray(payload.editions)) return;
          for (var i = 0; i < payload.editions.length; i++) {
            var ed = payload.editions[i];
            absorbContentDoc(ed.year || ed.id, ed, false);
          }
          emitCatalog();
        })
        .catch(function () {});
    }

    // 2. Attach Firestore listeners (content primary, editions non-destructive fallback, jury_members)
    function connectDb(activeDb) {
      if (!activeDb || typeof activeDb.collection !== "function") return;

      var contentCol = activeDb.collection("content");
      var contentQuery = typeof contentCol.limit === "function" ? contentCol.limit(20) : contentCol;
      contentQuery.onSnapshot(
        function (snapshot) {
          hasFirestoreContent = true;
          snapshot.forEach(function (doc) {
            absorbContentDoc(doc.id, doc.data(), true);
          });
          emitCatalog();
        },
        function () {}
      );

      var editionsCol = activeDb.collection("editions");
      var editionsQuery = typeof editionsCol.limit === "function" ? editionsCol.limit(20) : editionsCol;
      if (typeof editionsQuery.get === "function") {
        editionsQuery
          .get()
          .then(function (snapshot) {
            if (!snapshot) return;
            snapshot.forEach(function (doc) {
              absorbContentDoc(doc.id, doc.data(), false);
            });
            emitCatalog();
          })
          .catch(function () {});
      }

      if (typeof document !== "undefined" && document.getElementById("jurySection")) {
        var juryQuery = activeDb.collection("jury_members");
        if (typeof juryQuery.where === "function") {
          juryQuery = juryQuery.where("showOnSite", "==", true);
        }
        if (typeof juryQuery.orderBy === "function") {
          juryQuery = juryQuery.orderBy("order", "asc");
        }
        if (typeof juryQuery.limit === "function") {
          juryQuery = juryQuery.limit(50);
        }
        juryQuery.onSnapshot(
          function (snapshot) {
            var list = [];
            snapshot.forEach(function (doc) {
              list.push({ id: doc.id, ...doc.data() });
            });
            renderPublicJuryMembers(list, lang);
            if (opts && typeof opts.onJuryMembers === "function") opts.onJuryMembers(list);
          },
          function () {}
        );
      }
    }

    if (typeof global.db !== "undefined" && global.db) {
      connectDb(global.db);
    } else if (global.FestivalFirebasePublic && typeof global.FestivalFirebasePublic.onReady === "function") {
      global.FestivalFirebasePublic.onReady(connectDb);
    }
  }

  global.FestivalContentPublic = {
    safeUrl: safeUrl,
    escapeHtml: escapeHtml,
    filterVisiblePhotos: filterVisiblePhotos,
    setTextIfChanged: setTextIfChanged,
    setHtmlIfChanged: setHtmlIfChanged,
    renderPublicJuryMembers: renderPublicJuryMembers,
    sanitizeEditorialStory: sanitizeEditorialStory,
    resolveEditionUrl: resolveEditionUrl,
    updateHeaderEditionNav: updateHeaderEditionNav,
    applyDynamicSeo: applyDynamicSeo,
    attachPublicContentSync: attachPublicContentSync
  };
})(typeof window !== "undefined" ? window : globalThis);
