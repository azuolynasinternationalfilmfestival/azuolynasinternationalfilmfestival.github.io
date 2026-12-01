import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import express from 'express';
import jwt from 'jsonwebtoken';
import '../config.js';
import '../email-templates.js';
import { generateSubmissionPdf } from '../pdf-generator.js';

const root = path.resolve(import.meta.dirname, '..');
const admins = ['azuolynasfilmfestival@gmail.com', 'karina.brdar@gmail.com'];

const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const stripModules = (text) => text.replace(/^import .*;\n/gm, '').replace(/^export /gm, '');

function makeFirestoreFixture(initial = {}, reject = () => false) {
  const store = new Map(Object.entries(initial));
  let counter = 0;

  function apply(writes) {
    for (const [kind, ref] of writes) {
      if (reject(kind, ref.path)) throw new Error('permission-denied');
    }
    for (const [kind, ref, data, options] of writes) {
      if (kind === 'delete') {
        store.delete(ref.path);
        continue;
      }
      if (kind === 'update' && !store.has(ref.path)) {
        throw new Error('not-found');
      }
      const prev = store.get(ref.path) || {};
      const next = (kind === 'update' || options?.merge) ? { ...prev, ...data } : { ...data };
      for (const [k, v] of Object.entries(next)) {
        if (v && v.sentinel === 'increment') {
          next[k] = Number(prev[k] || 0) + Number(v.value || 1);
        } else if (v && v.sentinel === 'delete') {
          delete next[k];
        }
      }
      store.set(ref.path, next);
    }
  }

  const snapshot = (docPath) => ({
    id: docPath.split('/').at(-1),
    exists: store.has(docPath),
    data: () => store.get(docPath)
  });

  function doc(collectionName, id = `auto_${++counter}`) {
    const docPath = `${collectionName}/${id}`;
    return {
      path: docPath,
      id,
      get: async () => snapshot(docPath),
      set: async (data, options) => apply([['set', { path: docPath }, data, options]]),
      update: async (data) => apply([['update', { path: docPath }, data]]),
      delete: async () => apply([['delete', { path: docPath }]])
    };
  }

  function collection(name, filters = []) {
    const query = {
      doc: (id) => doc(name, id),
      add: async (data) => {
        const ref = doc(name);
        await ref.set(data);
        return ref;
      },
      where: (key, _op, value) => collection(name, [...filters, [key, value]]),
      orderBy: () => query,
      limit: () => query,
      get: async () => ({
        docs: [...store.keys()]
          .filter((p) => p.startsWith(name + '/') && filters.every(([k, v]) => store.get(p)?.[k] === v))
          .map(snapshot)
      })
    };
    return query;
  }

  function batch() {
    const writes = [];
    return {
      set: (ref, data, opts) => writes.push(['set', ref, data, opts]),
      update: (ref, data) => writes.push(['update', ref, data]),
      delete: (ref) => writes.push(['delete', ref]),
      commit: async () => apply(writes)
    };
  }

  const database = {
    collection,
    batch,
    runTransaction: async (fn) => {
      const tx = batch();
      tx.get = (ref) => ref.get();
      await fn(tx);
      await tx.commit();
    }
  };

  return { store, database };
}

