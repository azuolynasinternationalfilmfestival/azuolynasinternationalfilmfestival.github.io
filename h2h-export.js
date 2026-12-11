/**
 * Ąžuolynas Film Festival - Broadcast Graphics & H2H Graphic Exporter
 * Generates JSON, CSV, OBS Lower-Third HTML, and full standalone Ceremony Presentation HTML.
 */
(function (window) {
  function resolveDirectorName(item) {
    if (!item) return "";
    const full = [item.directorFirstName, item.directorLastName]
      .filter((v) => typeof v === "string" && v.trim())
      .join(" ")
      .trim();
    return full || item.director || item.directorName || item.author || item.name || "";
  }

  function escapeHtml(str) {
    if (str === undefined || str === null) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function sanitizeHex(val, fallback) {
    if (typeof val !== "string") return fallback;
    const t = val.trim();
    return /^#[0-9a-fA-F]{6}$/.test(t) ? t.toUpperCase() : fallback;
  }

  function safeUrl(raw) {
    if (!raw) return "";
    const t = String(raw).trim();
    if (/^https:\/\//i.test(t) || /^assets\//i.test(t) || /^public\//i.test(t)) {
      return t;
    }
    return "";
  }

  function serializeForInlineScript(value) {
    return JSON.stringify(value)
      .replace(/</g, "\\u003c")
      .replace(/>/g, "\\u003e")
      .replace(/&/g, "\\u0026");
  }

  function buildQrSvgMarkup(url, colorDark) {
    const targetUrl = url || "https://www.azuolynasfilmfestival.lt/voting.html";
    const fill = sanitizeHex(colorDark, "#09140E");
    try {
      if (window.FestivalQR && typeof window.FestivalQR.encodeMatrix === "function") {
        const res = window.FestivalQR.encodeMatrix(targetUrl);
        if (res && res.matrix && res.size) {
          const N = res.size;
          const quiet = 2;
          const total = N + quiet * 2;
          let paths = "";
          for (let r = 0; r < N; r++) {
            for (let c = 0; c < N; c++) {
              if (res.matrix[r][c]) {
                paths += `M${c + quiet},${r + quiet}h1v1h-1z`;
              }
            }
          }
          return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="220" height="220" shape-rendering="crispEdges" role="img" aria-label="Žiūrovų balsavimo QR kodas"><rect width="${total}" height="${total}" fill="#FFFFFF"/><path d="${paths}" fill="${fill}"/></svg>`;
        }
      }
    } catch {}
    return `<div style="font-size:13px; color:#09140E; font-weight:700; text-align:center; padding:12px;">${escapeHtml(targetUrl)}</div>`;
  }

  function classifyCategoryFallback(film) {
    const cat = String((film && film.category) || "").toLowerCase();
    if (/\bii\b/.test(cat) || cat.includes("senior") || cat.includes("14-18") || cat.includes("14–18")) return "cat2";
    const age = Number(film && film.age);
    if (!Number.isNaN(age) && age >= 14) return "cat2";
    return "cat1";
  }

  function buildCeremonySlidesFallback(films, meta) {
    const m = {
      editionYear: "2027",
      festivalName: "Ąžuolynas",
      festivalSubtitle: "International Students Film Festival",
      organizer: "Kauno Tarptautinė Gimnazija · Vytauto pr. 50, Kaunas",
      themeLt: "Mano pašaukimas",
      themeEn: "My Purpose",
      dateText: "2027 m. pavasaris · Kaunas",
      cat1Eyebrow: "I Kategorija · Junior",
      cat1Title: "Jaunieji kino kūrėjai",
      cat2Eyebrow: "II Kategorija · Senior",
      cat2Title: "Vyresnieji kino kūrėjai",
      outroEyebrow: "Ačiū visiems kūrėjams ir žiūrovams",
      outroHeading: "Atiduokite balsą už mėgstamiausią filmą",
      outroBody: "Nuskenuokite QR kodą telefonu arba apsilankykite balsavimo puslapyje ir išrinkite žiūrovų simpatijų laureatą.",
      outroQrCaption: "Skenuokite ir balsuokite",
      votingUrl: "https://www.azuolynasfilmfestival.lt/voting.html",
      votingDisplayUrl: "www.azuolynasfilmfestival.lt/voting.html",
      showOutroQr: true,
      showFilmDuration: true,
      showFilmSynopsis: true,
      ...(meta || {})
    };
    const eligible = (films || []).filter((f) => {
      if (!f) return false;
      const st = String(f.status || "").toLowerCase();
      if (st === "rejected" || st === "draft") return false;
      return f.inVoting === true || f.isWinner === true || ["winner", "final", "semifinal", "accepted"].includes(st);
    });
    const cat1 = eligible.filter((f) => classifyCategoryFallback(f) === "cat1");
    const cat2 = eligible.filter((f) => classifyCategoryFallback(f) === "cat2");
    const winners = eligible.filter((f) => f.isWinner === true || String(f.status || "").toLowerCase() === "winner");

    const pad = (n) => String(Math.max(0, Number(n) || 0)).padStart(2, "0");
    const slideHtmlList = [];

    // 1. Intro
    slideHtmlList.push({
      id: "intro",
      sectionLabel: "Festivalio Atidarymas",
      drawerLabel: "Festivalio Intro",
      html: `<section class="intro-scene">
        <div class="intro-eyebrow">${escapeHtml(m.introEyebrow || m.organizer)}</div>
        <h1 class="intro-title">${escapeHtml(m.festivalName)}</h1>
        <div class="intro-subtitle">${escapeHtml(m.festivalSubtitle)}</div>
        <div class="intro-rule" aria-hidden="true"></div>
        <div class="intro-theme-block">
          <div class="intro-theme-kicker">${escapeHtml(m.introThemeLabel || `${m.editionYear} m. festivalio tema`)}</div>
          <div class="intro-theme-value">„${escapeHtml(m.themeLt)}“ · ${escapeHtml(m.themeEn)}</div>
        </div>
        <div class="intro-meta-row"><span>${escapeHtml(m.introMetaLine || "Tarptautinis mokinių filmų festivalis")}</span><span>·</span><span>${escapeHtml(m.dateText)}</span></div>
      </section>`
    });

    // 2. Category I & Films
    slideHtmlList.push({
      id: "cat-1-intro",
      sectionLabel: "I Kategorija · 10–13 m.",
      drawerLabel: "I Kategorija (10–13 m.)",
      html: `<section class="category-scene">
        <div class="cat-numeral-box"><div class="cat-numeral">01</div><div class="cat-numeral-label">Kategorija</div></div>
        <div class="cat-body">
          <div class="cat-eyebrow">${escapeHtml(m.cat1Eyebrow)}</div>
          <h2 class="cat-heading">${escapeHtml(m.cat1Title)}</h2>
          <p class="cat-desc">${escapeHtml(m.cat1Desc || `Pirmosios amžiaus grupės mokinių darbai temai „${m.themeLt}“.`)}</p>
          <div class="cat-stats-row">
            <div class="cat-stat-item"><span class="cat-stat-lbl">Dalyvių amžius</span><span class="cat-stat-val">10–13 m.</span></div>
            <div class="cat-stat-item"><span class="cat-stat-lbl">Trukmė ir formatas</span><span class="cat-stat-val">Iki 3 min. · Telefonas arba planšetė</span></div>
            <div class="cat-stat-item"><span class="cat-stat-lbl">Atrinkti filmai</span><span class="cat-stat-val">${cat1.length}</span></div>
          </div>
        </div>
      </section>`
    });

    const renderFilmFallback = (f, idx, total, label) => {
      const sLogo = safeUrl(f.sponsorLogoUrl || m.defaultSponsorLogoUrl || "");
      const sName = String(f.sponsorName || m.defaultSponsorName || "").trim();
      const sInfo = String(f.sponsorInfo || m.defaultSponsorInfo || "").trim();
      const hasS = Boolean(sLogo || sName || sInfo);
      return `<section class="film-scene ${hasS ? "" : "no-sponsor"}">
        <div class="film-main-col">
          <div class="film-kicker-bar"><span class="film-cat-label">${escapeHtml(label)}</span><span class="film-index-readout">${pad(idx + 1)} / ${pad(total)}</span></div>
          <div><h2 class="film-title">„${escapeHtml(f.filmTitle || f.title || "Be pavadinimo")}“</h2><div class="film-director-line">${escapeHtml(resolveDirectorName(f) || "Jaunasis kūrėjas")}</div></div>
          <div class="film-meta-grid">
            <div class="film-meta-cell"><span class="film-meta-label">Amžius</span><span class="film-meta-value">${f.age ? `${f.age} m.` : "—"}</span></div>
            <div class="film-meta-cell"><span class="film-meta-label">Miestas / Šalis</span><span class="film-meta-value">${escapeHtml(f.location || f.country || "Lietuva")}</span></div>
            <div class="film-meta-cell"><span class="film-meta-label">Mokykla / Studija</span><span class="film-meta-value">${escapeHtml(f.institution || f.school || "Nepateikta")}</span></div>
            ${m.showFilmDuration !== false ? `<div class="film-meta-cell"><span class="film-meta-label">Trukmė</span><span class="film-meta-value">${f.videoDurationSeconds ? `${f.videoDurationSeconds} s` : "Iki 3 min."}</span></div>` : ""}
          </div>
          ${m.showFilmSynopsis !== false ? `<p class="film-synopsis">${escapeHtml(f.synopsis || "Konkursinis mokinio trumpametražis filmas.")}</p>` : ""}
        </div>
        ${hasS ? `<aside class="film-sponsor-col"><div class="sponsor-kicker">Kūrybos rėmėjas</div>${sLogo ? `<div class="sponsor-white-card"><img src="${escapeHtml(sLogo)}" alt="${escapeHtml(sName || "Rėmėjas")}"></div>` : ""}${sName ? `<div class="sponsor-title">${escapeHtml(sName)}</div>` : ""}${sInfo ? `<p class="sponsor-note">${escapeHtml(sInfo)}</p>` : ""}</aside>` : ""}
      </section>`;
    };

    cat1.forEach((f, idx) => {
      slideHtmlList.push({
        id: `film-${f.id || `c1_${idx}`}`,
        sectionLabel: "I Kategorija · Filmai",
        drawerLabel: `I kat. · ${f.filmTitle || f.title || `Filmas #${idx + 1}`}`,
        html: renderFilmFallback(f, idx, cat1.length, "I Kategorija · Junior · 10–13 m.")
      });
    });

    // 3. Category II & Films
    slideHtmlList.push({
      id: "cat-2-intro",
      sectionLabel: "II Kategorija · 14–18 m.",
      drawerLabel: "II Kategorija (14–18 m.)",
      html: `<section class="category-scene">
        <div class="cat-numeral-box"><div class="cat-numeral">02</div><div class="cat-numeral-label">Kategorija</div></div>
        <div class="cat-body">
          <div class="cat-eyebrow">${escapeHtml(m.cat2Eyebrow)}</div>
          <h2 class="cat-heading">${escapeHtml(m.cat2Title)}</h2>
          <p class="cat-desc">${escapeHtml(m.cat2Desc || `Antrosios amžiaus grupės mokinių filmai temai „${m.themeLt}“.`)}</p>
          <div class="cat-stats-row">
            <div class="cat-stat-item"><span class="cat-stat-lbl">Dalyvių amžius</span><span class="cat-stat-val">14–18 m.</span></div>
            <div class="cat-stat-item"><span class="cat-stat-lbl">Trukmė ir formatas</span><span class="cat-stat-val">Iki 3 min. · Telefonas arba planšetė</span></div>
            <div class="cat-stat-item"><span class="cat-stat-lbl">Atrinkti filmai</span><span class="cat-stat-val">${cat2.length}</span></div>
          </div>
        </div>
      </section>`
    });

    cat2.forEach((f, idx) => {
      slideHtmlList.push({
        id: `film-${f.id || `c2_${idx}`}`,
        sectionLabel: "II Kategorija · Filmai",
        drawerLabel: `II kat. · ${f.filmTitle || f.title || `Filmas #${idx + 1}`}`,
        html: renderFilmFallback(f, idx, cat2.length, "II Kategorija · Senior · 14–18 m.")
      });
    });

    // 4. Nominations
    slideHtmlList.push({
      id: "nominations-summary",
      sectionLabel: "Nominacijos ir Laureatai",
      drawerLabel: "Nominacijos ir Laureatai",
      html: `<section class="nominations-scene">
        <div class="nom-header">
          <div><div class="nom-eyebrow">${escapeHtml(m.editionYear)} m. Apdovanojimai</div><h2 class="nom-heading">Nominacijos ir Laureatai</h2></div>
          <div class="nom-subtitle">Komisijos įvertinti darbai ir nominantai</div>
        </div>
        <div class="nom-grid">
          ${(winners.length ? winners : eligible.slice(0, 6)).map((w, idx) => `
            <article class="nom-card ${winners.length ? "is-winner" : ""}">
              <div class="nom-award-row"><span>${escapeHtml(w.awardTitle || (winners.length ? `Laureatas #${idx + 1}` : `Kandidatas · ${pad(idx + 1)}`))}</span><span>${escapeHtml(w.category || "")}</span></div>
              <div class="nom-film-title">„${escapeHtml(w.filmTitle || w.title || "Filmas")}“</div>
              <div class="nom-film-author">${escapeHtml(resolveDirectorName(w) || "Autorius")}</div>
            </article>
          `).join("") || `<div class="nom-card"><div class="nom-film-title">Laureatai paskelbiami ceremonijos metu.</div></div>`}
        </div>
      </section>`
    });

    // 5. Outro
    slideHtmlList.push({
      id: "outro",
      sectionLabel: "Ceremonijos Pabaiga · QR Balsavimas",
      drawerLabel: "Outro · Žiūrovų Balsavimo QR",
      html: `<section class="outro-scene" ${m.showOutroQr !== false ? "" : 'style="grid-template-columns:1fr;"'}>
        <div class="outro-text-col">
          <div class="outro-eyebrow">${escapeHtml(m.outroEyebrow)}</div>
          <h2 class="outro-heading">${escapeHtml(m.outroHeading)}</h2>
          <p class="outro-body">${escapeHtml(m.outroBody)}</p>
          <div class="outro-url-box"><span class="outro-url-label">Žiūrovų balsavimas</span><span class="outro-url-val">${escapeHtml(m.votingDisplayUrl)}</span></div>
          <div class="outro-credits">${escapeHtml(m.outroCredits || `${m.organizer} · ${m.festivalName} ${m.editionYear}`)}</div>
        </div>
        ${m.showOutroQr !== false ? `<div class="outro-qr-col"><div class="outro-qr-frame">${buildQrSvgMarkup(m.votingUrl, "#09140E")}</div><div class="outro-qr-caption">${escapeHtml(m.outroQrCaption)}</div></div>` : ""}
      </section>`
    });

    return slideHtmlList;
  }

  const H2HExport = {
    /**
     * Build unified, normalized broadcast payload
     */
    buildGraphicsPayload(nominations = [], nowPlaying = null, nextFilm = null, votesData = {}, ceremonyMeta = null) {
      const now = nowPlaying ? {
        id: nowPlaying.id || "",
        title: nowPlaying.filmTitle || nowPlaying.title || "",
        director: resolveDirectorName(nowPlaying),
        country: nowPlaying.country || nowPlaying.location || "Lietuva",
        duration: nowPlaying.duration || (nowPlaying.videoDurationSeconds ? `${nowPlaying.videoDurationSeconds}s` : ""),
        category: nowPlaying.category || "Konkursinė programa",
        synopsis: nowPlaying.synopsis || "",
        awardTitle: nowPlaying.awardTitle || "",
        sponsorName: nowPlaying.sponsorName || "",
        sponsorLogoUrl: nowPlaying.sponsorLogoUrl || "",
        sponsorInfo: nowPlaying.sponsorInfo || "",
        status: "ON_AIR"
      } : null;

      const next = nextFilm ? {
        id: nextFilm.id || "",
        title: nextFilm.filmTitle || nextFilm.title || "",
        director: resolveDirectorName(nextFilm),
        country: nextFilm.country || nextFilm.location || "Lietuva",
        duration: nextFilm.duration || (nextFilm.videoDurationSeconds ? `${nextFilm.videoDurationSeconds}s` : ""),
        category: nextFilm.category || "Konkursinė programa",
        status: "UP_NEXT"
      } : null;

      const normNominations = (nominations || []).map((nom) => ({
        id: nom.id || nom.title || nom.name || "nomination",
        title: nom.title || nom.name || "Nominacija",
        category: nom.category || nom.title || nom.name || "Kategorija",
        films: (nom.films || []).map((f) => ({
          id: f.id || "",
          title: f.filmTitle || f.title || "",
          director: resolveDirectorName(f),
          country: f.country || f.location || "LT",
          duration: f.duration || (f.videoDurationSeconds ? `${f.videoDurationSeconds}s` : ""),
          votes: (votesData && votesData[f.id] !== undefined) ? votesData[f.id] : (f.votesCount || f.votes || 0),
          sponsorName: f.sponsorName || "",
          sponsorLogoUrl: f.sponsorLogoUrl || ""
        }))
      }));

      return {
        meta: {
          festival: "Ąžuolynas International Student Film Festival",
          exportedAt: new Date().toISOString(),
          version: "2.1.0",
          edition: (ceremonyMeta && ceremonyMeta.editionYear) ? String(ceremonyMeta.editionYear) : "2027",
          format: "H2H_BROADCAST_GRAPHICS"
        },
        nowPlaying: now,
        nextFilm: next,
        nominations: normNominations,
        ceremonyMeta: ceremonyMeta || null
      };
    },

    /**
     * Download JSON format for H2H Graphic or OBS Browser Source
     */
    downloadJSON(rawPayload, filename = "asiff-broadcast-graphics.json") {
      let payload = rawPayload;
      if (!rawPayload.meta) {
        payload = this.buildGraphicsPayload(rawPayload.nominations, rawPayload.nowPlaying, rawPayload.nextFilm, {}, rawPayload.ceremonyMeta);
      }
      const jsonStr = JSON.stringify(payload, null, 2);
      this.triggerDownload(jsonStr, filename, "application/json");
    },

    /**
     * Download CSV format for spreadsheet rundowns and graphic software table inputs
     */
    downloadCSV(rawPayload, filename = "asiff-broadcast-rundown.csv") {
      let payload = rawPayload;
      if (!rawPayload.meta) {
        payload = this.buildGraphicsPayload(rawPayload.nominations, rawPayload.nowPlaying, rawPayload.nextFilm, {}, rawPayload.ceremonyMeta);
      }

      const rows = [];
      rows.push(["SECTION", "CATEGORY", "FILM_TITLE", "DIRECTOR", "COUNTRY", "DURATION", "VOTES", "SPONSOR", "STATUS"]);

      if (payload.nowPlaying) {
        const p = payload.nowPlaying;
        rows.push(["NOW_PLAYING", p.category, p.title, p.director, p.country, p.duration || "-", "-", p.sponsorName || "-", "ON_AIR"]);
      }
      if (payload.nextFilm) {
        const n = payload.nextFilm;
        rows.push(["NEXT_UP", n.category, n.title, n.director, n.country, n.duration || "-", "-", "-", "NEXT"]);
      }

      (payload.nominations || []).forEach((nom) => {
        (nom.films || []).forEach((film) => {
          rows.push([
            "NOMINEE",
            nom.title,
            film.title,
            film.director,
            film.country,
            film.duration || "-",
            film.votes,
            film.sponsorName || "-",
            "NOMINATED"
          ]);
        });
      });

      const csvContent = "\uFEFF" + rows.map((r) => r.map((val) => `"${String(val || "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
      this.triggerDownload(csvContent, filename, "text/csv;charset=utf-8;");
    },

    /**
     * Generate standalone self-contained 1080p HTML for OBS Browser Source (Lower Third)
     */
    generateOBSHtml(rawPayload) {
      let payload = rawPayload;
      if (!rawPayload || !rawPayload.meta) {
        payload = this.buildGraphicsPayload(
          rawPayload ? rawPayload.nominations : [],
          rawPayload ? rawPayload.nowPlaying : null,
          rawPayload ? rawPayload.nextFilm : null,
          {},
          rawPayload ? rawPayload.ceremonyMeta : null
        );
      }

      const np = payload.nowPlaying || {
        title: "AISFF CEREMONIJA",
        director: "Tiesioginė transliacija",
        category: "Ceremonija",
        country: "Lietuva"
      };

      const next = payload.nextFilm;
      const cm = payload.ceremonyMeta || {};
      const accent = sanitizeHex(cm.accentColor, "#C2AA7E");
      const bg = sanitizeHex(cm.bgColor, "#09140E");
      const surf = sanitizeHex(cm.surfaceColor, "#102218");
      const editionYear = (cm.editionYear || (payload.meta && payload.meta.edition) || "2027");
      const organizerText = cm.organizer || "Kauno Tarptautinė Gimnazija";
      const sponsorLogo = safeUrl(np.sponsorLogoUrl || cm.defaultSponsorLogoUrl || "");
      const sponsorName = String(np.sponsorName || cm.defaultSponsorName || "").trim();

      return `<!DOCTYPE html>
<html lang="lt">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=1920, height=1080, initial-scale=1.0">
  <title>AISFF ${escapeHtml(editionYear)} — Broadcast Lower Third & H2H Graphic</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,600;12..96,700;12..96,800&family=Schibsted+Grotesk:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: ${bg};
      --surf: ${surf};
      --oak: ${accent};
      --moss: #234632;
      --paper: #DDE3D0;
      --muted: #9FB09D;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 1920px;
      height: 1080px;
      background: transparent;
      overflow: hidden;
      font-family: 'Schibsted Grotesk', system-ui, sans-serif;
      color: var(--paper);
    }
    .obs-canvas {
      position: relative;
      width: 1920px;
      height: 1080px;
      pointer-events: none;
    }
    .lower-third-card {
      position: absolute;
      left: 96px;
      bottom: 84px;
      min-width: 680px;
      max-width: 1060px;
      background: var(--bg);
      border: 1px solid var(--moss);
      border-top: 2px solid var(--oak);
      border-radius: 4px;
      padding: 24px 32px;
      box-shadow: none;
      animation: slideInUp 0.55s cubic-bezier(0.16, 1, 0.3, 1) forwards;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .top-strip {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      border-bottom: 1px solid var(--moss);
      padding-bottom: 10px;
    }
    .live-badge {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: rgba(180, 62, 62, 0.14);
      border: 1px solid rgba(180, 62, 62, 0.5);
      color: #FCA5A5;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      padding: 4px 10px;
      border-radius: 4px;
    }
    .live-dot {
      width: 7px;
      height: 7px;
      border-radius: 2px;
      background: #EF4444;
    }
    .festival-name {
      font-size: 13px;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--muted);
      font-weight: 700;
    }
    .plate-body {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 24px;
    }
    .plate-main {
      display: flex;
      flex-direction: column;
      gap: 8px;
      min-width: 0;
    }
    .film-title {
      font-family: 'Bricolage Grotesque', system-ui, sans-serif;
      font-size: 36px;
      font-weight: 700;
      color: var(--paper);
      letter-spacing: -0.02em;
      line-height: 1.15;
    }
    .film-meta {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
      font-size: 15px;
      color: var(--muted);
      font-weight: 500;
      font-variant-numeric: tabular-nums;
    }
    .film-meta-sep {
      color: var(--oak);
    }
    .film-category {
      color: var(--oak);
      font-weight: 600;
    }
    .plate-sponsor {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      background: var(--surf);
      border: 1px solid var(--moss);
      border-radius: 4px;
      padding: 8px 12px;
      flex-shrink: 0;
    }
    .plate-sponsor-logo {
      background: #FFFFFF;
      border-radius: 3px;
      padding: 4px 6px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .plate-sponsor-logo img {
      max-height: 36px;
      max-width: 96px;
      object-fit: contain;
      display: block;
    }
    .plate-sponsor-name {
      font-size: 13px;
      font-weight: 700;
      color: var(--paper);
    }
    .up-next-row {
      margin-top: 2px;
      padding-top: 10px;
      border-top: 1px dashed var(--moss);
      display: flex;
      align-items: center;
      gap: 12px;
      font-size: 14px;
    }
    .up-next-label {
      color: var(--muted);
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      font-size: 11px;
    }
    .up-next-title {
      color: var(--paper);
      font-weight: 600;
    }
    .up-next-director {
      color: var(--muted);
    }
    .top-right-bug {
      position: absolute;
      right: 96px;
      top: 64px;
      background: var(--bg);
      border: 1px solid var(--moss);
      border-top: 2px solid var(--oak);
      border-radius: 4px;
      padding: 8px 16px;
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .bug-title {
      font-family: 'Bricolage Grotesque', system-ui, sans-serif;
      font-size: 13px;
      font-weight: 700;
      color: var(--paper);
      letter-spacing: 0.1em;
      text-transform: uppercase;
    }
    .bug-year {
      font-variant-numeric: tabular-nums;
      font-size: 12px;
      color: var(--oak);
      font-weight: 600;
    }
    @keyframes slideInUp {
      from { transform: translateY(30px); opacity: 0; }
      to { transform: translateY(0); opacity: 1; }
    }
    @media (prefers-reduced-motion: reduce) {
      .lower-third-card { animation: none; }
    }
  </style>
</head>
<body>
  <div class="obs-canvas">
    <div class="top-right-bug">
      <div class="bug-title">AISFF</div>
      <div class="bug-year">${escapeHtml(editionYear)}</div>
    </div>

    <div class="lower-third-card" id="lowerThirdPlate">
      <div class="top-strip">
        <div class="live-badge">
          <span class="live-dot"></span>
          <span>DABAR ETERIS</span>
        </div>
        <div class="festival-name">${escapeHtml(organizerText)}</div>
      </div>

      <div class="plate-body">
        <div class="plate-main">
          <div class="film-title" id="dispTitle">${escapeHtml(np.title)}</div>
          <div class="film-meta">
            <span id="dispDirector">Režisierius: ${escapeHtml(np.director)}</span>
            <span class="film-meta-sep">&middot;</span>
            <span id="dispCategory" class="film-category">${escapeHtml(np.category)}</span>
            <span class="film-meta-sep">&middot;</span>
            <span id="dispCountry">${escapeHtml(np.country)}</span>
          </div>
        </div>
        ${(sponsorLogo || sponsorName) ? `
        <div class="plate-sponsor" id="dispSponsorBox">
          ${sponsorLogo ? `<span class="plate-sponsor-logo"><img src="${escapeHtml(sponsorLogo)}" alt="${escapeHtml(sponsorName || "Rėmėjas")}"></span>` : ""}
          ${sponsorName ? `<span class="plate-sponsor-name">${escapeHtml(sponsorName)}</span>` : ""}
        </div>` : ""}
      </div>

      ${next ? `
      <div class="up-next-row" id="dispNextRow">
        <span class="up-next-label">Kitas filmas:</span>
        <span class="up-next-title" id="dispNextTitle">${escapeHtml(next.title)}</span>
        <span class="up-next-director" id="dispNextDir">(${escapeHtml(next.director)})</span>
      </div>` : ""}
    </div>
  </div>

  <script>
    (function () {
      if (!/^https?:/.test(window.location.protocol)) return;
      var pollTimer = null;
      async function pollOverlay() {
        try {
          var res = await fetch('/api/broadcast/overlay');
          var ct = (res.headers.get('content-type') || '').toLowerCase();
          if (!res.ok || !ct.includes('application/json')) {
            if ((res.status === 404 || res.status === 405 || !ct.includes('application/json')) && pollTimer) {
              clearInterval(pollTimer);
              pollTimer = null;
            }
            return;
          }
          var data = await res.json();
          if (data.nowPlaying && data.nowPlaying.title) {
            var t = document.getElementById('dispTitle');
            var d = document.getElementById('dispDirector');
            var c = document.getElementById('dispCategory');
            var k = document.getElementById('dispCountry');
            if (t) t.textContent = data.nowPlaying.title;
            if (d) d.textContent = 'Režisierius: ' + (data.nowPlaying.director || 'Mokinys');
            if (c) c.textContent = data.nowPlaying.category || 'Filmas';
            if (k) k.textContent = data.nowPlaying.country || 'Lietuva';
          }
          if (data.nextFilm && data.nextFilm.title) {
            var nt = document.getElementById('dispNextTitle');
            var nd = document.getElementById('dispNextDir');
            if (nt) nt.textContent = data.nextFilm.title;
            if (nd) nd.textContent = '(' + (data.nextFilm.director || '') + ')';
          }
        } catch (e) {}
      }
      pollTimer = setInterval(pollOverlay, 5000);
    })();
  </script>
</body>
</html>`;
    },

    /**
     * Generate standalone self-contained Ceremony Presentation HTML pre-hydrated with real films, winners, sponsors & QR
     */
    generateCeremonyHtml(rawPayload = {}) {
      const payload = rawPayload || {};
      const films = Array.isArray(payload.films) ? payload.films : [];
      const rawMeta = payload.ceremonyMeta || payload.festivalMeta || {};
      const accent = sanitizeHex(rawMeta.accentColor, "#C2AA7E");
      const surf = sanitizeHex(rawMeta.surfaceColor, "#102218");
      const bg = sanitizeHex(rawMeta.bgColor, "#09140E");
      const editionYear = escapeHtml(rawMeta.editionYear || "2027");
      const votingUrl = rawMeta.votingUrl || "https://www.azuolynasfilmfestival.lt/voting.html";
      const qrSvg = buildQrSvgMarkup(votingUrl, "#09140E");

      let preparedSlides = [];
      if (window.FestivalCeremony && typeof window.FestivalCeremony.buildCeremonySlides === "function") {
        const slides = window.FestivalCeremony.buildCeremonySlides({ films, festivalMeta: rawMeta });
        preparedSlides = slides.map((s) => {
          let html = window.FestivalCeremony.renderSlideMarkup(s);
          if (s.type === "outro") {
            html = html.replace(
              /<div id="outroQrContainer"[^>]*><\/div>/,
              `<div id="outroQrContainer" style="width:220px; height:220px; display:flex; align-items:center; justify-content:center;">${qrSvg}</div>`
            );
          }
          return {
            id: s.id,
            sectionLabel: s.sectionLabel || "Ceremonija",
            drawerLabel: s.drawerLabel || s.sectionLabel || s.id,
            html
          };
        });
      } else {
        preparedSlides = buildCeremonySlidesFallback(films, rawMeta);
      }

      const bgUrlSafe = safeUrl(rawMeta.bgImageUrl || "");
      const bgLayerCss = bgUrlSafe
        ? `linear-gradient(180deg, rgba(6, 13, 9, 0.84) 0%, rgba(9, 20, 14, 0.9) 100%), url("${bgUrlSafe.replace(/["'()\\]/g, "")}")`
        : "none";

      const firstSlide = preparedSlides[0] || { sectionLabel: "Ceremonija", html: "" };
      const slidesJson = serializeForInlineScript(preparedSlides);

      return `<!DOCTYPE html>
<html lang="lt">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>AISFF ${editionYear} — Ceremonijos Pristatymas</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,600;12..96,700;12..96,800&family=Schibsted+Grotesk:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: ${bg};
      --bg-deep: #060D09;
      --surf: ${surf};
      --surf-elevated: #142B1E;
      --moss: #234632;
      --leaf: #7FA67E;
      --oak: ${accent};
      --bark: #8C6E49;
      --paper: #DDE3D0;
      --muted: #9FB09D;
      --sage: #AEBD9F;
      --font-display: 'Bricolage Grotesque', system-ui, sans-serif;
      --font-ui: 'Schibsted Grotesk', system-ui, sans-serif;
    }
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%; height: 100%; overflow: hidden;
      background-color: var(--bg); color: var(--paper); font-family: var(--font-ui);
      -webkit-font-smoothing: antialiased;
    }
    body {
      position: relative; display: flex; flex-direction: column;
      background-color: var(--bg);
      background-image: ${bgLayerCss};
      background-size: cover; background-position: center;
    }
    .ceremony-frame-grid { position: fixed; inset: 20px; border: 1px solid var(--moss); pointer-events: none; z-index: 1; }
    .ceremony-frame-grid::before { content: ""; position: absolute; inset: 6px; border: 1px solid rgba(194, 170, 126, 0.16); }
    .ceremony-top-bar { position: relative; z-index: 5; display: flex; justify-content: space-between; align-items: center; padding: 36px 56px 14px; font-size: 0.78rem; letter-spacing: 0.14em; text-transform: uppercase; color: var(--muted); }
    .ceremony-top-left { display: flex; align-items: center; gap: 14px; font-weight: 700; color: var(--oak); }
    .ceremony-top-divider { width: 24px; height: 1px; background: rgba(194, 170, 126, 0.45); }
    .ceremony-top-right { display: flex; align-items: center; gap: 16px; font-variant-numeric: tabular-nums; color: var(--sage); font-weight: 600; }
    .ceremony-stage { position: relative; z-index: 4; flex: 1; display: flex; align-items: center; justify-content: center; padding: 16px 56px 76px; min-height: 0; }
    .slide-surface { width: 100%; max-width: 1360px; height: 100%; display: flex; align-items: center; justify-content: center; animation: sceneReveal 0.5s cubic-bezier(0.16, 1, 0.3, 1); }
    @keyframes sceneReveal { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
    .intro-scene { text-align: center; max-width: 980px; width: 100%; display: flex; flex-direction: column; align-items: center; gap: 18px; }
    .intro-logo-wrap { display: flex; align-items: center; justify-content: center; padding: 6px; }
    .intro-logo-white-frame { background: #FFFFFF; border: 1px solid var(--oak); border-radius: 4px; padding: 12px 16px; display: inline-flex; align-items: center; justify-content: center; }
    .intro-logo-img { width: clamp(160px, 22vh, 240px); height: auto; object-fit: contain; background: transparent; }
    .intro-eyebrow { font-size: 0.85rem; font-weight: 700; letter-spacing: 0.22em; text-transform: uppercase; color: var(--oak); }
    .intro-title { font-family: var(--font-display); font-size: clamp(2.8rem, 6vw, 5.1rem); font-weight: 800; line-height: 1.02; letter-spacing: -0.03em; color: var(--paper); text-transform: uppercase; }
    .intro-subtitle { font-family: var(--font-display); font-size: clamp(1.15rem, 2.2vw, 1.8rem); font-weight: 500; color: var(--sage); }
    .intro-rule { width: 120px; height: 2px; background: var(--oak); }
    .intro-theme-block { margin-top: 6px; padding: 18px 34px; border: 1px solid var(--moss); border-top: 2px solid var(--oak); border-radius: 4px; background: var(--surf); }
    .intro-theme-kicker { font-size: 0.72rem; letter-spacing: 0.16em; text-transform: uppercase; color: var(--muted); margin-bottom: 6px; }
    .intro-theme-value { font-family: var(--font-display); font-size: clamp(1.25rem, 2.5vw, 2rem); font-weight: 700; color: var(--oak); }
    .intro-meta-row { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px 26px; font-size: 0.88rem; color: var(--muted); margin-top: 4px; }
    .category-scene { width: 100%; max-width: 1120px; background: var(--surf); border: 1px solid var(--moss); border-top: 2px solid var(--oak); border-radius: 4px; padding: clamp(32px, 5vw, 60px); display: grid; grid-template-columns: auto 1fr; gap: clamp(24px, 4vw, 54px); align-items: center; }
    .cat-numeral-box { display: flex; flex-direction: column; align-items: flex-start; padding-right: clamp(20px, 3vw, 44px); border-right: 1px solid rgba(194, 170, 126, 0.32); }
    .cat-numeral { font-family: var(--font-display); font-variant-numeric: tabular-nums; font-size: clamp(4.5rem, 9vw, 7.5rem); font-weight: 800; line-height: 0.9; color: var(--oak); }
    .cat-numeral-label { margin-top: 10px; font-size: 0.74rem; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase; color: var(--muted); }
    .cat-body { display: flex; flex-direction: column; gap: 14px; }
    .cat-eyebrow { font-size: 0.82rem; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase; color: var(--leaf); }
    .cat-heading { font-family: var(--font-display); font-size: clamp(2.1rem, 4.2vw, 3.6rem); font-weight: 800; line-height: 1.06; color: var(--paper); }
    .cat-desc { font-size: clamp(1rem, 1.5vw, 1.22rem); line-height: 1.55; color: var(--sage); max-width: 62ch; }
    .cat-stats-row { display: grid; grid-template-columns: repeat(3, minmax(120px, 1fr)); gap: 16px; margin-top: 10px; padding-top: 18px; border-top: 1px solid var(--moss); }
    .cat-stat-item { display: flex; flex-direction: column; gap: 4px; }
    .cat-stat-lbl { font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.12em; color: var(--muted); }
    .cat-stat-val { font-family: var(--font-display); font-variant-numeric: tabular-nums; font-size: 1.25rem; font-weight: 700; color: var(--paper); }
    .film-scene { width: 100%; max-width: 1280px; background: var(--surf); border: 1px solid var(--moss); border-top: 2px solid var(--oak); border-radius: 4px; padding: clamp(28px, 4vw, 52px); display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(260px, 0.85fr); gap: clamp(24px, 3.5vw, 48px); align-items: stretch; }
    .film-scene.no-sponsor { grid-template-columns: 1fr; max-width: 1080px; }
    .film-main-col { display: flex; flex-direction: column; justify-content: space-between; gap: 18px; min-width: 0; }
    .film-kicker-bar { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 10px; padding-bottom: 12px; border-bottom: 1px solid rgba(35, 70, 50, 0.85); }
    .film-cat-label { font-size: 0.8rem; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase; color: var(--oak); }
    .film-index-readout { font-family: var(--font-display); font-variant-numeric: tabular-nums; font-size: 0.95rem; font-weight: 700; color: var(--muted); }
    .film-title { font-family: var(--font-display); font-size: clamp(2rem, 3.8vw, 3.4rem); font-weight: 800; line-height: 1.08; color: var(--paper); overflow-wrap: anywhere; }
    .film-director-line { font-family: var(--font-display); font-size: clamp(1.15rem, 1.9vw, 1.55rem); font-weight: 600; color: var(--leaf); }
    .film-meta-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: 14px 22px; padding: 16px 0; border-top: 1px solid rgba(35, 70, 50, 0.75); border-bottom: 1px solid rgba(35, 70, 50, 0.75); }
    .film-meta-cell { display: flex; flex-direction: column; gap: 3px; }
    .film-meta-label { font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.12em; color: var(--muted); font-weight: 600; }
    .film-meta-value { font-size: 1rem; font-weight: 600; color: var(--paper); line-height: 1.35; }
    .film-synopsis { font-size: clamp(0.98rem, 1.35vw, 1.15rem); line-height: 1.62; color: var(--sage); max-width: 68ch; display: -webkit-box; -webkit-line-clamp: 5; -webkit-box-orient: vertical; overflow: hidden; }
    .film-sponsor-col { display: flex; flex-direction: column; justify-content: center; gap: 14px; padding: 24px; background: var(--bg); border: 1px solid var(--moss); border-radius: 4px; text-align: center; }
    .sponsor-kicker { font-size: 0.7rem; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase; color: var(--oak); }
    .sponsor-white-card { background: #FFFFFF; border: 1px solid var(--oak); border-radius: 4px; padding: 18px 22px; display: flex; align-items: center; justify-content: center; min-height: 140px; }
    .sponsor-white-card img { max-width: 100%; max-height: 170px; object-fit: contain; display: block; }
    .sponsor-title { font-family: var(--font-display); font-size: 1.25rem; font-weight: 700; color: var(--paper); }
    .sponsor-note { font-size: 0.92rem; line-height: 1.5; color: var(--muted); }
    .nominations-scene { width: 100%; max-width: 1280px; background: var(--surf); border: 1px solid var(--moss); border-top: 2px solid var(--oak); border-radius: 4px; padding: clamp(26px, 3.8vw, 46px); display: flex; flex-direction: column; gap: 22px; max-height: 100%; overflow: hidden; }
    .nom-header { display: flex; justify-content: space-between; align-items: flex-end; flex-wrap: wrap; gap: 12px; padding-bottom: 14px; border-bottom: 1px solid var(--moss); }
    .nom-eyebrow { font-size: 0.78rem; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase; color: var(--oak); margin-bottom: 4px; }
    .nom-heading { font-family: var(--font-display); font-size: clamp(1.7rem, 3vw, 2.5rem); font-weight: 800; color: var(--paper); line-height: 1.1; }
    .nom-subtitle { font-size: 0.92rem; color: var(--muted); }
    .nom-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 16px; }
    .nom-card { background: var(--bg); border: 1px solid var(--moss); border-radius: 4px; padding: 18px 20px; display: flex; flex-direction: column; gap: 8px; }
    .nom-card.is-winner { border-color: var(--oak); border-top: 2px solid var(--oak); background: var(--surf-elevated); }
    .nom-award-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; font-size: 0.76rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: var(--oak); font-variant-numeric: tabular-nums; }
    .nom-film-title { font-family: var(--font-display); font-size: 1.35rem; font-weight: 700; color: var(--paper); line-height: 1.2; }
    .nom-film-author { font-size: 0.95rem; font-weight: 600; color: var(--leaf); }
    .nom-film-school { font-size: 0.84rem; color: var(--muted); }
    .nom-sponsor-inline { margin-top: 6px; padding-top: 8px; border-top: 1px solid rgba(35, 70, 50, 0.75); display: flex; align-items: center; gap: 10px; font-size: 0.78rem; color: var(--sage); }
    .nom-sponsor-thumb { background: #FFFFFF; border-radius: 3px; padding: 3px 6px; display: inline-flex; align-items: center; justify-content: center; }
    .nom-sponsor-thumb img { max-height: 22px; max-width: 68px; object-fit: contain; display: block; }
    .nom-nominees-footer { padding-top: 12px; border-top: 1px solid rgba(35, 70, 50, 0.85); display: flex; flex-direction: column; gap: 6px; }
    .nom-nominees-lbl { font-size: 0.72rem; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: var(--muted); }
    .nom-nominees-list { font-size: 0.92rem; color: var(--sage); line-height: 1.5; }
    .outro-scene { width: 100%; max-width: 1120px; background: var(--surf); border: 1px solid var(--moss); border-top: 2px solid var(--oak); border-radius: 4px; padding: clamp(30px, 4.5vw, 56px); display: grid; grid-template-columns: minmax(0, 1.3fr) auto; gap: clamp(24px, 4vw, 54px); align-items: center; }
    .outro-text-col { display: flex; flex-direction: column; gap: 16px; }
    .outro-eyebrow { font-size: 0.82rem; font-weight: 700; letter-spacing: 0.18em; text-transform: uppercase; color: var(--oak); }
    .outro-heading { font-family: var(--font-display); font-size: clamp(2rem, 4vw, 3.3rem); font-weight: 800; line-height: 1.08; color: var(--paper); }
    .outro-body { font-size: clamp(1rem, 1.4vw, 1.18rem); line-height: 1.6; color: var(--sage); max-width: 52ch; }
    .outro-url-box { padding: 12px 16px; background: var(--bg); border: 1px solid var(--bark); border-radius: 4px; display: inline-flex; flex-direction: column; gap: 3px; align-self: flex-start; }
    .outro-url-label { font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.12em; color: var(--muted); }
    .outro-url-val { font-family: var(--font-display); font-size: 1.15rem; font-weight: 700; color: var(--oak); }
    .outro-credits { font-size: 0.86rem; color: var(--muted); padding-top: 8px; border-top: 1px solid var(--moss); }
    .outro-qr-col { display: flex; flex-direction: column; align-items: center; gap: 12px; }
    .outro-qr-frame { background: #FFFFFF; border: 2px solid var(--oak); border-radius: 4px; padding: 16px; display: flex; align-items: center; justify-content: center; }
    .outro-qr-caption { font-size: 0.76rem; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: var(--oak); text-align: center; }
    .ceremony-hud { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); z-index: 20; display: flex; align-items: center; gap: 8px; background: var(--bg); border: 1px solid var(--oak); border-radius: 4px; padding: 8px 12px; }
    body.obs-clean .ceremony-hud, body.hud-hidden .ceremony-hud { opacity: 0; pointer-events: none; }
    .hud-btn { appearance: none; border: 1px solid var(--moss); background: var(--surf); color: var(--paper); font-family: var(--font-ui); font-size: 0.78rem; font-weight: 600; padding: 7px 12px; border-radius: 4px; cursor: pointer; }
    .hud-btn:hover { background: var(--surf-elevated); border-color: var(--oak); }
    .hud-btn.active { background: var(--oak); color: var(--bg); border-color: var(--oak); }
    .hud-select { appearance: none; border: 1px solid var(--moss); background: var(--surf); color: var(--paper); font-family: var(--font-ui); font-size: 0.76rem; padding: 7px 10px; border-radius: 4px; cursor: pointer; }
    .hud-counter { font-family: var(--font-display); font-variant-numeric: tabular-nums; font-size: 0.82rem; font-weight: 700; color: var(--oak); padding: 0 8px; min-width: 64px; text-align: center; }
    .scene-drawer { position: fixed; right: 28px; bottom: 84px; width: min(380px, calc(100vw - 40px)); max-height: 62vh; overflow-y: auto; background: var(--bg); border: 1px solid var(--oak); border-radius: 4px; padding: 14px; z-index: 25; display: none; flex-direction: column; gap: 6px; }
    .scene-drawer.open { display: flex; }
    .scene-drawer-header { display: flex; justify-content: space-between; align-items: center; padding-bottom: 8px; margin-bottom: 4px; border-bottom: 1px solid var(--moss); font-size: 0.78rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.12em; color: var(--oak); }
    .scene-jump-btn { width: 100%; text-align: left; background: transparent; border: 1px solid transparent; color: var(--sage); padding: 8px 10px; border-radius: 4px; cursor: pointer; font-family: var(--font-ui); font-size: 0.82rem; display: flex; justify-content: space-between; gap: 10px; align-items: center; }
    .scene-jump-btn:hover { background: var(--surf); border-color: var(--moss); color: var(--paper); }
    .scene-jump-btn.current { background: var(--surf-elevated); border-color: var(--oak); color: var(--paper); font-weight: 700; }
    .scene-jump-idx { font-variant-numeric: tabular-nums; font-size: 0.74rem; color: var(--oak); flex-shrink: 0; }
    @media (max-width: 920px) {
      .ceremony-top-bar { padding: 28px 28px 10px; }
      .ceremony-stage { padding: 12px 24px 76px; }
      .category-scene, .film-scene, .outro-scene { grid-template-columns: 1fr; }
      .cat-numeral-box { border-right: none; border-bottom: 1px solid rgba(194, 170, 126, 0.32); padding-right: 0; padding-bottom: 16px; }
      .ceremony-hud { flex-wrap: wrap; justify-content: center; max-width: calc(100vw - 24px); }
    }
    @media (prefers-reduced-motion: reduce) {
      .slide-surface { animation: none; }
    }
  </style>
</head>
<body>
  <div class="ceremony-frame-grid" aria-hidden="true"></div>
  <header class="ceremony-top-bar">
    <div class="ceremony-top-left">
      <span id="ceremonyTopBrand">AISFF · Ceremonija</span>
      <span class="ceremony-top-divider" aria-hidden="true"></span>
      <span id="ceremonyTopSection">${escapeHtml(firstSlide.sectionLabel)}</span>
    </div>
    <div class="ceremony-top-right">
      <span id="ceremonyTopEdition">${editionYear} m.</span>
      <span id="ceremonyTopCounter">01 / ${String(preparedSlides.length || 1).padStart(2, "0")}</span>
    </div>
  </header>
  <main class="ceremony-stage" id="ceremonyStage" aria-live="polite">
    <div class="slide-surface" id="ceremonySlideRoot">${firstSlide.html}</div>
  </main>
  <aside class="scene-drawer" id="sceneDrawer" aria-label="Ceremonijos scenų sąrašas">
    <div class="scene-drawer-header">
      <span>Ceremonijos Scenos</span>
      <button type="button" class="hud-btn" id="btnCloseDrawer" style="padding:3px 8px;">Uždaryti</button>
    </div>
    <div id="sceneDrawerList" style="display:flex; flex-direction:column; gap:4px;"></div>
  </aside>
  <nav class="ceremony-hud" id="ceremonyHud" aria-label="Ceremonijos valdymas">
    <button type="button" class="hud-btn" id="btnPrevSlide">← Atgal</button>
    <span class="hud-counter" id="hudSlideCounter">01 / ${String(preparedSlides.length || 1).padStart(2, "0")}</span>
    <button type="button" class="hud-btn" id="btnNextSlide">Pirmyn →</button>
    <button type="button" class="hud-btn" id="btnAutoPlay">▶ Automatiškai</button>
    <select class="hud-select" id="selectAutoInterval">
      <option value="8000">8 sek.</option>
      <option value="12000" selected>12 sek.</option>
      <option value="18000">18 sek.</option>
      <option value="25000">25 sek.</option>
    </select>
    <button type="button" class="hud-btn" id="btnToggleDrawer">Scenos</button>
    <button type="button" class="hud-btn" id="btnFullscreen">Visas ekranas</button>
    <button type="button" class="hud-btn" id="btnHideHud">Slėpti (H)</button>
  </nav>
  <script id="ceremonySlidesData" type="application/json">${slidesJson}</script>
  <script>
    (function () {
      var dataEl = document.getElementById('ceremonySlidesData');
      var slides = [];
      try { slides = JSON.parse(dataEl ? dataEl.textContent : '[]'); } catch (e) {}
      if (!slides.length) return;
      var idx = 0;
      var autoPlay = false;
      var intervalMs = 12000;
      var timerId = null;
      var params = new URLSearchParams(window.location.search);
      if (params.get('obs') === '1') document.body.classList.add('obs-clean');

      function pad2(n) { return String(n).padStart(2, '0'); }
      function renderDrawer() {
        var list = document.getElementById('sceneDrawerList');
        if (!list) return;
        list.innerHTML = slides.map(function (s, i) {
          return '<button type="button" class="scene-jump-btn' + (i === idx ? ' current' : '') + '" data-idx="' + i + '"><span>' + s.drawerLabel + '</span><span class="scene-jump-idx">' + pad2(i + 1) + '</span></button>';
        }).join('');
      }
      function show(i) {
        idx = ((i % slides.length) + slides.length) % slides.length;
        var s = slides[idx];
        var root = document.getElementById('ceremonySlideRoot');
        var sec = document.getElementById('ceremonyTopSection');
        var topC = document.getElementById('ceremonyTopCounter');
        var hudC = document.getElementById('hudSlideCounter');
        var label = pad2(idx + 1) + ' / ' + pad2(slides.length);
        if (root) root.innerHTML = s.html || '';
        if (sec) sec.textContent = s.sectionLabel || 'Ceremonija';
        if (topC) topC.textContent = label;
        if (hudC) hudC.textContent = label;
        renderDrawer();
      }
      function toggleAuto(on) {
        autoPlay = Boolean(on);
        if (timerId) { clearInterval(timerId); timerId = null; }
        if (autoPlay) timerId = setInterval(function () { show(idx + 1); }, intervalMs);
        var btn = document.getElementById('btnAutoPlay');
        if (btn) {
          btn.classList.toggle('active', autoPlay);
          btn.textContent = autoPlay ? '⏸ Pauzė' : '▶ Automatiškai';
        }
      }
      document.getElementById('btnPrevSlide').addEventListener('click', function () { show(idx - 1); });
      document.getElementById('btnNextSlide').addEventListener('click', function () { show(idx + 1); });
      document.getElementById('btnAutoPlay').addEventListener('click', function () { toggleAuto(!autoPlay); });
      document.getElementById('selectAutoInterval').addEventListener('change', function (e) {
        intervalMs = Math.max(3000, Number(e.target.value) || 12000);
        if (autoPlay) toggleAuto(true);
      });
      var drawer = document.getElementById('sceneDrawer');
      document.getElementById('btnToggleDrawer').addEventListener('click', function () { drawer.classList.toggle('open'); });
      document.getElementById('btnCloseDrawer').addEventListener('click', function () { drawer.classList.remove('open'); });
      document.getElementById('sceneDrawerList').addEventListener('click', function (e) {
        var btn = e.target.closest('button[data-idx]');
        if (!btn) return;
        show(Number(btn.getAttribute('data-idx') || 0));
        drawer.classList.remove('open');
      });
      document.getElementById('btnFullscreen').addEventListener('click', function () {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () {});
        else if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {});
      });
      document.getElementById('btnHideHud').addEventListener('click', function () { document.body.classList.toggle('hud-hidden'); });
      document.addEventListener('keydown', function (e) {
        if (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
        if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); show(idx + 1); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); show(idx - 1); }
        else if (e.key === 'h' || e.key === 'H') document.body.classList.toggle('hud-hidden');
        else if (e.key === 'p' || e.key === 'P') toggleAuto(!autoPlay);
        else if (e.key === 'm' || e.key === 'M') drawer.classList.toggle('open');
        else if (e.key === 'f' || e.key === 'F') {
          if (!document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () {});
          else if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {});
        } else if (e.key === 'Escape') drawer.classList.remove('open');
      });
      if (params.get('auto') === '1') toggleAuto(true);
      show(0);
    })();
  </script>
</body>
</html>`;
    },

    /**
     * Download standalone OBS Browser Source HTML file
     */
    downloadOBSHtml(rawPayload, filename = "asiff-h2h-overlay.html") {
      const htmlContent = this.generateOBSHtml(rawPayload);
      this.triggerDownload(htmlContent, filename, "text/html;charset=utf-8;");
    },

    /**
     * Download standalone self-contained Ceremony Presentation HTML file
     */
    downloadCeremonyHtml(rawPayload, filename = "asiff-ceremony-presentation.html") {
      const htmlContent = this.generateCeremonyHtml(rawPayload);
      this.triggerDownload(htmlContent, filename, "text/html;charset=utf-8;");
    },

    triggerDownload(content, filename, mimeType) {
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 300);
    }
  };

  window.H2HExport = H2HExport;
})(typeof window !== "undefined" ? window : globalThis);
