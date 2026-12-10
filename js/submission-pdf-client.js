/**
 * Client-side executive A4 PDF submission dossier generator.
 * Ensures participant PDF downloads work cleanly on static hosting
 * without requiring a backend POST /api/admin/submissions/pdf server.
 */

const TRANSLIT_MAP = {
  "ą": "a", "Ą": "A",
  "č": "c", "Č": "C",
  "ę": "e", "Ę": "E",
  "ė": "e", "Ė": "E",
  "į": "i", "Į": "I",
  "š": "s", "Š": "S",
  "ų": "u", "Ų": "U",
  "ū": "u", "Ū": "U",
  "ž": "z", "Ž": "Z",
  "ł": "l", "Ł": "L",
  "ń": "n", "Ń": "N",
  "ó": "o", "Ó": "O",
  "ś": "s", "Ś": "S",
  "ź": "z", "Ź": "Z",
  "ż": "z", "Ż": "Z"
};

export function transliteratePdfSlug(input, maxLen = 44) {
  const raw = String(input || "").trim();
  if (!raw) return "";
  let mapped = "";
  for (const ch of raw) {
    mapped += TRANSLIT_MAP[ch] || ch;
  }
  return mapped
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, maxLen)
    .replace(/_+$/g, "");
}

export function buildReadablePdfFilename(entry = {}) {
  if (entry.pdfFilename && /\.pdf$/i.test(String(entry.pdfFilename).trim())) {
    return String(entry.pdfFilename).trim();
  }
  const first = String(entry.directorFirstName || "").trim();
  const last = String(entry.directorLastName || "").trim();
  const combinedName = `${first} ${last}`.trim() || String(entry.name || entry.directorName || "").trim();
  const filmTitle = String(entry.filmTitle || "").trim();

  const pupilSlug = transliteratePdfSlug(combinedName, 40);
  const filmSlug = transliteratePdfSlug(filmTitle, 48);

  if (pupilSlug && filmSlug) return `${pupilSlug}_-_${filmSlug}.pdf`;
  if (pupilSlug) return `${pupilSlug}.pdf`;
  if (filmSlug) return `${filmSlug}.pdf`;
  return `AISFF_${entry.id || "Submission"}.pdf`;
}

function splitRoleNames(first, last, combined) {
  const f = String(first || "").trim();
  const l = String(last || "").trim();
  if (f || l) return { first: f || "—", last: l || "—" };
  const full = String(combined || "").trim();
  if (!full) return { first: "—", last: "—" };
  const parts = full.split(/\s+/);
  return { first: parts[0] || "—", last: parts.slice(1).join(" ") || "—" };
}