function makeFormContext({ lang = 'lt', consentSubtitlesChecked = true, videoMode = 'upload', reject } = {}) {
  const { store, database } = makeFirestoreFixture({}, reject);
  const elements = new Map();
  const toasts = [];
  const uploads = [];

  function element(id) {
    if (!elements.has(id)) {
      const classes = new Set(id === 'formSuccessDisplay' ? ['d-none'] : []);
      elements.set(id, {
        value: '',
        checked: false,
        disabled: false,
        style: {},
        textContent: '',
        innerHTML: '',
        handlers: {},
        classList: {
          add: (c) => classes.add(c),
          remove: (c) => classes.delete(c),
          contains: (c) => classes.has(c),
          toggle: (c, force) => {
            const on = force !== undefined ? Boolean(force) : !classes.has(c);
            if (on) classes.add(c); else classes.delete(c);
            return on;
          }
        },
        addEventListener(ev, fn) { this.handlers[ev] = fn; },
        reset() { this.wasReset = true; },
        scrollIntoView() {}
      });
    }
    return elements.get(id);
  }

  const consentBoxOther = { checked: true };
  const consentSubtitlesEl = element('consentEnglishSubtitles');
  consentSubtitlesEl.checked = consentSubtitlesChecked;

  const initialFields = {
    participantName: 'Austėja Vaitkutė',
    directorFirstName: 'Austėja',
    directorLastName: 'Vaitkutė',
    cameraOperatorFirstName: 'Cam',
    cameraOperatorLastName: 'Op',
    participantEmail: 'austeja@example.lt',
    participantAge: '15',
    participantCategory: 'II kategorija (14–18 m.)',
    countryCity: 'Kaunas, Lietuva',
    institution: 'Kauno tarptautinė gimnazija',
    filmTitle: 'Mano Kelias',
    deviceModel: 'iPhone 15',
    synopsis: 'Trumpametražis filmas apie savo pašaukimo paieškas.'
  };
  Object.entries(initialFields).forEach(([k, v]) => { element(k).value = v; });

  const document = {
    getElementById: element,
    querySelector: (sel) => {
      if (sel === 'input[name="attendanceType"]:checked') return { value: 'remote' };
      return null;
    },
    querySelectorAll: (sel) => {
      if (sel === '.consent-list input[type="checkbox"]') {
        return [consentBoxOther, consentSubtitlesEl];
      }
      return [];
    },
    createElement: () => ({ duration: 95, videoWidth: 1280, videoHeight: 720, onloadedmetadata: null, onerror: null })
  };

  class MockURL extends URL {
    static createObjectURL() { return 'blob:mock-video'; }
    static revokeObjectURL() {}
  }

  const ctx = vm.createContext({
    console,
    crypto,
    URL: MockURL,
    document,
    location: { origin: 'https://www.azuolynasfilmfestival.lt' },
    firestoreDb: database,
    showToast: (message, type) => toasts.push({ message, type }),
    FestivalApi: { hasServer: async () => false },
    firebase: {
      firestore: Object.assign(() => database, {
        FieldValue: {
          serverTimestamp: () => ({ sentinel: 'timestamp' }),
          delete: () => ({ sentinel: 'delete' })
        },
        Timestamp: {
          fromMillis: (ms) => ({ toMillis: () => ms })
        }
      })
    },
    storage: {
      ref: (storagePath) => ({
        put: (file) => ({
          snapshot: { ref: { getDownloadURL: async () => `https://storage.example.test/${storagePath}` } },
          on: (_ev, _progress, _error, complete) => uploads.push({ storagePath, file, complete })
        })
      })
    }
  });
  ctx.window = ctx;
  ctx.window.FestivalPdfClient = {
    generateClientSubmissionPdf: async () => ({
      filename: 'AISFF_Mano_Kelias.pdf',
      base64: Buffer.from('%PDF-1.4\n%Mock').toString('base64'),
      sizeBytes: 240,
      blob: new Blob(['%PDF-1.4\n'], { type: 'application/pdf' })
    })
  };

  vm.runInContext(read('email-templates.js'), ctx);
  vm.runInContext(read('js/mail-client.js'), ctx);

  ctx.VIDEO_VALIDATION_RULES = globalThis.VIDEO_VALIDATION_RULES;
  const html = read(`${lang}/index.html`);
  const start = html.indexOf('    let pendingSubmission = null;');
  assert.ok(start > 0, `Form inline handler missing in ${lang}/index.html`);
  vm.runInContext(html.slice(start, html.indexOf('</script>', start)), ctx);

  if (videoMode === 'upload') {
    vm.runInContext(
      `videoSourceType = "upload"; verifiedVideoFile = { name: "mano_filmas.mp4", type: "video/mp4", size: 4096000 }; videoDurationSeconds = 95; videoFileMeta = { fileName: "mano_filmas.mp4", mimeType: "video/mp4", sizeBytes: 4096000, width: 1280, height: 720, resolution: "1280x720" };`,
      ctx
    );
  } else {
    vm.runInContext(
      `videoSourceType = "link"; verifiedVideoLink = "https://youtu.be/dQw4w9WgXcQ"; videoValidationError = "";`,
      ctx
    );
  }

  return {
    ctx,
    store,
    toasts,
    uploads,
    consentSubtitlesEl,
    submit: () => element('submissionForm').handlers.submit({ preventDefault() {} }),
    finishUpload: () => Promise.all(uploads.map((u) => u.complete()))
  };
}

async function serverRbFixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'festival-rbac-'));
  fs.mkdirSync(path.join(dir, 'data'));
  fs.writeFileSync(path.join(dir, 'data/users.json'), JSON.stringify({
    users: [
      { email: admins[0], uid: 'admin-1', role: 'admin', status: 'active' },
      { email: 'judge@example.test', uid: 'judge-1', role: 'judge', status: 'active' },
      { email: 'outsider@example.test', uid: 'outsider-1', role: 'viewer', status: 'active' },
      { email: 'suspended@example.test', uid: 'susp-1', role: 'judge', status: 'suspended' }
    ]
  }));
  fs.writeFileSync(path.join(dir, 'data/settings.json'), JSON.stringify({ votingActive: true }));

  const externalFetch = async (url, opts = {}) => {
    if (url.startsWith('https://identitytoolkit.googleapis.com/')) {
      const idToken = JSON.parse(opts.body).idToken;
      const email = idToken.startsWith('fixture:') ? idToken.slice(8) : null;
      return new Response(JSON.stringify(email ? { users: [{ email, localId: 'auth_' + email }] } : {}), { status: email ? 200 : 400 });
    }
    if (url.startsWith('https://firestore.googleapis.com/')) {
      return new Response(JSON.stringify({}), { status: 200 });
    }
    throw new Error(`Unexpected external fetch: ${url}`);
  };

  const source = read('server.js');
  const code = source
    .replace(/^import .*;\n/gm, '')
    .replace(/^export /gm, '')
    .replace('fileURLToPath(import.meta.url)', JSON.stringify(path.join(dir, 'server.js')));
  const body = code.slice(0, code.lastIndexOf('app.listen('));
  const create = new Function(
    'dotenv', 'express', 'path', 'fs', 'crypto', 'fileURLToPath', 'jwt', 'nodemailer',
    'generateSubmissionPdf', 'process', 'fetch', 'console',
    body + '\nreturn { app };'
  );
  const server = create(
    { config() {} }, express, path, fs, crypto, fileURLToPath, jwt,
    { createTransport: () => ({ sendMail: async () => ({ messageId: 'ok' }) }) },
    generateSubmissionPdf,
    { ...process, on() {}, env: { PORT: '0', JWT_SECRET: 'test-secret', FIREBASE_PROJECT_ID: 'demo', FIREBASE_API_KEY: 'key' }, cwd: () => dir },
    externalFetch,
    { log() {}, warn() {}, error() {} }
  );
  const listener = server.app.listen(0, '127.0.0.1');
  await once(listener, 'listening');
  const base = `http://127.0.0.1:${listener.address().port}`;
  t.after(async () => {
    listener.closeAllConnections();
    await new Promise((resolve) => listener.close(resolve));
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return {
    req: (route, email, payload) => fetch(base + route, {
      method: payload !== undefined ? 'POST' : 'GET',
      headers: {
        ...(email ? { Authorization: `Bearer fixture:${email}` } : {}),
        ...(payload !== undefined ? { 'Content-Type': 'application/json' } : {})
      },
      body: payload !== undefined ? JSON.stringify(payload) : undefined
    })
  };
}

// ============================================================================
// 1. SUBMISSION + MANDATORY ENGLISH SUBTITLES + VIDEO UPLOAD + EMAILS
// ============================================================================

test('Mandatory English subtitles requirement is enforced across forms, config, 2027 pages, FAQ, PDF & rules', async () => {
  for (const lang of ['lt', 'en']) {
    const indexHtml = read(`${lang}/index.html`);
    assert.ok(indexHtml.includes('id="dynRule4"'), `${lang}/index.html missing dynRule4`);
    assert.ok(indexHtml.includes('id="consentEnglishSubtitles" required'), `${lang}/index.html missing required #consentEnglishSubtitles`);

    const f2027 = read(`${lang}/azuolynas-fest-2027.html`);
    assert.match(f2027, /subtitr|subtitle/i, `${lang}/azuolynas-fest-2027.html must display English subtitles rule`);

    const faqHtml = read(`${lang}/faq.html`);
    assert.match(faqHtml, /id="badgeAll"[^>]*>12</, `${lang}/faq.html #badgeAll should be 12`);
    assert.match(faqHtml, /id="badgeRuntime"[^>]*>3</, `${lang}/faq.html #badgeRuntime should be 3`);
    assert.match(faqHtml, /subtitr|English subtitles/i, `${lang}/faq.html missing subtitles Q&A`);
  }

  const configText = read('config.js');
  const initText = read('js/firebase-init.js');
  assert.match(configText, /rule4:\s*["'][^"']*subtitr/i);
  assert.match(initText, /rule4:\s*["'][^"']*subtitr/i);

  const pdfClient = read('js/submission-pdf-client.js');
  assert.match(pdfClient, /Subtitrai anglų kalba:|English Subtitles:/);

  // Submitting without checking the English subtitles checkbox must be rejected client-side
  const blocked = makeFormContext({ lang: 'lt', consentSubtitlesChecked: false, videoMode: 'link' });
  await blocked.submit();
  assert.ok(blocked.toasts.some((t) => t.type === 'error'), 'Unchecked subtitles consent must show error toast');
  assert.equal([...blocked.store.keys()].filter((k) => k.startsWith('submissions/')).length, 0);

  // Checking English subtitles and uploading a video creates submission, remote live viewer pass, and 2 email docs (applicant + organizer)
  const okForm = makeFormContext({ lang: 'lt', consentSubtitlesChecked: true, videoMode: 'upload' });
  const submitPromise = okForm.submit();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(okForm.uploads.length, 1, 'Storage put() must be invoked for uploaded film');
  assert.match(okForm.uploads[0].storagePath, /^submissions\/\d+_[A-Za-z0-9_]+\.mp4$/);
  await okForm.finishUpload();
  await submitPromise;

  const subKeys = [...okForm.store.keys()].filter((k) => k.startsWith('submissions/'));
  assert.equal(subKeys.length, 1);
  const subRecord = okForm.store.get(subKeys[0]);
  assert.equal(subRecord.hasEnglishSubtitles, true);
  assert.equal(subRecord.videoMimeType, 'video/mp4');
  assert.equal(subRecord.videoDurationSeconds, 95);

  const mailKeys = [...okForm.store.keys()].filter((k) => k.startsWith('mail/'));
  assert.equal(mailKeys.length, 2, 'Applicant confirmation and organizer notification must be queued');
  const viewerKeys = [...okForm.store.keys()].filter((k) => k.startsWith('live_viewers/'));
  assert.equal(viewerKeys.length, 1, 'Remote participant must get live_viewers token');
});

test('MailClient rejects queue failures cleanly and falls back without crashing when PDF attachment fails', async () => {
  const { database, store } = makeFirestoreFixture();
  const ctx = vm.createContext({
    console,
    crypto,
    location: { origin: 'https://www.azuolynasfilmfestival.lt' },
    FestivalApi: { hasServer: async () => false },
    firebase: {
      firestore: {
        FieldValue: { serverTimestamp: () => ({ sentinel: 'ts' }) },
        Timestamp: { fromMillis: (ms) => ({ ms }) }
      }
    }
  });
  ctx.window = ctx;
  ctx.window.FestivalPdfClient = {
    generateClientSubmissionPdf: async () => { throw new Error('Canvas unavailable'); }
  };
  vm.runInContext(read('email-templates.js'), ctx);
  vm.runInContext(read('js/mail-client.js'), ctx);

  const sub = ctx.window.MailClient.createSubmission(database, {
    name: 'Jonas Petraitis',
    email: 'jonas@example.lt',
    filmTitle: 'Svajonė',
    hasEnglishSubtitles: true,
    attendanceType: 'in_person',
    submissionLang: 'lt'
  });
  const res = await ctx.window.MailClient.submit(database, sub);
  assert.equal(res.success, true, 'Emails must still queue gracefully even if client PDF generation fails');
  assert.equal(res.queued, true);
  assert.equal([...store.keys()].filter((k) => k.startsWith('mail/')).length, 2);

  // Now simulate Firestore permission error during mail queue write
  const deniedFixture = makeFirestoreFixture({}, (kind, p) => p.startsWith('mail/'));
  const subDenied = ctx.window.MailClient.createSubmission(deniedFixture.database, {
    name: 'Jonas Petraitis',
    email: 'jonas@example.lt',
    filmTitle: 'Svajonė 2',
    attendanceType: 'in_person',
    submissionLang: 'en'
  });
  await assert.rejects(() => ctx.window.MailClient.submit(deniedFixture.database, subDenied), /permission-denied|not recorded/);
});

test('Content image upload rejects cleanly on Storage failure with no insecure base64 fallback', async () => {
  const ctx = vm.createContext({
    console,
    setTimeout,
    clearTimeout,
    document: { getElementById: () => null, querySelectorAll: () => [] },
    window: null,
    DEFAULT_CONTENT: {},
    firebase: {},
    auth: null,
    db: null,
    showToast: () => {},
    storage: {
      ref: () => ({
        put: () => { throw new Error('storage/unauthorized'); }
      })
    },
    FileReader: class {
      readAsDataURL() {
        throw new Error('Base64 fallback must NOT run when Storage fails');
      }
    }
  });
  ctx.window = ctx;
  const contentSrc = stripModules(read('js/content.js')) + '\nreturn { uploadSingleImage };';
  const { uploadSingleImage } = new Function(...Object.keys(ctx), contentSrc)(...Object.values(ctx));
  await assert.rejects(() => uploadSingleImage({ name: 'poster.jpg', type: 'image/jpeg' }, 'heroImage'), /storage\/unauthorized/);
});

// ============================================================================
// 2. VIDEO VALIDATION RULES
// ============================================================================

test('VIDEO_VALIDATION_RULES in lt/index.html & en/index.html validates formats, duration <=180s, resolution, and host allowlist', async () => {
  for (const lang of ['lt', 'en']) {
    const { ctx } = makeFormContext({ lang, consentSubtitlesChecked: true, videoMode: 'link' });
    const rules = vm.runInContext('VIDEO_VALIDATION_RULES', ctx);
    assert.equal(rules.maxDurationSeconds, 180);
    assert.deepEqual([...rules.allowedExtensions], ['mp4', 'mov', 'webm']);
    assert.ok(rules.minWidth === 320 && rules.minHeight === 240);
    assert.ok(rules.allowedLinkHosts.includes('youtu.be') && rules.allowedLinkHosts.includes('vimeo.com'));

    // Empty 0-byte video rejected
    ctx.validateSelectedVideoFile({ name: 'empty.mp4', type: 'video/mp4', size: 0 });
    assert.ok(vm.runInContext('videoValidationError', ctx).length > 0);
    assert.equal(vm.runInContext('verifiedVideoFile', ctx), null);

    // Unsupported extension rejected
    ctx.validateSelectedVideoFile({ name: 'clip.avi', type: 'video/x-msvideo', size: 10240 });
    assert.ok(vm.runInContext('videoValidationError', ctx).length > 0);
    assert.equal(vm.runInContext('verifiedVideoFile', ctx), null);

    // Non-HTTPS or untrusted platform link rejected; HTTPS YouTube and direct .mp4 accepted
    assert.equal(ctx.validateVideoLinkValue('http://youtube.com/watch?v=123').valid, false);
    assert.equal(ctx.validateVideoLinkValue('https://evil.example.org/watch?v=123').valid, false);
    assert.equal(ctx.validateVideoLinkValue('https://www.youtube.com/watch?v=dQw4w9WgXcQ').valid, true);
    assert.equal(ctx.validateVideoLinkValue('https://cdn.example.org/film.mp4').valid, true);
  }
});

// ============================================================================
// 3. VOTING SINGLE-VOTE ENFORCEMENT & VOTE INCREMENT
// ============================================================================

test('Voting enforces single vote per visitor device and updates votesCount monotonically', async () => {
  const { database, store } = makeFirestoreFixture({
    'submissions/film_a': { filmTitle: 'Filmas A', inVoting: true, votesCount: 4, votes: 4 },
    'submissions/film_b': { filmTitle: 'Filmas B', inVoting: true, votesCount: 2, votes: 2 }
  });

  const voteTx = async (filmId) => {
    const ref = database.collection('submissions').doc(filmId);
    await database.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const cur = Number(snap.data().votesCount || 0);
      tx.update(ref, { votesCount: cur + 1, votes: cur + 1 });
    });
    await database.collection('votes').add({ filmId, votedAt: { sentinel: 'ts' } });
  };

  await voteTx('film_a');
  assert.equal(store.get('submissions/film_a').votesCount, 5);
  assert.equal(store.get('submissions/film_a').votes, 5);
  assert.equal([...store.keys()].filter((k) => k.startsWith('votes/')).length, 1);

  const votingHtml = read('voting.html');
  assert.match(votingHtml, /localStorage\.getItem|asiff_voted/);
  assert.match(votingHtml, /firebase\.firestore\.FieldValue\.increment\(1\)|runTransaction/);
});

// ============================================================================
// 4. RBAC: ADMIN vs JUDGE vs OUTSIDER (Client + Server + Rules Policy)
// ============================================================================

test('RBAC: admin, judge, and outsider permissions work consistently across client UI and Express server', async (t) => {
  // 4a. Server RBAC checks
  const srv = await serverRbFixture(t);

  // Outsider / unauthenticated / viewer / suspended
  assert.equal((await srv.req('/api/admin/users')).status, 401);
  assert.equal((await srv.req('/api/admin/users', 'outsider@example.test')).status, 403);
  assert.equal((await srv.req('/api/admin/judge-evaluations', 'outsider@example.test')).status, 403);
  assert.equal((await srv.req('/api/admin/judge-evaluation', 'outsider@example.test', { filmId: 'f1', scores: { creativity: 9 } })).status, 403);
  assert.equal((await srv.req('/api/admin/judge-evaluations', 'suspended@example.test')).status, 403);

  // Active Judge: CAN view submissions & save judge evaluations, CANNOT manage users, settings, or delete submissions
  assert.equal((await srv.req('/api/admin/submissions', 'judge@example.test')).status, 200);
  assert.equal((await srv.req('/api/admin/judge-evaluations', 'judge@example.test')).status, 200);
  const evalSave = await srv.req('/api/admin/judge-evaluation', 'judge@example.test', {
    filmId: 'f1', filmTitle: 'Test Film', judgeEmail: 'judge@example.test',
    scores: { creativity: 9, directing: 8, cinematography: 9, sound: 8, impact: 10 }, notes: 'Puikus darbas'
  });
  assert.equal(evalSave.status, 200);
  assert.equal((await srv.req('/api/admin/users', 'judge@example.test')).status, 403);
  assert.equal((await srv.req('/api/admin/settings', 'judge@example.test', { votingActive: false })).status, 403);
  assert.equal((await srv.req('/api/admin/submissions/delete', 'judge@example.test', { id: 'f1' })).status, 403);
  assert.equal((await srv.req('/api/settings', 'judge@example.test', { votingActive: false })).status, 403);

  // Superadmin: full access including users & settings
  assert.equal((await srv.req('/api/admin/users', admins[0])).status, 200);
  assert.equal((await srv.req('/api/admin/settings', admins[0], { selectedYear: '2027' })).status, 200);

  // 4b. Client auth & UI visibility checks for Judge vs Outsider
  const makeDom = () => {
    const els = new Map();
    const getElementById = (id) => {
      if (!els.has(id)) {
        const classes = new Set(['d-none']);
        els.set(id, {
          value: '', textContent: '', style: {},
          classList: {
            add: (c) => classes.add(c),
            remove: (c) => classes.delete(c),
            contains: (c) => classes.has(c),
            toggle: (c, force) => (force === undefined ? !classes.has(c) : force) ? (classes.add(c), true) : (classes.delete(c), false)
          },
          addEventListener() {}, setAttribute() {}, reset() {}, focus() {}, click() {}
        });
      }
      return els.get(id);
    };
    return { readyState: 'loading', addEventListener() {}, getElementById, querySelector: () => null };
  };

  // Judge gets into panel as judge, but cannot see tabUsersBtn
  {
    let authCb, acceptedUser, signedOut = false;
    const document = makeDom();
    const session = new Map();
    const judgeUser = { email: 'judge@example.test', uid: 'judge-1' };
    const auth = { currentUser: judgeUser, onAuthStateChanged: (cb) => { authCb = cb; }, signOut: () => { signedOut = true; } };
    const db = {
      collection: () => ({
        doc: () => ({
          get: async () => ({ exists: true, data: () => ({ role: 'judge', status: 'active' }) }),
          set: async () => {}
        })
      })
    };
    const initAuth = new Function(
      'defaultAuth', 'getFirebaseAuth', 'db', 'AUTHORIZED_ADMIN_EMAILS', 'PRIMARY_SUPERADMIN_EMAIL',
      'auth', 'document', 'window', 'sessionStorage', 'showToast', 'setTimeout',
      stripModules(read('js/auth.js')) + '\nreturn initAuth;'
    )(auth, () => auth, db, admins, admins[0], auth, document, { location: { search: '' } },
      { setItem: (k, v) => session.set(k, v), getItem: (k) => session.get(k), removeItem: (k) => session.delete(k) }, () => {}, () => 0);
    initAuth({ onLoginSuccess: (u) => { acceptedUser = u; } });
    await authCb(judgeUser);
    assert.equal(signedOut, false);
    assert.equal(acceptedUser, judgeUser);
    assert.equal(session.get('admin_user_role'), 'judge');

    const evalUsersAccess = new Function(
      'db', 'auth', 'PRIMARY_SUPERADMIN_EMAIL', 'AUTHORIZED_ADMIN_EMAILS', 'document',
      stripModules(read('js/users.js')) + '\nreturn evaluateUserManagementAccess;'
    )(null, null, admins[0], admins, document);
    assert.equal(await evalUsersAccess(judgeUser), false);
    assert.equal(document.getElementById('tabUsersBtn').classList.contains('d-none'), true);
  }

  // Outsider is immediately signed out from admin panel
  {
    let authCb, acceptedUser = null, signedOut = false;
    const document = makeDom();
    const outsider = { email: 'stranger@example.test', uid: 'stranger-1' };
    const auth = { currentUser: outsider, onAuthStateChanged: (cb) => { authCb = cb; }, signOut: () => { signedOut = true; } };
    const db = {
      collection: () => ({
        doc: () => ({ get: async () => ({ exists: false, data: () => null }) })
      })
    };
    const initAuth = new Function(
      'defaultAuth', 'getFirebaseAuth', 'db', 'AUTHORIZED_ADMIN_EMAILS', 'PRIMARY_SUPERADMIN_EMAIL',
      'auth', 'document', 'window', 'sessionStorage', 'showToast', 'setTimeout',
      stripModules(read('js/auth.js')) + '\nreturn initAuth;'
    )(auth, () => auth, db, admins, admins[0], auth, document, { location: { search: '' } },
      { setItem() {}, getItem: () => null, removeItem() {} }, () => {}, () => 0);
    initAuth({ onLoginSuccess: (u) => { acceptedUser = u; } });
    await authCb(outsider);
    assert.equal(signedOut, true);
    assert.equal(acceptedUser, null);
    assert.equal(document.getElementById('panelSection').classList.contains('d-none'), true);
  }
});

test('Hardened firestore.rules and storage.rules close /submissions read, judge write escalation, and unverified user lookup', () => {
  const fsRules = read('firestore.rules');
  const stRules = read('storage.rules');

  // Firestore rules policy checks
  assert.match(fsRules, /function isSuperAdmin\(\)/);
  assert.match(fsRules, /function isJudge\(\)/);
  assert.match(fsRules, /\!\('hasEnglishSubtitles' in incoming\(\)\) \|\| incoming\(\)\.hasEnglishSubtitles is bool/);
  assert.match(fsRules, /request\.auth\.token\.email_verified == true &&[\s\S]*resource\.data\.email == request\.auth\.token\.email\.lower\(\)/);
  assert.match(fsRules, /existing\(\)\.email\.lower\(\) == request\.auth\.token\.email\.lower\(\) &&[\s\S]*incoming\(\)\.uid == request\.auth\.uid/);
  assert.match(fsRules, /match \/judge_evaluations\/\{evaluationId\}[\s\S]*allow create, update: if isJudge\(\) \|\| isSuperAdmin\(\);[\s\S]*allow delete: if isSuperAdmin\(\);/);

  // Storage rules policy checks: NO allow read: if true on /submissions, NO || isSignedIn() on content/archive/default
  const submissionsBlock = stRules.match(/match \/submissions\/\{fileName\}\s*\{[\s\S]*?\}/)?.[0] || '';
  assert.ok(submissionsBlock, 'storage.rules missing /submissions block');
  assert.doesNotMatch(submissionsBlock, /allow read:\s*if\s+true/);
  assert.match(submissionsBlock, /allow read:\s*if\s+isTopAdmin\(\)\s*\|\|\s*isJudge\(\)/);
  assert.doesNotMatch(stRules, /allow write,\s*delete:\s*if\s+isTopAdmin\(\)\s*\|\|\s*isSignedIn\(\)/);
});

// ============================================================================
// 5. FIREBASE APP CHECK (MONITORING ONLY, ZERO SECRETS, REST HEADERS)
// ============================================================================

test('Firebase App Check is prepared in monitoring mode with zero secrets across SDKs and direct REST pages', async () => {
  const appletCfg = JSON.parse(read('firebase-applet-config.json'));
  assert.equal(typeof appletCfg.recaptchaSiteKey, 'string');
  assert.equal(appletCfg.recaptchaSiteKey, '');

  const adminHtml = read('admin.html');
  assert.match(adminHtml, /firebase-app-check-compat\.js/);

  for (const rel of ['config.js', 'js/firebase-init.js', 'js/firebase-public-lazy.js', 'live.html', 'stream-overlay.html']) {
    const src = read(rel);
    assert.doesNotMatch(src, /RECAPTCHA_SECRET|BEGIN PRIVATE KEY|appCheckSecret/i, `${rel} must contain no secret keys`);
  }

  // Test compat App Check helper when siteKey is empty (fail-open monitoring) vs set (activates ReCaptchaV3 key)
  let activatedKey = null;
  const ctxCompat = vm.createContext({
    console,
    setTimeout,
    clearTimeout,
    window: null,
    firebase: {
      apps: [],
      initializeApp() { this.apps.push({}); },
      firestore: Object.assign(() => ({}), {}),
      auth: () => ({}),
      storage: () => ({}),
      appCheck: () => ({
        activate(k, autoRefresh) { activatedKey = { k, autoRefresh }; },
        getToken: async () => ({ token: 'mock-ac-token-123' })
      })
    }
  });
  ctxCompat.window = ctxCompat;
  vm.runInContext(read('config.js'), ctxCompat);
  assert.equal(activatedKey, null, 'Empty recaptchaSiteKey must NOT attempt App Check activation');
  assert.equal(await ctxCompat.getFirebaseAppCheckToken(), 'mock-ac-token-123');

  ctxCompat.FIREBASE_APPCHECK_SITE_KEY = '6LcMockSiteKeyPublic0000000000000';
  ctxCompat.initFirebaseAppCheck();
  assert.deepEqual(activatedKey, { k: '6LcMockSiteKeyPublic0000000000000', autoRefresh: true });

  // Verify stream-overlay.html and live.html both load config/public-lazy and pass X-Firebase-AppCheck on REST calls when token exists
  const liveHtml = read('live.html');
  const overlayHtml = read('stream-overlay.html');
  assert.match(liveHtml, /config\.min\.js/);
  assert.match(liveHtml, /js\/firebase-public-lazy\.min\.js/);
  assert.match(liveHtml, /X-Firebase-AppCheck/);
  assert.match(overlayHtml, /config\.min\.js/);
  assert.match(overlayHtml, /js\/firebase-public-lazy\.min\.js/);
  assert.match(overlayHtml, /X-Firebase-AppCheck/);

  // Execute stream-overlay.html fetchFirestoreWithAppCheck in VM with and without App Check token
  const restRequests = [];
  const overlayScript = overlayHtml.slice(overlayHtml.indexOf('const FS_BASE ='), overlayHtml.lastIndexOf('</script>'));
  const ctxOverlay = vm.createContext({
    console,
    Headers,
    document: { readyState: 'loading', getElementById: () => null, addEventListener() {} },
    setInterval: () => 0,
    FestivalFirebasePublic: { getAppCheckToken: async () => null },
    FestivalApi: { hasServer: async () => false },
    fetch: async (url, opts) => {
      restRequests.push({ url, appCheck: opts?.headers?.get ? opts.headers.get('X-Firebase-AppCheck') : null });
      return { ok: false, status: 404, json: async () => ({}) };
    }
  });
  ctxOverlay.window = ctxOverlay;
  vm.runInContext(overlayScript, ctxOverlay);

  await ctxOverlay.fetchFirestoreWithAppCheck('https://firestore.googleapis.com/v1/test');
  const req1 = restRequests.find((r) => r.url.endsWith('/v1/test'));
  assert.ok(req1);
  assert.equal(req1.appCheck, null, 'Without App Check token (monitoring no key), REST request still runs cleanly');

  ctxOverlay.FestivalFirebasePublic.getAppCheckToken = async () => 'appcheck-jwt-sample';
  await ctxOverlay.fetchFirestoreWithAppCheck('https://firestore.googleapis.com/v1/test2');
  const req2 = restRequests.find((r) => r.url.endsWith('/v1/test2'));
  assert.ok(req2);
  assert.equal(req2.appCheck, 'appcheck-jwt-sample', 'With App Check token, X-Firebase-AppCheck header is attached');
});

// ============================================================================
// 6. PER-MEMBER JURY EVALUATIONS, INDEPENDENT RANKINGS & PUBLIC JURY SHOWCASE
// ============================================================================

test('Jury system supports independent per-member scores, separate jury/audience ranks, and showOnSite showcase rules', async () => {
  const { database, store } = makeFirestoreFixture({
    'submissions/film_1': { id: 'film_1', filmTitle: 'Geriausias Žiūrovams', category: 'Category II (14-18)', status: 'final', votesCount: 40, inVoting: true },
    'submissions/film_2': { id: 'film_2', filmTitle: 'Komisijos Favoritas', category: 'Category II (14-18)', status: 'final', votesCount: 5, inVoting: true },
    'jury_members/j_a': { id: 'j_a', name: 'Aistė K.', role: 'Režisierė', showOnSite: true, order: 2 },
    'jury_members/j_b': { id: 'j_b', name: 'Tomas M.', role: 'Operatorius', showOnSite: true, order: 1 },
    'jury_members/j_hidden': { id: 'j_hidden', name: 'Vidinis Teisėjas', role: 'Komisija', showOnSite: false, order: 3 }
  });

  const elements = new Map();
  const makeEl = (id) => {
    if (!elements.has(id)) {
      const classes = new Set(id === 'judgeEvalModal' || id === 'jurySection' ? ['d-none'] : []);
      elements.set(id, {
        id,
        value: '',
        innerHTML: '',
        textContent: '',
        disabled: false,
        className: '',
        style: {},
        classList: {
          add: (c) => classes.add(c),
          remove: (c) => classes.delete(c),
          contains: (c) => classes.has(c),
          toggle: (c, f) => (f === undefined ? !classes.has(c) : f) ? (classes.add(c), true) : (classes.delete(c), false)
        },
        addEventListener() {},
        querySelectorAll: () => []
      });
    }
    return elements.get(id);
  };
  const docMock = { getElementById: makeEl, querySelectorAll: () => [] };
  const sessionMock = {
    getItem: (k) => (k === 'admin_user_role' ? 'admin' : k === 'admin_user_email' ? admins[0] : ''),
    setItem() {},
    removeItem() {}
  };
  const submissionsList = [
    store.get('submissions/film_1'),
    store.get('submissions/film_2')
  ];
  const juryList = [
    store.get('jury_members/j_b'),
    store.get('jury_members/j_a'),
    store.get('jury_members/j_hidden')
  ];

  const vaCode = stripModules(read('js/voting-analytics.js')) +
    '\nreturn { initVotingAnalytics, openJudgeEvalModal, handleSaveJudgeEvaluation, loadVotingAnalytics, renderVotingLeaderboard, resolveEvaluatorKey, findMemberEvaluation };';

  const va = new Function(
    'db', 'showToast', 'getSubmissionsList', 'getSubmissionYear', 'getJuryMembersList', 'getJuryPrivateMap',
    'document', 'window', 'sessionStorage', 'firebase', 'fetch',
    vaCode
  )(
    database,
    () => {},
    () => submissionsList,
    () => '2027',
    () => juryList,
    () => ({ j_a: { email: 'aiste@example.lt' }, j_b: { email: 'tomas@example.lt' } }),
    docMock,
    { addEventListener() {}, dispatchEvent() {}, FestivalApi: { hasServer: async () => false } },
    sessionMock,
    undefined,
    async () => ({ ok: false })
  );

  // Neutral sliders when no evaluation exists yet
  va.openJudgeEvalModal(submissionsList[1], { memberKey: 'j_a' });
  assert.equal(makeEl('judgeEvalStatusBadge').textContent, 'Dar neįvertinta');
  assert.equal(String(makeEl('scoreCreativity').value), '5');

  // Save evaluation for Jury Member A (avg 9.0)
  ['scoreCreativity', 'scoreDirecting', 'scoreCamera', 'scoreSound', 'scoreImpact'].forEach((id) => {
    makeEl(id).value = '9';
  });
  await va.handleSaveJudgeEvaluation();
  assert.ok(store.has('judge_evaluations/film_2__j_a'), 'Evaluation doc ID must scope by filmId and member evalKey');

  // Switch to Jury Member B on same film -> must still start unevaluated (5), NOT prefilled with Member A's 9s
  makeEl('judgeEvalMemberSelect').value = 'j_b';
  va.openJudgeEvalModal(submissionsList[1], { memberKey: 'j_b' });
  assert.equal(makeEl('judgeEvalStatusBadge').textContent, 'Dar neįvertinta');
  assert.equal(String(makeEl('scoreCreativity').value), '5');

  // Save evaluation for Jury Member B (avg 7.0) -> overall jury average for film_2 = 8.0
  ['scoreCreativity', 'scoreDirecting', 'scoreCamera', 'scoreSound', 'scoreImpact'].forEach((id) => {
    makeEl(id).value = '7';
  });
  await va.handleSaveJudgeEvaluation();
  assert.ok(store.has('judge_evaluations/film_2__j_b'));
  assert.equal(store.get('judge_evaluations/film_2__j_a').averageScore, 9);
  assert.equal(store.get('judge_evaluations/film_2__j_b').averageScore, 7);

  // Save evaluation for film_1 (avg 6.0)
  va.openJudgeEvalModal(submissionsList[0], { memberKey: 'j_a' });
  ['scoreCreativity', 'scoreDirecting', 'scoreCamera', 'scoreSound', 'scoreImpact'].forEach((id) => {
    makeEl(id).value = '6';
  });
  await va.handleSaveJudgeEvaluation();

  // Rank mode = 'jury' must place Komisijos Favoritas (film_2, 8.0/10) BEFORE Geriausias Žiūrovams (film_1, 6.0/10 even though it has 40 votes)
  makeEl('filterVotingRankMode').value = 'jury';
  makeEl('filterVotingStage').value = 'selected';
  makeEl('filterVotingAnalyticsCategory').value = 'all';
  makeEl('filterVotingYear').value = 'all';
  va.renderVotingLeaderboard();
  const juryOrderHtml = makeEl('votingLeaderboardBody').innerHTML;
  assert.ok(juryOrderHtml.indexOf('Komisijos Favoritas') < juryOrderHtml.indexOf('Geriausias Žiūrovams'));
  assert.match(juryOrderHtml, /8 \/ 10|8\.0 \/ 10/);

  // Rank mode = 'audience' must place Geriausias Žiūrovams (40 votes) BEFORE Komisijos Favoritas (5 votes)
  makeEl('filterVotingRankMode').value = 'audience';
  va.renderVotingLeaderboard();
  const audOrderHtml = makeEl('votingLeaderboardBody').innerHTML;
  assert.ok(audOrderHtml.indexOf('Geriausias Žiūrovams') < audOrderHtml.indexOf('Komisijos Favoritas'));

  // Public jury showcase renders ONLY showOnSite === true sorted by order (Tomas M. #1 before Aistė K. #2; excludes Vidinis Teisėjas)
  const cpCtx = vm.createContext({
    document: docMock,
    location: { pathname: '/lt/index.html' }
  });
  cpCtx.window = cpCtx;
  vm.runInContext(read('js/content-public.js'), cpCtx);

  cpCtx.FestivalContentPublic.renderPublicJuryMembers([store.get('jury_members/j_hidden')], 'lt');
  assert.equal(makeEl('jurySection').classList.contains('d-none'), true, '#jurySection stays hidden when 0 showOnSite members');

  cpCtx.FestivalContentPublic.renderPublicJuryMembers(juryList, 'lt');
  assert.equal(makeEl('jurySection').classList.contains('d-none'), false, '#jurySection appears when showOnSite members exist');
  const gridHtml = makeEl('juryMembersGrid').innerHTML;
  assert.ok(gridHtml.includes('Tomas M.') && gridHtml.includes('Aistė K.'));
  assert.equal(gridHtml.includes('Vidinis Teisėjas'), false, 'Hidden member must never render on site');
  assert.ok(gridHtml.indexOf('Tomas M.') < gridHtml.indexOf('Aistė K.'), 'Members must sort by order field');

  // Firestore rules verify jury_members & jury_private protections
  const rules = read('firestore.rules');
  assert.match(rules, /match \/jury_members\/\{memberId\}[\s\S]*allow get, list: if true;[\s\S]*allow create, update, delete: if isSuperAdmin\(\);/);
  assert.match(rules, /match \/jury_private\/\{memberId\}[\s\S]*allow get: if isSuperAdmin\(\)[\s\S]*allow list, create, update, delete: if isSuperAdmin\(\);/);
});