function formatBytes(bytes) {
  const n = Number(bytes || 0);
  if (!n || isNaN(n) || n <= 0) return "—";
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function formatSubmittedTimestamp(raw) {
  if (!raw) return "—";
  if (typeof raw === "object" && typeof raw.toDate === "function") {
    try {
      return raw.toDate().toISOString().replace("T", " ").slice(0, 19) + " UTC";
    } catch {
      return "—";
    }
  }
  try {
    const d = new Date(raw);
    if (!isNaN(d.getTime())) {
      return d.toISOString().replace("T", " ").slice(0, 19) + " UTC";
    }
  } catch {
    // ignore
  }
  return String(raw);
}

function base64ToUint8Array(base64) {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function concatUint8Arrays(arrays) {
  const totalLen = arrays.reduce((sum, a) => sum + a.length, 0);
  const out = new Uint8Array(totalLen);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

/**
 * Packs one or more JPEG-encoded canvas pages into a valid binary PDF 1.4 document (A4 portrait).
 * Each page entry is { jpegBytes: Uint8Array, pixelWidth: number, pixelHeight: number }.
 */
export function buildPdfFromJpegPages(pages) {
  if (!Array.isArray(pages) || pages.length === 0) {
    throw new Error("PDF generator requires at least one page.");
  }

  const encoder = new TextEncoder();
  const PAGE_W = 595.28;
  const PAGE_H = 841.89;

  // Object layout:
  // 1: Catalog
  // 2: Pages
  // For page i (0..N-1): base = 3 + i * 3
  //   base + 0: Page object
  //   base + 1: Image XObject (/DCTDecode)
  //   base + 2: Content stream drawing Image full A4 page
  const pageIds = pages.map((_, idx) => 3 + idx * 3);
  const totalObjects = 2 + pages.length * 3;
  const chunks = [];
  const offsets = new Array(totalObjects + 1).fill(0);
  let bytePos = 0;

  const pushStr = (str) => {
    const bytes = encoder.encode(str);
    chunks.push(bytes);
    bytePos += bytes.length;
  };
  const pushBytes = (bytes) => {
    chunks.push(bytes);
    bytePos += bytes.length;
  };

  pushStr("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");

  const writeObject = (id, bodyParts) => {
    offsets[id] = bytePos;
    pushStr(`${id} 0 obj\n`);
    for (const part of bodyParts) {
      if (typeof part === "string") pushStr(part);
      else pushBytes(part);
    }
    pushStr("\nendobj\n");
  };

  writeObject(1, ["<< /Type /Catalog /Pages 2 0 R >>"]);
  writeObject(2, [`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`]);

  pages.forEach((p, idx) => {
    const pageId = 3 + idx * 3;
    const imgId = pageId + 1;
    const contentId = pageId + 2;
    const imgName = `/Im${idx + 1}`;
    const streamCmd = `q\n${PAGE_W.toFixed(2)} 0 0 ${PAGE_H.toFixed(2)} 0 0 cm\n${imgName} Do\nQ\n`;
    const streamBytes = encoder.encode(streamCmd);

    writeObject(pageId, [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W.toFixed(2)} ${PAGE_H.toFixed(2)}] ` +
      `/Resources << /XObject << ${imgName} ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>`
    ]);

    writeObject(imgId, [
      `<< /Type /XObject /Subtype /Image /Width ${p.pixelWidth} /Height ${p.pixelHeight} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpegBytes.length} >>\nstream\n`,
      p.jpegBytes,
      "\nendstream"
    ]);

    writeObject(contentId, [
      `<< /Length ${streamBytes.length} >>\nstream\n`,
      streamBytes,
      "\nendstream"
    ]);
  });

  const xrefOffset = bytePos;
  pushStr(`xref\n0 ${totalObjects + 1}\n`);
  pushStr("0000000000 65535 f \n");
  for (let id = 1; id <= totalObjects; id += 1) {
    pushStr(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  return concatUint8Arrays(chunks);
}

/**
 * Applies PNG Sub predictor (type 1) to RGBA ImageData into compact RGB scanlines for FlateDecode.
 */
export function pngSubFilterRgbFromImageData(rgbaData, width, height) {
  const rowBytes = 1 + width * 3;
  const out = new Uint8Array(rowBytes * height);
  for (let y = 0; y < height; y += 1) {
    const outRow = y * rowBytes;
    const srcRow = y * width * 4;
    out[outRow] = 1; // PNG filter type 1: Sub
    for (let x = 0; x < width; x += 1) {
      const s = srcRow + x * 4;
      const d = outRow + 1 + x * 3;
      if (x === 0) {
        out[d] = rgbaData[s];
        out[d + 1] = rgbaData[s + 1];
        out[d + 2] = rgbaData[s + 2];
      } else {
        out[d] = (rgbaData[s] - rgbaData[s - 4]) & 0xff;
        out[d + 1] = (rgbaData[s + 1] - rgbaData[s - 3]) & 0xff;
        out[d + 2] = (rgbaData[s + 2] - rgbaData[s - 2]) & 0xff;
      }
    }
  }
  return out;
}

async function deflateBytes(rawBytes) {
  if (typeof CompressionStream === "undefined") return null;
  try {
    const stream = new Blob([rawBytes]).stream().pipeThrough(new CompressionStream("deflate"));
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

/**
 * Packs one or more lossless FlateDecode + Predictor 12 pages into a valid binary PDF 1.4 document (A4 portrait).
 * Each page entry is { compressedRgb: Uint8Array, pixelWidth: number, pixelHeight: number }.
 */
export function buildPdfFromFlatePages(pages) {
  if (!Array.isArray(pages) || pages.length === 0) {
    throw new Error("PDF generator requires at least one page.");
  }

  const encoder = new TextEncoder();
  const PAGE_W = 595.28;
  const PAGE_H = 841.89;
  const pageIds = pages.map((_, idx) => 3 + idx * 3);
  const totalObjects = 2 + pages.length * 3;
  const chunks = [];
  const offsets = new Array(totalObjects + 1).fill(0);
  let bytePos = 0;

  const pushStr = (str) => {
    const bytes = encoder.encode(str);
    chunks.push(bytes);
    bytePos += bytes.length;
  };
  const pushBytes = (bytes) => {
    chunks.push(bytes);
    bytePos += bytes.length;
  };

  pushStr("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");

  const writeObject = (id, bodyParts) => {
    offsets[id] = bytePos;
    pushStr(`${id} 0 obj\n`);
    for (const part of bodyParts) {
      if (typeof part === "string") pushStr(part);
      else pushBytes(part);
    }
    pushStr("\nendobj\n");
  };

  writeObject(1, ["<< /Type /Catalog /Pages 2 0 R >>"]);
  writeObject(2, [`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`]);

  pages.forEach((p, idx) => {
    const pageId = 3 + idx * 3;
    const imgId = pageId + 1;
    const contentId = pageId + 2;
    const imgName = `/Im${idx + 1}`;
    const streamCmd = `q\n${PAGE_W.toFixed(2)} 0 0 ${PAGE_H.toFixed(2)} 0 0 cm\n${imgName} Do\nQ\n`;
    const streamBytes = encoder.encode(streamCmd);

    writeObject(pageId, [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W.toFixed(2)} ${PAGE_H.toFixed(2)}] ` +
      `/Resources << /XObject << ${imgName} ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>`
    ]);

    writeObject(imgId, [
      `<< /Type /XObject /Subtype /Image /Width ${p.pixelWidth} /Height ${p.pixelHeight} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode ` +
      `/DecodeParms << /Predictor 12 /Colors 3 /BitsPerComponent 8 /Columns ${p.pixelWidth} >> ` +
      `/Length ${p.compressedRgb.length} >>\nstream\n`,
      p.compressedRgb,
      "\nendstream"
    ]);

    writeObject(contentId, [
      `<< /Length ${streamBytes.length} >>\nstream\n`,
      streamBytes,
      "\nendstream"
    ]);
  });

  const xrefOffset = bytePos;
  pushStr(`xref\n0 ${totalObjects + 1}\n`);
  pushStr("0000000000 65535 f \n");
  for (let id = 1; id <= totalObjects; id += 1) {
    pushStr(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  return concatUint8Arrays(chunks);
}

function wrapTextLines(ctx, text, maxWidth) {
  const paragraphs = String(text === undefined || text === null || text === "" ? "—" : text).split(/\r?\n/);
  const lines = [];
  for (const para of paragraphs) {
    if (!para) {
      lines.push("");
      continue;
    }
    const words = para.split(/\s+/);
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        if (ctx.measureText(word).width <= maxWidth) {
          current = word;
        } else {
          // Hard-break long unspaced URLs or tokens
          let slice = "";
          for (const ch of word) {
            if (ctx.measureText(slice + ch).width > maxWidth && slice) {
              lines.push(slice);
              slice = ch;
            } else {
              slice += ch;
            }
          }
          current = slice;
        }
      }
    }
    if (current) lines.push(current);
  }
  return lines.length ? lines : ["—"];
}

function uint8ArrayToBase64(bytes) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export async function generateClientSubmissionPdf(submissionData = {}, options = {}) {
  if (typeof document === "undefined") {
    throw new Error("Client PDF generation requires a browser DOM context.");
  }

  const isLt = submissionData.submissionLang !== "en";
  const filename = buildReadablePdfFilename(submissionData);
  const compact = options && options.compact === true;
  const forceJpeg = options && options.forceJpeg === true;
  const jpegQuality = Number(options && options.jpegQuality) || (compact ? 0.84 : 0.94);

  // Logical A4 coordinate canvas (1240 x 1754); scale 2.0 produces ~300 DPI (2480 x 3508)
  const BASE_W = 1240;
  const BASE_H = 1754;
  const scale = Number(options && options.scale) || (compact ? 1.25 : 2.0);
  const W = BASE_W;
  const H = BASE_H;
  const OUT_W = Math.round(BASE_W * scale);
  const OUT_H = Math.round(BASE_H * scale);
  const PAD_X = 96;
  const CONTENT_W = W - PAD_X * 2;
  const BOTTOM_LIMIT = H - 108;
  const FONT_STACK = 'Arial, "DejaVu Sans", "Segoe UI", sans-serif';

  const palette = {
    emeraldDark: "#09140E",
    emeraldAccent: "#234632",
    mintAccent: "#7FA67E",
    oakGold: "#C2AA7E",
    tintLight: "#F4F1E6",
    rowAlt: "#F8F6EE",
    border: "#D6D1BC",
    textDark: "#1A261E",
    textMuted: "#4A5D50",
    textFaint: "#5C7163",
    passText: "#234632"
  };

  async function loadBannerLogoImage() {
    if (typeof Image === "undefined") return null;
    const candidates = [
      "/public/assets/aistudio/IMG_7102_3932b9fb.png",
      "public/assets/aistudio/IMG_7102_3932b9fb.png",
      "../public/assets/aistudio/IMG_7102_3932b9fb.png",
      "/assets/azuolynas-logo-tamsiam-fonui.png",
      "assets/azuolynas-logo-tamsiam-fonui.png",
      "../assets/azuolynas-logo-tamsiam-fonui.png"
    ];
    for (const src of candidates) {
      try {
        const img = await new Promise((resolve) => {
          const el = new Image();
          el.crossOrigin = "anonymous";
          el.onload = () => resolve({ img: el, src });
          el.onerror = () => resolve(null);
          el.src = src;
          setTimeout(() => resolve(null), 900);
        });
        if (img && img.img && img.img.naturalWidth > 0) return img;
      } catch {
        // ignore logo fallback error
      }
    }
    return null;
  }

  const renderedCanvases = [];
  let canvas = null;
  let ctx = null;
  let curY = 72;

  const createPage = () => {
    canvas = document.createElement("canvas");
    canvas.width = OUT_W;
    canvas.height = OUT_H;
    ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("2D canvas context unavailable for PDF generation.");
    }
    if (scale !== 1 && typeof ctx.scale === "function") {
      ctx.scale(scale, scale);
    }
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, W, H);
    ctx.textBaseline = "top";
    renderedCanvases.push(canvas);
    curY = 72;
  };

  const ensureSpace = (neededH) => {
    if (!ctx || curY + neededH > BOTTOM_LIMIT) {
      createPage();
    }
  };

  const bannerLogoEntry = await loadBannerLogoImage();
  createPage();

  const subId = String(submissionData.id || "—");
  const submittedFormatted = formatSubmittedTimestamp(submissionData.submittedAt || new Date().toISOString());
  const directorRoles = splitRoleNames(
    submissionData.directorFirstName,
    submissionData.directorLastName,
    submissionData.directorName || submissionData.name
  );
  const pupilFullName = `${directorRoles.first} ${directorRoles.last !== "—" ? directorRoles.last : ""}`.trim();

  // Top Banner
  const bannerTop = 68;
  const bannerH = 162;
  ctx.fillStyle = palette.emeraldDark;
  ctx.fillRect(PAD_X, bannerTop, CONTENT_W, bannerH);
  ctx.fillStyle = palette.oakGold;
  ctx.fillRect(PAD_X, bannerTop + bannerH - 6, CONTENT_W, 6);

  let headerTextX = PAD_X + 34;
  if (bannerLogoEntry && bannerLogoEntry.img) {
    try {
      const logoImg = bannerLogoEntry.img;
      const useCreamBadge = String(bannerLogoEntry.src || "").includes("IMG_7102");
      const badgeBox = 100;
      const badgeX = PAD_X + 26;
      const badgeY = bannerTop + 28;
      if (useCreamBadge) {
        const r = 12;
        ctx.beginPath();
        ctx.moveTo(badgeX + r, badgeY);
        ctx.lineTo(badgeX + badgeBox - r, badgeY);
        ctx.quadraticCurveTo(badgeX + badgeBox, badgeY, badgeX + badgeBox, badgeY + r);
        ctx.lineTo(badgeX + badgeBox, badgeY + badgeBox - r);
        ctx.quadraticCurveTo(badgeX + badgeBox, badgeY + badgeBox, badgeX + badgeBox - r, badgeY + badgeBox);
        ctx.lineTo(badgeX + r, badgeY + badgeBox);
        ctx.quadraticCurveTo(badgeX, badgeY + badgeBox, badgeX, badgeY + badgeBox - r);
        ctx.lineTo(badgeX, badgeY + r);
        ctx.quadraticCurveTo(badgeX, badgeY, badgeX + r, badgeY);
        ctx.closePath();
        ctx.fillStyle = palette.tintLight;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = palette.oakGold;
        ctx.stroke();

        const inner = 80;
        const aspect = logoImg.naturalWidth / Math.max(1, logoImg.naturalHeight);
        const drawW = aspect >= 1 ? inner : inner * aspect;
        const drawH = aspect >= 1 ? inner / aspect : inner;
        ctx.drawImage(logoImg, badgeX + (badgeBox - drawW) / 2, badgeY + (badgeBox - drawH) / 2, drawW, drawH);
        headerTextX = badgeX + badgeBox + 20;
      } else {
        const boxH = 92;
        const aspect = logoImg.naturalWidth / Math.max(1, logoImg.naturalHeight);
        const drawW = Math.min(104, boxH * aspect);
        const drawH = drawW / aspect;
        ctx.drawImage(logoImg, PAD_X + 26, bannerTop + (bannerH - drawH) / 2 - 2, drawW, drawH);
        headerTextX = PAD_X + 34 + drawW + 14;
      }
    } catch {
      // keep text-only offset
    }
  }
  const maxHeaderTextW = Math.max(260, CONTENT_W - 350 - (headerTextX - (PAD_X + 34)));

  ctx.fillStyle = palette.oakGold;
  ctx.font = `700 17px ${FONT_STACK}`;
  ctx.fillText("AISFF 2027  •  MANO PAŠAUKIMAS / MY PURPOSE", headerTextX, bannerTop + 26, maxHeaderTextW);

  ctx.fillStyle = "#DDE3D0";
  ctx.font = `700 30px ${FONT_STACK}`;
  ctx.fillText(isLt ? "OFICIALI FILMO PARAIŠKOS BYLA" : "OFFICIAL FILM SUBMISSION DOSSIER", headerTextX, bannerTop + 56, maxHeaderTextW);

  const filmSubtitle = String(submissionData.filmTitle || (isLt ? "Konkursinis filmas" : "Competition Film"));
  ctx.fillStyle = "#AEBD9F";
  ctx.font = `400 20px ${FONT_STACK}`;
  ctx.fillText(`${filmSubtitle}  •  ${pupilFullName}`, headerTextX, bannerTop + 106, maxHeaderTextW);

  // Right badge
  const badgeW = 286;
  const badgeX = PAD_X + CONTENT_W - badgeW - 28;
  ctx.fillStyle = "#102218";
  ctx.fillRect(badgeX, bannerTop + 28, badgeW, 100);
  ctx.fillStyle = palette.mintAccent;
  ctx.font = `700 15px ${FONT_STACK}`;
  ctx.fillText(isLt ? "PARAIŠKOS ID" : "SUBMISSION ID", badgeX + 20, bannerTop + 42, badgeW - 40);
  ctx.fillStyle = "#DDE3D0";
  ctx.font = `700 18px ${FONT_STACK}`;
  ctx.fillText(subId.length > 20 ? subId.slice(0, 20) + "…" : subId, badgeX + 20, bannerTop + 68, badgeW - 40);
  ctx.fillStyle = "#C2AA7E";
  ctx.font = `400 15px ${FONT_STACK}`;
  ctx.fillText(isLt ? "Kalba: LT · Vytauto pr. 50" : "Language: EN · Vytauto pr. 50", badgeX + 20, bannerTop + 96, badgeW - 40);

  curY = bannerTop + bannerH + 28;

  // 3 Metadata summary cards
  const colGap = 16;
  const cardW = (CONTENT_W - colGap * 2) / 3;
  const metaCards = [
    { label: isLt ? "PATEIKIMO DATA IR LAIKAS" : "SUBMITTED TIMESTAMP", value: submittedFormatted },
    {
      label: isLt ? "DALYVAVIMAS CEREMONIJOJE" : "CEREMONY ATTENDANCE",
      value: submissionData.attendanceType === "remote"
        ? (isLt ? "Nuotoliniu būdu" : "Remote Stream")
        : (isLt ? "Gyvai Kaune (Vytauto pr. 50)" : "In Person (Vytauto pr. 50)")
    },
    {
      label: isLt ? "ATSAKYMO TERMINAS" : "RESPONSE WINDOW",
      value: submissionData.responseTimeText || (isLt ? "Per 5 darbo dienas" : "Within 5 business days")
    }
  ];

  metaCards.forEach((item, idx) => {
    const cx = PAD_X + idx * (cardW + colGap);
    ctx.fillStyle = palette.tintLight;
    ctx.fillRect(cx, curY, cardW, 82);
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(cx, curY, cardW, 82);

    ctx.fillStyle = palette.emeraldAccent;
    ctx.font = `700 15px ${FONT_STACK}`;
    ctx.fillText(item.label, cx + 18, curY + 16, cardW - 36);
    ctx.fillStyle = palette.textDark;
    ctx.font = `700 18px ${FONT_STACK}`;
    ctx.fillText(item.value, cx + 18, curY + 44, cardW - 36);
  });
  curY += 108;

  const drawSectionTitle = (title) => {
    ensureSpace(136);
    curY += 8;
    ctx.fillStyle = palette.emeraldAccent;
    ctx.font = `700 21px ${FONT_STACK}`;
    ctx.fillText(title.toUpperCase(), PAD_X, curY, CONTENT_W);
    curY += 32;
    ctx.fillStyle = palette.mintAccent;
    ctx.fillRect(PAD_X, curY, CONTENT_W, 2.5);
    curY += 18;
  };

  const drawTwoColumnRows = (rows) => {
    const labelW = 330;
    const valW = CONTENT_W - labelW - 44;
    const lineH = 26;

    rows.forEach((row, idx) => {
      ctx.font = `${row.boldValue ? 700 : 400} 19px ${FONT_STACK}`;
      const valLines = wrapTextLines(ctx, row.value, valW);
      const rowH = Math.max(46, valLines.length * lineH + 22);
      ensureSpace(rowH + 6);

      ctx.fillStyle = idx % 2 === 0 ? "#FFFFFF" : palette.rowAlt;
      ctx.fillRect(PAD_X, curY, CONTENT_W, rowH);
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 1;
      ctx.strokeRect(PAD_X, curY, CONTENT_W, rowH);

      ctx.fillStyle = palette.textMuted;
      ctx.font = `700 18px ${FONT_STACK}`;
      ctx.fillText(row.label, PAD_X + 20, curY + 13, labelW - 12);

      ctx.fillStyle = row.accent ? palette.passText : palette.textDark;
      ctx.font = `${row.boldValue ? 700 : 400} 19px ${FONT_STACK}`;
      valLines.forEach((ln, lineIdx) => {
        ctx.fillText(ln, PAD_X + labelW + 26, curY + 13 + lineIdx * lineH);
      });

      curY += rowH;
    });
    curY += 22;
  };

  // Section 1: Creative Team
  drawSectionTitle(isLt ? "1. Kūrybinė komanda ir autoriaus kontaktai" : "1. Creative Team & Author Profile");

  const crewRoles = [
    { role: isLt ? "Režisierius / Autorius" : "Director / Author", ...directorRoles },
    { role: isLt ? "Operatorius" : "Camera Operator", ...splitRoleNames(submissionData.cameraOperatorFirstName, submissionData.cameraOperatorLastName, submissionData.cameraOperator) },
    { role: isLt ? "Idėjos autorius" : "Author of the Idea", ...splitRoleNames(submissionData.ideaAuthorFirstName, submissionData.ideaAuthorLastName, submissionData.ideaAuthor) },
    { role: isLt ? "Scenarijaus autorius" : "Screenwriter", ...splitRoleNames(submissionData.screenwriterFirstName, submissionData.screenwriterLastName, submissionData.screenwriter) }
  ];

  const col1W = 340;
  const col2W = (CONTENT_W - col1W) / 2;
  const col3W = CONTENT_W - col1W - col2W;

  ensureSpace(46 + crewRoles.length * 44);
  ctx.fillStyle = palette.emeraldAccent;
  ctx.fillRect(PAD_X, curY, CONTENT_W, 44);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `700 17px ${FONT_STACK}`;
  ctx.fillText(isLt ? "VAIDMUO" : "ROLE", PAD_X + 20, curY + 13, col1W - 28);
  ctx.fillText(isLt ? "VARDAS" : "FIRST NAME", PAD_X + col1W + 16, curY + 13, col2W - 24);
  ctx.fillText(isLt ? "PAVARDĖ" : "LAST NAME", PAD_X + col1W + col2W + 16, curY + 13, col3W - 24);
  curY += 44;

  crewRoles.forEach((cr, idx) => {
    const h = 44;
    ctx.fillStyle = idx % 2 === 0 ? "#FFFFFF" : palette.rowAlt;
    ctx.fillRect(PAD_X, curY, CONTENT_W, h);
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1;
    ctx.strokeRect(PAD_X, curY, CONTENT_W, h);

    ctx.fillStyle = palette.textMuted;
    ctx.font = `700 18px ${FONT_STACK}`;
    ctx.fillText(cr.role, PAD_X + 20, curY + 12, col1W - 28);
    ctx.fillStyle = palette.textDark;
    ctx.font = `400 19px ${FONT_STACK}`;
    ctx.fillText(cr.first, PAD_X + col1W + 16, curY + 12, col2W - 24);
    ctx.fillText(cr.last, PAD_X + col1W + col2W + 16, curY + 12, col3W - 24);
    curY += h;
  });
  curY += 16;

  drawTwoColumnRows([
    { label: isLt ? "El. pašto adresas:" : "Email Address:", value: submissionData.email, boldValue: true },
    { label: isLt ? "Amžius ir kategorija:" : "Age & Category:", value: `${submissionData.age || "—"} ${isLt ? "m." : "y/o"}  |  ${submissionData.category || "—"}` },
    { label: isLt ? "Šalis ir miestas:" : "Location (Country / City):", value: submissionData.location || submissionData.countryCity || "—" },
    { label: isLt ? "Mokykla / Kino studija:" : "School / Film Studio:", value: submissionData.institution || "—" }
  ]);

  // Section 2: Film details & synopsis
  drawSectionTitle(isLt ? "2. Filmo informacija, sinopsis ir ceremonija" : "2. Film Details, Synopsis & Ceremony");

  const filmRows = [
    { label: isLt ? "Filmo pavadinimas:" : "Film Title:", value: submissionData.filmTitle, boldValue: true },
    { label: isLt ? "Filmavimo įrenginys:" : "Filming Device:", value: submissionData.deviceModel },
    { label: isLt ? "Paraiškos statusas:" : "Application Status:", value: submissionData.status || "submitted" }
  ];
  if (submissionData.liveToken) {
    filmRows.push({ label: isLt ? "Transliacijos žetonas:" : "Live Stream Token:", value: submissionData.liveToken, boldValue: true });
    filmRows.push({ label: isLt ? "Transliacijos nuoroda:" : "Live Stream URL:", value: submissionData.liveStreamUrl || "—" });
  }
  drawTwoColumnRows(filmRows);

  // Synopsis box
  const synopsisText = String(submissionData.synopsis || "—").trim() || "—";
  ctx.font = `400 19px ${FONT_STACK}`;
  const synLines = wrapTextLines(ctx, synopsisText, CONTENT_W - 52);
  const synBoxH = Math.max(96, synLines.length * 27 + 60);
  ensureSpace(synBoxH + 18);

  ctx.fillStyle = palette.tintLight;
  ctx.fillRect(PAD_X, curY, CONTENT_W, synBoxH);
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1;
  ctx.strokeRect(PAD_X, curY, CONTENT_W, synBoxH);
  ctx.fillStyle = palette.emeraldAccent;
  ctx.fillRect(PAD_X, curY, 7, synBoxH);

  ctx.fillStyle = palette.emeraldAccent;
  ctx.font = `700 17px ${FONT_STACK}`;
  ctx.fillText(isLt ? "FILMO SINOPSIS / IDĖJA" : "FILM SYNOPSIS / CONCEPT", PAD_X + 24, curY + 16, CONTENT_W - 48);
  ctx.fillStyle = palette.textDark;
  ctx.font = `400 19px ${FONT_STACK}`;
  synLines.forEach((ln, idx) => {
    ctx.fillText(ln, PAD_X + 24, curY + 46 + idx * 27);
  });
  curY += synBoxH + 26;

  // Section 3: Technical specs
  drawSectionTitle(isLt ? "3. Vaizdo įrašo techninė specifikacija ir patikra" : "3. Video Technical Specs & Validation");

  const sourceLabel = submissionData.videoSourceType === "link"
    ? (isLt ? "Išorinė vaizdo nuoroda (URL)" : "External Video Link (URL)")
    : (isLt ? "Įkeltas vaizdo failas" : "Uploaded Video File");
  const fileSizeBytes = submissionData.videoSizeBytes || submissionData.videoFileSizeBytes || 0;
  const validationLabel = submissionData.videoValidationStatus || (isLt ? "ATITINKA REIKALAVIMUS (PASSED)" : "PASSED");

  drawTwoColumnRows([
    { label: isLt ? "Pateikimo būdas:" : "Submission Method:", value: sourceLabel },
    { label: isLt ? "Taisyklių patikra:" : "Validation Result:", value: validationLabel, accent: true, boldValue: true },
    { label: isLt ? "Failo pavadinimas:" : "File Name:", value: submissionData.videoFileName || "—" },
    { label: isLt ? "Failo dydis ir formatas:" : "File Size & Format:", value: `${formatBytes(fileSizeBytes)}${submissionData.videoMimeType ? `  (${submissionData.videoMimeType})` : ""}` },
    { label: isLt ? "Trukmė ir raiška:" : "Duration & Resolution:", value: `${submissionData.videoDurationSeconds ? `${submissionData.videoDurationSeconds} s` : "—"}  |  ${submissionData.videoResolution || "—"}` },
    { label: isLt ? "Subtitrai anglų kalba:" : "English Subtitles:", value: submissionData.hasEnglishSubtitles === false ? (isLt ? "Nepatvirtinta" : "Not confirmed") : (isLt ? "Patvirtinta (Privaloma)" : "Confirmed (Mandatory)") },
    { label: isLt ? "Vaizdo įrašo nuoroda:" : "Video URL:", value: submissionData.videoUrl || submissionData.videoLink || "—" },
    { label: isLt ? "PDF bylos pavadinimas:" : "Generated PDF Filename:", value: filename }
  ]);

  // Draw page footers & encode pages cleanly (lossless FlateDecode when supported, high-quality JPEG fallback)
  const pageCount = renderedCanvases.length;
  renderedCanvases.forEach((pgCanvas, idx) => {
    const pCtx = pgCanvas.getContext("2d");
    const footerY = H - 64;
    pCtx.fillStyle = palette.border;
    pCtx.fillRect(PAD_X, footerY - 12, CONTENT_W, 1.5);

    pCtx.fillStyle = palette.textFaint;
    pCtx.font = `400 16px ${FONT_STACK}`;
    pCtx.fillText(
      isLt
        ? "AISFF 2027 · Kauno tarptautinė gimnazija (Vytauto pr. 50, Kaunas) · azuolynasfilmfestival.lt"
        : "AISFF 2027 · Kaunas International Gymnasium (Vytauto pr. 50, Kaunas) · azuolynasfilmfestival.lt",
      PAD_X,
      footerY,
      CONTENT_W - 120
    );

    pCtx.fillStyle = palette.textMuted;
    pCtx.font = `700 16px ${FONT_STACK}`;
    const pageNumText = `${idx + 1} / ${pageCount}`;
    const numW = pCtx.measureText(pageNumText).width;
    pCtx.fillText(pageNumText, PAD_X + CONTENT_W - numW, footerY);
  });

  let pdfBytes = null;
  if (!forceJpeg && typeof CompressionStream !== "undefined") {
    try {
      const flatePages = [];
      for (const pgCanvas of renderedCanvases) {
        const pCtx = pgCanvas.getContext("2d");
        const imgData = pCtx.getImageData(0, 0, OUT_W, OUT_H);
        const filtered = pngSubFilterRgbFromImageData(imgData.data, OUT_W, OUT_H);
        const compressedRgb = await deflateBytes(filtered);
        if (!compressedRgb) {
          flatePages.length = 0;
          break;
        }
        flatePages.push({ compressedRgb, pixelWidth: OUT_W, pixelHeight: OUT_H });
      }
      if (flatePages.length === renderedCanvases.length) {
        pdfBytes = buildPdfFromFlatePages(flatePages);
      }
    } catch {
      pdfBytes = null;
    }
  }

  if (!pdfBytes) {
    const jpegPages = renderedCanvases.map((pgCanvas) => {
      const dataUrl = pgCanvas.toDataURL("image/jpeg", jpegQuality);
      const base64 = dataUrl.split(",")[1];
      return {
        jpegBytes: base64ToUint8Array(base64),
        pixelWidth: OUT_W,
        pixelHeight: OUT_H
      };
    });
    pdfBytes = buildPdfFromJpegPages(jpegPages);
  }

  const blob = new Blob([pdfBytes], { type: "application/pdf" });
  return { blob, bytes: pdfBytes, filename, pageCount };
}

/**
 * Generates a compact base64-encoded PDF attachment when within maxBytes (prefers 300 DPI lossless FlateDecode).
 */
export async function generateClientSubmissionPdfBase64(submissionData = {}, maxBytes = 500 * 1024) {
  try {
    let result = await generateClientSubmissionPdf(submissionData, { compact: false, scale: 2.0 });
    if (result && result.bytes && result.bytes.length > maxBytes) {
      result = await generateClientSubmissionPdf(submissionData, { compact: false, scale: 1.5 });
    }
    if (result && result.bytes && result.bytes.length > maxBytes) {
      result = await generateClientSubmissionPdf(submissionData, { compact: true, scale: 1.25, jpegQuality: 0.86, forceJpeg: true });
    }
    if (result && result.bytes && result.bytes.length > maxBytes) {
      result = await generateClientSubmissionPdf(submissionData, { compact: true, scale: 1.0, jpegQuality: 0.68, forceJpeg: true });
    }
    if (!result || !result.bytes || result.bytes.length > maxBytes) {
      return null;
    }
    return {
      base64: uint8ArrayToBase64(result.bytes),
      filename: result.filename,
      sizeBytes: result.bytes.length,
      pageCount: result.pageCount
    };
  } catch (err) {
    console.warn("Compact client PDF generation skipped:", err?.message || err);
    return null;
  }
}

if (typeof window !== "undefined") {
  window.FestivalPdfClient = {
    transliteratePdfSlug,
    buildReadablePdfFilename,
    buildPdfFromJpegPages,
    pngSubFilterRgbFromImageData,
    buildPdfFromFlatePages,
    generateClientSubmissionPdf,
    generateClientSubmissionPdfBase64
  };
}
