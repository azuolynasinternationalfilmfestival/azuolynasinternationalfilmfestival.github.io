import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
const templates = fs.readFileSync(new URL('../email-templates.js', import.meta.url), 'utf8');
function fixture(initial = {}, reject = () => false) {
  const store = new Map(Object.entries(initial));
  let counter = 0;
  function apply(writes) {
    for (const [kind, ref] of writes) if (reject(kind, ref.path)) throw new Error('permission-denied');
    for (const [kind, ref, data, options] of writes) {
      if (kind === 'delete') { store.delete(ref.path); continue; }
      if (kind === 'update' && !store.has(ref.path)) throw new Error('not-found');
      const value = kind === 'update' || options?.merge ? { ...store.get(ref.path), ...data } : { ...data };
      for (const [key, v] of Object.entries(value)) if (v?.sentinel === 'delete') delete value[key];
      store.set(ref.path, value);
    }
  }
  const snapshot = path => ({ id: path.split('/').at(-1), exists: store.has(path), data: () => store.get(path) });
  function doc(collectionName, id = `auto${++counter}`) {
    const path = `${collectionName}/${id}`;
    return {
      path,
      id,
      collection: sub => collection(`${path}/${sub}`),
      get: async () => snapshot(path),
      set: async (data, options) => apply([['set', { path }, data, options]]),
      update: async data => apply([['update', { path }, data]]),
      delete: async () => apply([['delete', { path }]])
    };
  }
  function collection(name, filters = []) {
    const matchingDocs = () => [...store.keys()]
      .filter(path => {
        if (!path.startsWith(name + '/')) return false;
        const rest = path.slice(name.length + 1);
        if (rest.includes('/')) return false;
        return filters.every(([key, value]) => store.get(path)[key] === value);
      })
      .map(snapshot);
    const query = {
      doc: id => doc(name, id),
      add: async data => { const ref = doc(name); await ref.set(data); return ref; },
      where: (key, op, value) => collection(name, [...filters, [key, value]]),
      orderBy: () => query,
      startAfter: () => query,
      limit: () => query,
      count: () => ({ get: async () => ({ data: () => ({ count: matchingDocs().length }) }) }),
      get: async () => ({ docs: matchingDocs() })
    };
    return query;
  }
  function batch() {
    const writes = [];
    return { set: (ref,data,options) => writes.push(['set',ref,data,options]), update: (ref,data) => writes.push(['update',ref,data]), delete: ref => writes.push(['delete',ref]), commit: async () => apply(writes) };
  }
  const database = { collection, batch, runTransaction: async fn => {
    const transaction = batch(); transaction.get = ref => ref.get();
    await fn(transaction); await transaction.commit();
  } };
  const authCalls = [];
  const authentication = { currentUser: { email: 'azuolynasfilmfestival@gmail.com' }, sendPasswordResetEmail: async email => authCalls.push(email) };
  const storage = new Map();
  const context = vm.createContext({ console, crypto, URL, location: { origin: 'https://festival.example.test' },
    localStorage: { getItem: key => storage.get(key), setItem: (key,value) => storage.set(key,value) },
    fetch() { assert.fail('Application operations must not make custom server requests'); },
    firebase: { firestore: { FieldValue: { serverTimestamp: () => ({sentinel:'timestamp'}), delete: () => ({sentinel:'delete'}) }, Timestamp: { fromMillis: millis => ({ toMillis: () => millis }) } } }
  });
  context.window = context;
  vm.runInContext(templates, context);
  return { context, store, database, authentication, authCalls };
}
const film = { name:'Test Participant', email:'applicant@example.test', filmTitle:'Test Film', category:'Category II',
  age:15, videoUrl:'https://example.test/film.mp4', deviceModel:'Phone', submittedAt:{sentinel:'timestamp'},
  submissionLang:'en', status:'submitted', inVoting:false, votesCount:0, attendanceType:'in_person' };

// Run the actual inline form handlers with synthetic DOM and Storage events.
function formFixture(lang, attendanceType = 'in_person', reject, storageFailure = false, staticHost = false) {
  const f = fixture({}, reject);
  const elements = new Map();
  function element(id) {
    if (!elements.has(id)) {
      const classes = new Set(id === 'formSuccessDisplay' ? ['d-none'] : []);
      elements.set(id, { value: '', style: {}, disabled: false, textContent: '', handlers: {},
        classList: {
          add: value => classes.add(value),
          remove: value => classes.delete(value),
          contains: value => classes.has(value),
          toggle: (value, force) => {
            const on = force !== undefined ? Boolean(force) : !classes.has(value);
            if (on) classes.add(value); else classes.delete(value);
            return on;
          }
        },
        addEventListener(event, handler) { this.handlers[event] = handler; }, reset() { this.wasReset = true; }
      });
    }
    return elements.get(id);
  }
  const fields = {
    participantName: film.name,
    directorFirstName: 'Test',
    directorLastName: 'Participant',
    cameraOperatorFirstName: 'Cam',
    cameraOperatorLastName: 'Op',
    participantEmail: film.email,
    participantAge: '15',
    participantCategory: film.category,
    countryCity: 'Test City',
    institution: 'Test School',
    filmTitle: film.filmTitle,
    deviceModel: film.deviceModel,
    synopsis: 'Test Synopsis'
  };
  Object.entries(fields).forEach(([id, value]) => { element(id).value = value; });
  const uploads = [], toasts = [], errors = [], apiCalls = [];
  const document = { getElementById: element, querySelector: () => ({ value: attendanceType }),
    querySelectorAll: () => [],
    createElement: () => ({ duration: 120 }) };
  class TestURL extends URL {
    static createObjectURL() { return 'blob:test'; }
    static revokeObjectURL() {}
  }
  Object.assign(f.context, { document, firestoreDb: f.database, showToast: (message, type) => toasts.push({message, type}),
    console: { ...console, error: error => errors.push(error) },
    fetch: async (route, options) => { apiCalls.push({route, body: JSON.parse(options.body)}); return {ok: true, json: async () => ({success: true})}; },
    URL: TestURL,
    storage: { ref: path => ({ put: () => {
      if (storageFailure) throw new Error('Storage unavailable');
      const task = { snapshot: { ref: { getDownloadURL: async () => film.videoUrl } },
        on: (event, progress, error, complete) => uploads.push({path, progress, error, complete}) };
      return task;
    } }) }
  });
  f.context.FestivalApi = { hasServer: async () => !staticHost, json: async (route, options) => {
    const res = await f.context.fetch(route, options); const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || 'Server failed');
    return data;
  } };
  vm.runInContext(fs.readFileSync(new URL('../js/mail-client.js', import.meta.url), 'utf8'), f.context);
  const html = fs.readFileSync(new URL(`../${lang}/index.html`, import.meta.url), 'utf8');
  const start = html.indexOf('    let pendingSubmission = null;');
  assert.ok(start > 0, 'Form handler must be present');
  vm.runInContext(html.slice(start, html.indexOf('</script>', start)), f.context);
  vm.runInContext("verifiedVideoFile = { name: 'test.mp4' }; videoDurationSeconds = 120;", f.context);
  const submit = () => element('submissionForm').handlers.submit({ preventDefault() {} });
  return { ...f, element, submit, uploads, toasts, errors, apiCalls };
}


for (const lang of ['lt', 'en']) {
  for (const attendance of ['in_person', 'remote']) {
    test(`${lang}/${attendance} form records the film and asks the server to dispatch notifications`, async () => {
      const f = formFixture(lang, attendance);
      await f.submit();
      await f.submit();
      assert.equal(f.uploads.length, 1);
      await f.uploads[0].complete();
      assert.equal([...f.store.keys()].filter(path => /^submissions\/[^/]+$/.test(path)).length, 1);
      assert.equal([...f.store.keys()].filter(path => /^submissions\/[^/]+\/private\/dossier$/.test(path)).length, 1);
      assert.equal([...f.store.keys()].filter(path => path.startsWith('live_viewers/')).length, attendance === 'remote' ? 1 : 0);
      assert.equal([...f.store.keys()].filter(path => path.startsWith('mail/')).length, 0, 'The client must not duplicate the server emails');
      assert.equal(f.apiCalls.length, 1);
      assert.equal(f.apiCalls[0].route, '/api/submissions/record');
      assert.equal(f.apiCalls[0].body.submissionLang, lang);
      assert.equal(f.apiCalls[0].body.email, film.email);
      assert.equal(f.errors.length, 0);
      assert.equal(f.element('formSuccessDisplay').classList.contains('d-none'), false);
      f.context.resetFormView();
      assert.equal(f.element('submissionForm').wasReset, true);
    });
  }
  test(`${lang} form shows server notification failures and allows retry`, async () => {
    const f = formFixture(lang, 'in_person', (kind, path) => path.startsWith('submissions/') && f.store.has(path));
    f.context.fetch = async () => ({ok: false, json: async () => ({success: false, error: 'Queue rejected'})});
    await f.submit(); await f.uploads[0].complete();
    assert.equal(f.toasts.at(-1).type, 'error');
    assert.equal(f.element('formSuccessDisplay').classList.contains('d-none'), true);
    assert.equal(f.element('submitBtn').disabled, false);
    assert.equal(f.element('progressContainer').classList.contains('active'), false);
    // Anonymous submissions cannot update the film they already created.
    f.context.fetch = async () => ({ok: true, json: async () => ({success: true})});
    await f.submit();
    assert.equal(f.uploads.length, 1);
    assert.equal([...f.store.keys()].filter(path => /^submissions\/[^/]+$/.test(path)).length, 1);
    assert.equal([...f.store.keys()].filter(path => /^submissions\/[^/]+\/private\/dossier$/.test(path)).length, 1);
    assert.equal(f.element('formSuccessDisplay').classList.contains('d-none'), false);
  });
  test(`${lang} form recovers from upload failure before creating documents`, async () => {
    const f = formFixture(lang);
    await f.submit(); f.uploads[0].error(new Error('Upload rejected'));
    assert.equal(f.store.size, 0);
    assert.equal(f.apiCalls.length, 0);
    assert.equal(f.element('submitBtn').disabled, false);
    assert.equal(f.element('progressContainer').classList.contains('active'), false);
  });
}

test('live player adapter calls the restored server and forwards request bodies', async () => {
  const calls = [];
  const context = vm.createContext({console, sessionStorage: {getItem: () => null},
    fetch: async (route, options) => {calls.push({route, options}); return {ok: true};} });
  context.window = context;
  vm.runInContext(fs.readFileSync(new URL('../js/firebase-client.js', import.meta.url), 'utf8'), context);
  await context.FirebaseClient.request('stream.iframe-url', {method: 'POST', body: {iframeUrl: 'https://example.test/player', adminEmail: film.email}});
  assert.equal(calls[0].route, '/api/admin/stream/iframe-url');
  assert.equal(JSON.parse(calls[0].options.body).iframeUrl, 'https://example.test/player');
  await assert.rejects(context.FirebaseClient.request('unknown'), /Unknown server operation/);
});

test('API identity wrapper attaches Firebase tokens only to same-origin API requests', async () => {
  const calls = [];
  const context = vm.createContext({URL, Headers, Request, sessionStorage: {getItem: () => 'session-token'},
    location: {href: 'https://festival.example.test/admin.html', origin: 'https://festival.example.test', hostname: 'festival.example.test'},
    firebase: {auth: () => ({currentUser: {getIdToken: async () => 'verified-id-token'}})},
    fetch: async (route, options) => {calls.push({route, options}); return {ok: true};} });
  context.window = context;
  vm.runInContext(fs.readFileSync(new URL('../js/server-api.js', import.meta.url), 'utf8'), context);
  await context.fetch('/api/admin/users');
  assert.equal(calls[0].options.headers.get('Authorization'), 'Bearer verified-id-token');
  await context.fetch('https://outside.example.test/api/users');
  assert.equal(calls[1].options.headers, undefined);
  context.firebase.auth = () => ({currentUser: null});
  await context.fetch('/api/admin/users');
  assert.equal(calls[2].options.headers.get('Authorization'), 'Bearer session-token');
});

for (const lang of ['lt', 'en']) {
  for (const attendance of ['in_person', 'remote']) {
    test(`${lang}/${attendance} static form commits film and two extension emails atomically`, async () => {
      const f = formFixture(lang, attendance, undefined, false, true);
      await f.submit(); await f.uploads[0].complete();
      const mails = [...f.store.entries()].filter(([path]) => path.startsWith('mail/'));
      assert.equal(mails.length, 2);
      assert.equal(f.apiCalls.length, 0);
      assert.equal(f.errors.length, 0);
      for (const [, mail] of mails) {
        assert.ok(Array.isArray(mail.to));
        assert.equal(mail.from, undefined);
        assert.equal(typeof mail.replyTo, 'string');
        for (const value of Object.values(mail.message)) assert.equal(typeof value, 'string');
      }
      assert.equal(f.element('formSuccessDisplay').classList.contains('d-none'), false);
    });
  }
  test(`${lang} static mail denial rolls back film and viewer, retry reuses upload and ID`, async () => {
    let reject = true;
    const f = formFixture(lang, 'remote', (kind, path) => reject && path.startsWith('mail/'), false, true);
    await f.submit(); await f.uploads[0].complete();
    assert.equal(f.store.size, 0);
    assert.equal(f.element('submitBtn').disabled, false);
    reject = false;
    await f.submit();
    assert.equal(f.uploads.length, 1);
    assert.equal(f.store.size, 5);
    assert.equal([...f.store.keys()].filter(path => /^submissions\/[^/]+\/private\/dossier$/.test(path)).length, 1);
    assert.equal(f.element('formSuccessDisplay').classList.contains('d-none'), false);
  });
}

test('mail client rejects malformed extension values before writing', async () => {
  const f = fixture();
  vm.runInContext(fs.readFileSync(new URL('../js/mail-client.js', import.meta.url), 'utf8'), f.context);
  for (const payload of [{to: 'bad'}, {to: ['good@example.test', 123]}, {to: 'a@example.test', subject: []},
    {to: 'a@example.test', html: {}}, {to: 'a@example.test', replyTo: []}]) {
    assert.throws(() => f.context.MailClient.buildMail({subject: 'Test', html: '<p>Test</p>', ...payload}));
  }
  assert.equal(f.store.size, 0);
});

test('API transport detects static HTML before mail POST and reports unexpected HTML clearly', async () => {
  let calls = [];
  const context = vm.createContext({URL, Headers, Request, sessionStorage: {getItem: () => null},
    location: {href: 'https://festival.example.test/en/', origin: 'https://festival.example.test', hostname: 'festival.example.test'},
    fetch: async (url, options) => { calls.push({url, options}); return new Response('<html>404</html>', {status: 404, headers: {'Content-Type': 'text/html'}}); } });
  context.window = context;
  vm.runInContext(fs.readFileSync(new URL('../js/server-api.js', import.meta.url), 'utf8'), context);
  assert.equal(await context.FestivalApi.hasServer(), false);
  assert.equal(calls[0].url, '/health');
  await assert.rejects(context.FestivalApi.json('/api/admin/email/test'), /API nepasiekiamas/);
  context.FESTIVAL_API_BASE_URL = 'https://backend.example.test/';
  await context.fetch('/api/admin/users');
  assert.equal(calls.at(-1).url, 'https://backend.example.test/api/admin/users');
});

function emailSettingsFixture(reject) {
  const f = fixture({}, reject), elements = new Map(), toasts = [];
  const element = id => {
    if (!elements.has(id)) elements.set(id, {value: '', textContent: '', disabled: false, hidden: false, children: [],
      replaceChildren() {this.children = [];}, appendChild(child) {this.children.push(child);},
      classList: {add() {}, remove() {}}, addEventListener() {}});
    return elements.get(id);
  };
  let snapshotCallback;
  const collection = f.database.collection;
  f.database.collection = name => {
    const query = collection(name);
    query.onSnapshot = callback => { snapshotCallback = callback; return () => {}; };
    return query;
  };
  Object.assign(f.context, {db: f.database, auth: f.authentication, PRIMARY_SUPERADMIN_EMAIL: 'azuolynasfilmfestival@gmail.com',
    AUTHORIZED_ADMIN_EMAILS: ['azuolynasfilmfestival@gmail.com','karina.brdar@gmail.com'],
    sessionStorage: {getItem: () => 'karina.brdar@gmail.com'}, showToast: (message, type) => toasts.push({message, type}),
    FestivalApi: {hasServer: async () => false},
    document: {getElementById: element, createElement: () => ({textContent: ''})}});
  vm.runInContext(fs.readFileSync(new URL('../js/mail-client.js', import.meta.url), 'utf8'), f.context);
  vm.runInContext(fs.readFileSync(new URL('../js/settings.js', import.meta.url), 'utf8').replace(/^import .*;\n/gm, '').replace(/^export /gm, ''), f.context);
  return {...f, element, toasts, snapshot: docs => snapshotCallback({docs: docs.map(data => ({data: () => data}))})};
}

test('static admin test/direct send queues valid email and exposes delivery success and errors', async () => {
  const f = emailSettingsFixture();
  await f.context.refreshEmailStatusDisplay();
  assert.equal(f.element('smtpConfigDrawer').hidden, true);
  assert.equal(f.element('smtpStatusBadge').textContent, 'Firestore laiškų eilė');
  f.element('testEmailRecipient').value = 'test@example.test';
  await f.context.handleSendTestEmail();
  assert.equal(f.store.size, 1);
  assert.equal(f.toasts.at(-1).type, 'success');
  assert.match(f.toasts.at(-1).message, /eilę/);
  f.element('directEmailRecipient').value = 'direct@example.test';
  f.element('directEmailTemplate').value = 'custom';
  f.element('directEmailLang').value = 'en';
  f.element('directEmailSubject').value = 'Custom test';
  f.element('directEmailBody').value = '<script>bad</script>\nSecond line';
  await f.context.handleSendDirectEmail();
  assert.equal(f.store.size, 2);
  const mail = [...f.store.values()][1];
  assert.match(mail.message.html, /&lt;script&gt;/);
  assert.ok(!mail.message.html.includes('<script>'));
  f.snapshot([{to: ['direct@example.test'], message: {subject: 'Test'}, delivery: {state: 'SUCCESS'}},
    {to: ['failed@example.test'], message: {subject: 'Failed'}, delivery: {state: 'ERROR', error: 'SMTP rejected'}}]);
  assert.match(f.element('emailDeliveryLog').children[0].textContent, /Pristatyta pašto serveriui/);
  assert.match(f.element('emailDeliveryLog').children[1].textContent, /Siuntimo klaida: SMTP rejected/);
});

test('static admin mail denial is visible and restores send button', async () => {
  const f = emailSettingsFixture(() => true);
  f.element('testEmailRecipient').value = 'test@example.test';
  await f.context.handleSendTestEmail();
  assert.equal(f.store.size, 0);
  assert.equal(f.toasts.at(-1).type, 'error');
  assert.equal(f.element('btnSendTestEmail').disabled, false);
});

for (const lang of ['lt', 'en']) {
  test(`${lang} public listeners query only published films and merge winner updates`, () => {
    const subscriptions = new Map();
    const context = vm.createContext({console, filmsCache: [], document: {getElementById: () => ({classList: {remove() {}}})},
      renderWinnersSection() {}, renderFilmsGallery() {}, firestoreDb: {collection: name => {
        assert.equal(name, 'submissions');
        return {where: (field, operator, value) => {
          assert.equal(operator, '=='); assert.equal(value, true);
          return {onSnapshot: callback => subscriptions.set(field, callback)};
        }};
      }}});
    context.window = context;
    const html = fs.readFileSync(new URL(`../${lang}/index.html`, import.meta.url), 'utf8');
    const start = html.indexOf('    if (firestoreDb) {\n      const publicFilms');
    vm.runInContext(html.slice(start, html.indexOf('    function renderWinnersSection()', start)), context);
    assert.deepEqual([...subscriptions.keys()], ['inVoting', 'isWinner']);
    const snapshot = films => ({forEach: callback => films.forEach(film => callback({id:film.id, data:()=>film}))});
    subscriptions.get('inVoting')(snapshot([{id:'shared',inVoting:true}]));
    subscriptions.get('isWinner')(snapshot([{id:'shared',inVoting:true,isWinner:true},{id:'winner',isWinner:true}]));
    assert.equal(context.filmsCache.length, 2);
    subscriptions.get('inVoting')(snapshot([]));
    subscriptions.get('isWinner')(snapshot([{id:'winner',isWinner:true}]));
    assert.equal(context.filmsCache.length, 1);
    assert.equal(context.filmsCache[0].id, 'winner');
  });
}

for (const lang of ['lt', 'en']) {
  test(`${lang} author validation rejects missing/half-filled roles & bad email, accepts valid crew`, () => {
    const f = formFixture(lang);
    assert.equal(f.context.validateStep1(), true);

    // Missing director last name (spaces only)
    f.element('directorLastName').value = '   ';
    assert.equal(f.context.validateStep1(), false);
    assert.ok(f.element('err_directorLastName').textContent.length > 0);
    f.element('directorLastName').value = 'Participant';

    // Half-filled optional role (Idea Author first name without last name)
    f.element('ideaAuthorFirstName').value = 'Jonas';
    f.element('ideaAuthorLastName').value = '';
    assert.equal(f.context.validateStep1(), false);
    assert.ok(f.element('err_ideaAuthor').textContent.length > 0);
    f.element('ideaAuthorLastName').value = 'Jonaitis';

    // Half-filled screenwriter role
    f.element('screenwriterFirstName').value = '';
    f.element('screenwriterLastName').value = 'Petraitis';
    assert.equal(f.context.validateStep1(), false);
    assert.ok(f.element('err_screenwriter').textContent.length > 0);
    f.element('screenwriterFirstName').value = 'Petras';

    // Bad email format
    f.element('participantEmail').value = 'not-an-email';
    assert.equal(f.context.validateStep1(), false);
    assert.ok(f.element('err_participantEmail').textContent.length > 0);
    f.element('participantEmail').value = 'valid.creator@example.test';

    assert.equal(f.context.validateStep1(), true);
  });

  test(`${lang} video & link validator enforces format, size, duration, resolution, and HTTPS rules`, () => {
    const mockVideos = [];
    const f = formFixture(lang);
    f.context.document.createElement = () => {
      const el = { preload: '', src: '', duration: 90, videoWidth: 1280, videoHeight: 720, onloadedmetadata: null, onerror: null };
      mockVideos.push(el);
      return el;
    };

    // Invalid format (.avi)
    f.context.validateSelectedVideoFile({ name: 'bad.avi', type: 'video/x-msvideo', size: 1024 * 1024 });
    assert.match(f.element('uploadFeedback').textContent, /MP4|MOV|WEBM/i);
    assert.equal(f.element('submitBtn').disabled, false);

    // Unsupported MIME even with .mp4 extension
    f.context.validateSelectedVideoFile({ name: 'spoofed.mp4', type: 'video/x-msvideo', size: 1024 * 1024 });
    assert.match(f.element('uploadFeedback').textContent, /MP4|MOV|WEBM/i);
    assert.ok(f.element('uploadFeedback').className.includes('error'));

    // Empty file (0 B) fails
    f.context.validateSelectedVideoFile({ name: 'empty.mp4', type: 'video/mp4', size: 0 });
    assert.ok(f.element('uploadFeedback').className.includes('error'));

    // Large file (> 300 MB) in valid format is accepted when duration and resolution pass
    mockVideos.length = 0;
    f.context.validateSelectedVideoFile({ name: 'huge.mp4', type: 'video/mp4', size: 850 * 1024 * 1024 });
    mockVideos[0].duration = 120;
    mockVideos[0].videoWidth = 1920;
    mockVideos[0].videoHeight = 1080;
    mockVideos[0].onloadedmetadata();
    assert.ok(f.element('uploadFeedback').className.includes('success'));

    // Duration > 180s
    mockVideos.length = 0;
    f.context.validateSelectedVideoFile({ name: 'toolong.mp4', type: 'video/mp4', size: 5 * 1024 * 1024 });
    mockVideos[0].duration = 210;
    mockVideos[0].onloadedmetadata();
    assert.match(f.element('uploadFeedback').textContent, /180/);

    // Resolution too low (160x120)
    mockVideos.length = 0;
    f.context.validateSelectedVideoFile({ name: 'tiny.mp4', type: 'video/mp4', size: 2 * 1024 * 1024 });
    mockVideos[0].duration = 60;
    mockVideos[0].videoWidth = 160;
    mockVideos[0].videoHeight = 120;
    mockVideos[0].onloadedmetadata();
    assert.match(f.element('uploadFeedback').textContent, /320/);

    // Corrupt metadata error
    mockVideos.length = 0;
    f.context.validateSelectedVideoFile({ name: 'corrupt.mp4', type: 'video/mp4', size: 2 * 1024 * 1024 });
    mockVideos[0].onerror();
    assert.ok(f.element('uploadFeedback').className.includes('error'));

    // Valid video passes
    mockVideos.length = 0;
    f.context.validateSelectedVideoFile({ name: 'valid_film.mov', type: 'video/quicktime', size: 12 * 1024 * 1024 });
    mockVideos[0].duration = 145;
    mockVideos[0].videoWidth = 1920;
    mockVideos[0].videoHeight = 1080;
    mockVideos[0].onloadedmetadata();
    assert.ok(f.element('uploadFeedback').className.includes('success'));

    // Video link checks
    assert.equal(f.context.validateVideoLinkValue('http://youtube.com/watch?v=123').valid, false);
    assert.equal(f.context.validateVideoLinkValue('https://unknown-site.example/video').valid, false);
    assert.equal(f.context.validateVideoLinkValue('https://youtu.be/dQw4w9WgXcQ').valid, true);
    assert.equal(f.context.validateVideoLinkValue('https://cdn.example.test/movie.mp4').valid, true);
  });

  test(`${lang} submission page displays central response-time notice`, () => {
    const html = fs.readFileSync(new URL(`../${lang}/index.html`, import.meta.url), 'utf8');
    assert.match(html, /id="submissionResponseNotice"/);
    assert.match(html, /id="submissionResponseTimeValue"/);
    assert.match(html, /SUBMISSION_RESPONSE_CONFIG/);
  });
}

test('PDF generator produces valid PDF with all author roles and video metadata, and plain-text summary matches', async () => {
  const { generateSubmissionPdf } = await import('../pdf-generator.js');
  const sampleRecord = {
    id: 'sub_test_pdf_1',
    submissionLang: 'lt',
    submittedAt: '2027-01-15T12:00:00.000Z',
    directorFirstName: 'Jonas',
    directorLastName: 'Kazlauskas',
    cameraOperatorFirstName: 'Mantas',
    cameraOperatorLastName: 'Petrauskas',
    ideaAuthorFirstName: 'Greta',
    ideaAuthorLastName: 'Vaitkutė',
    screenwriterFirstName: 'Lukasz',
    screenwriterLastName: 'Nowak',
    email: 'jonas@example.test',
    age: 16,
    category: 'II Kategorija (14-18 m.)',
    location: 'Kaunas, Lietuva',
    institution: 'Kauno Gimnazija',
    filmTitle: 'Šviesos Kelias',
    deviceModel: 'iPhone 15',
    synopsis: 'Trumpas pasakojimas apie pašaukimą.',
    videoSourceType: 'upload',
    videoFileName: 'sviesos_kelias.mp4',
    videoSizeBytes: 25 * 1024 * 1024,
    videoDurationSeconds: 142,
    videoResolution: '1920x1080',
    videoUrl: 'https://storage.example.test/sviesos_kelias.mp4',
    attendanceType: 'remote',
    liveToken: 'live_abcd1234',
    liveStreamUrl: 'https://festival.example.test/live.html?t=live_abcd1234',
    responseTimeText: 'per 5 darbo dienas'
  };

  const pdf = await generateSubmissionPdf(sampleRecord);
  assert.ok(Buffer.isBuffer(pdf.buffer));
  assert.ok(pdf.buffer.subarray(0, 5).toString('utf8') === '%PDF-');
  assert.ok(pdf.sizeBytes > 1000);
  assert.equal(pdf.filename, 'Jonas_Kazlauskas_-_Sviesos_Kelias.pdf');

  const plain = vm.runInNewContext(`${templates}\ngenerateSubmissionPlainText('adminNotification', 'lt', ${JSON.stringify(sampleRecord)})`);
  assert.match(plain, /Jonas Kazlauskas/);
  assert.match(plain, /Mantas Petrauskas/);
  assert.match(plain, /Greta Vaitkutė/);
  assert.match(plain, /Lukasz Nowak/);
  assert.match(plain, /jonas@example\.test/);
  assert.match(plain, /sviesos_kelias\.mp4/);
  assert.match(plain, /1920x1080/);
  assert.match(plain, /per 5 darbo dienas/);
});

test('live Top-5 leaderboard widget ranks existing films accurately in voting-and-winners.js and voting.html', () => {
  const leaderboardWidget = { innerHTML: '', classes: new Set(['is-empty']), classList: { add: c => leaderboardWidget.classes.add(c), remove: c => leaderboardWidget.classes.delete(c) } };
  const galleryContainer = { innerHTML: '' };
  const statusBanner = { className: '', innerHTML: '' };
  const docMap = new Map([
    ['votingLeaderboardWidget', leaderboardWidget],
    ['filmsGalleryContainer', galleryContainer],
    ['voterStatusBanner', statusBanner]
  ]);
  const ctx = vm.createContext({
    console,
    URL,
    localStorage: { getItem: () => null, setItem: () => {} },
    fetch: async () => ({ ok: false }),
    document: { getElementById: (id) => docMap.get(id) || null, querySelectorAll: () => [] },
    showToast: () => {}
  });
  ctx.window = ctx;
  vm.runInContext(fs.readFileSync(new URL('../js/voting-and-winners.js', import.meta.url), 'utf8'), ctx);

  const sampleFilms = [
    { id: 'f1', filmTitle: 'Alpha Film', name: 'Dir A', category: 'Category I', inVoting: true, votesCount: 3 },
    { id: 'f2', filmTitle: 'Beta Film', name: 'Dir B', category: 'Category II', inVoting: true, votesCount: 19 },
    { id: 'f3', filmTitle: 'Gamma Film', name: 'Dir C', category: 'Category II', inVoting: true, votesCount: 12 },
    { id: 'f4', filmTitle: 'Delta Film', name: 'Dir D', category: 'Category I', inVoting: true, votesCount: 25 },
    { id: 'f5', filmTitle: 'Epsilon Film', name: 'Dir E', category: 'Category II', inVoting: true, votesCount: 8 },
    { id: 'f6', filmTitle: 'Zeta Film', name: 'Dir F', category: 'Category I', inVoting: true, votesCount: 15 },
    { id: 'f7', filmTitle: 'Hidden Draft', name: 'Dir G', category: 'Category I', inVoting: false, votesCount: 99 }
  ];

  // By default (showVotingResults: false), public leaderboard hides tallies & TOP-5 rankings for suspense
  ctx.FestivalVoting.render(sampleFilms, 'en');
  assert.equal(leaderboardWidget.classes.has('is-empty'), false);
  assert.equal((leaderboardWidget.innerHTML.match(/class="lb-row-btn/g) || []).length, 0);
  assert.match(leaderboardWidget.innerHTML, /Vote counts & standings stay hidden until reveal/);

  // When admin enables showVotingResults, Top-5 leaderboard ranks films accurately
  ctx.FestivalVoting.setSettings({ showVotingResults: true });
  ctx.FestivalVoting.render(sampleFilms, 'en');
  assert.equal(leaderboardWidget.classes.has('is-empty'), false);
  const buttonsCount = (leaderboardWidget.innerHTML.match(/class="lb-row-btn/g) || []).length;
  assert.equal(buttonsCount, 5);
  assert.ok(leaderboardWidget.innerHTML.indexOf('Delta Film') < leaderboardWidget.innerHTML.indexOf('Beta Film'));
  assert.ok(leaderboardWidget.innerHTML.indexOf('Beta Film') < leaderboardWidget.innerHTML.indexOf('Zeta Film'));
  assert.ok(leaderboardWidget.innerHTML.indexOf('Zeta Film') < leaderboardWidget.innerHTML.indexOf('Gamma Film'));
  assert.ok(leaderboardWidget.innerHTML.indexOf('Gamma Film') < leaderboardWidget.innerHTML.indexOf('Epsilon Film'));
  assert.doesNotMatch(leaderboardWidget.innerHTML, /Alpha Film/);
  assert.doesNotMatch(leaderboardWidget.innerHTML, /Hidden Draft/);

  const votingHtml = fs.readFileSync(new URL('../voting.html', import.meta.url), 'utf8');
  assert.match(votingHtml, /id="liveLeaderboardWidget"/);
  assert.match(votingHtml, /function renderLeaderboard\(\)/);

  const ltIndexHtml = fs.readFileSync(new URL('../lt/index.html', import.meta.url), 'utf8');
  const enIndexHtml = fs.readFileSync(new URL('../en/index.html', import.meta.url), 'utf8');
  assert.match(ltIndexHtml, /id="votingLeaderboardWidget"/);
  assert.match(enIndexHtml, /id="votingLeaderboardWidget"/);
});

test('admin panel displays complete submission dossier fields and PDF download trigger', () => {
  const adminHtml = fs.readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
  const subsJs = fs.readFileSync(new URL('../js/submissions.js', import.meta.url), 'utf8');
  for (const id of ['mSubId', 'mSubmittedAt', 'mDirFirst', 'mDirLast', 'mCamFirst', 'mCamLast', 'mIdeaFirst', 'mIdeaLast', 'mWriterFirst', 'mWriterLast', 'mEmail', 'mAttendanceType', 'mLiveToken', 'mVideoFileName', 'mVideoSize', 'mResolution', 'mPdfFilename', 'mDownloadPdfBtn']) {
    assert.ok(adminHtml.includes(`id="${id}"`), `Missing #${id} in admin.html`);
  }
  assert.match(subsJs, /formatSubmissionDate/);
  assert.match(subsJs, /\/api\/admin\/submissions\/pdf/);
});

test('privacy, stream token, and UI visibility invariants hold across HTML, JS, and server', () => {
  const votingHtml = fs.readFileSync(new URL('../voting.html', import.meta.url), 'utf8');
  const liveHtml = fs.readFileSync(new URL('../live.html', import.meta.url), 'utf8');
  const adminHtml = fs.readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
  const ltFaqHtml = fs.readFileSync(new URL('../lt/faq.html', import.meta.url), 'utf8');
  const enFaqHtml = fs.readFileSync(new URL('../en/faq.html', import.meta.url), 'utf8');
  const streamAdminJs = fs.readFileSync(new URL('../js/stream-admin.js', import.meta.url), 'utf8');
  const authJs = fs.readFileSync(new URL('../js/auth.js', import.meta.url), 'utf8');
  const serverJs = fs.readFileSync(new URL('../server.js', import.meta.url), 'utf8');

  assert.doesNotMatch(votingHtml, /admin\.html/i);
  assert.doesNotMatch(votingHtml, /AISFF 2027/);
  assert.doesNotMatch(ltFaqHtml, /admin\.html/i);
  assert.doesNotMatch(enFaqHtml, /admin\.html/i);
  assert.doesNotMatch(liveHtml, /\|\|\s*35/);
  assert.doesNotMatch(adminHtml, /newViewerMaxDevices/);
  assert.doesNotMatch(adminHtml, /user@example\.com/);
  const loginOverlaySection = adminHtml.slice(adminHtml.indexOf('id="loginOverlay"'), adminHtml.indexOf('id="adminApp"'));
  assert.doesNotMatch(loginOverlaySection, /azuolynasfilmfestival@gmail\.com/);
  assert.doesNotMatch(loginOverlaySection, /karina\.brdar@gmail\.com/);
  assert.doesNotMatch(authJs, /karina\.brdar@gmail\.com/);
  assert.doesNotMatch(authJs, /azuolynasfilmfestival@gmail\.com/);
  assert.doesNotMatch(streamAdminJs, /newViewerMaxDevices/);
  assert.doesNotMatch(serverJs, /maxConcurrentDevices\s*\|\|\s*35/);
});

test('voting.html queries only published/winner submissions and firestore.rules protects PII', () => {
  const votingHtml = fs.readFileSync(new URL('../voting.html', import.meta.url), 'utf8');
  assert.doesNotMatch(votingHtml, /db\.collection\(["']submissions["']\)\.onSnapshot/);
  assert.match(votingHtml, /db\.collection\(["']submissions["']\)\.where\(field,\s*["']==["'],\s*true\)/);
  assert.match(votingHtml, /["']festival["'],\s*["']global["']/);

  const rules = fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  assert.match(rules, /email_verified == true/);
  assert.match(rules, /resource\.data\.inVoting == true \|\|\s*resource\.data\.isWinner == true/);
  const subsBlock = rules.slice(rules.indexOf('match /submissions/{submissionId}'), rules.indexOf('match /stream_config/{configId}'));
  assert.doesNotMatch(subsBlock, /allow get, list: if true;/);
});

test('header 2026/2027 navigation routes match active language across LT, EN, and voting pages', () => {
  const ltPages = [
    '../lt/index.html',
    '../lt/azuolynas-fest-2026.html',
    '../lt/azuolynas-fest-2027.html',
    '../lt/faq.html',
    '../lt/privatumo-politika.html',
    '../lt/naudojimosi-taisykles.html'
  ];
  for (const rel of ltPages) {
    const html = fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
    const navMatch = html.match(/<nav class="header-edition-nav"[\s\S]*?<\/nav>/);
    assert.ok(navMatch, `Missing .header-edition-nav in ${rel}`);
    assert.match(navMatch[0], /href="azuolynas-fest-2027\.html"/, `LT 2027 link invalid in ${rel}`);
    assert.match(navMatch[0], /href="azuolynas-fest-2026\.html"/, `LT 2026 link invalid in ${rel}`);
    assert.doesNotMatch(navMatch[0], /\.\.\/en\//, `LT edition nav leaked EN path in ${rel}`);
  }

  const enPages = [
    '../en/index.html',
    '../en/azuolynas-fest-2026.html',
    '../en/azuolynas-fest-2027.html',
    '../en/faq.html',
    '../en/privacy-policy.html',
    '../en/terms-of-service.html'
  ];
  for (const rel of enPages) {
    const html = fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
    const navMatch = html.match(/<nav class="header-edition-nav"[\s\S]*?<\/nav>/);
    assert.ok(navMatch, `Missing .header-edition-nav in ${rel}`);
    assert.match(navMatch[0], /href="azuolynas-fest-2027\.html"/, `EN 2027 link invalid in ${rel}`);
    assert.match(navMatch[0], /href="azuolynas-fest-2026\.html"/, `EN 2026 link invalid in ${rel}`);
    assert.doesNotMatch(navMatch[0], /\.\.\/lt\//, `EN edition nav leaked LT path in ${rel}`);
  }

  const votingHtml = fs.readFileSync(new URL('../voting.html', import.meta.url), 'utf8');
  assert.match(votingHtml, /id="navFest2027"/);
  assert.match(votingHtml, /id="navFest2026"/);
  assert.match(votingHtml, /id="drawerNavFest2027"/);
  assert.match(votingHtml, /id="drawerNavFest2026"/);
  assert.match(votingHtml, /const langPrefix = currentLang === "lt" \? "lt\/" : "en\/";/);
  assert.doesNotMatch(votingHtml, /AISFF 2027/);
});

test('admin panel exposes unified Turinys (Content) tab with year pills, multi-photo gallery, and SEO fields', () => {
  const adminHtml = fs.readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
  const adminMainJs = fs.readFileSync(new URL('../js/admin-main.js', import.meta.url), 'utf8');
  const contentJs = fs.readFileSync(new URL('../js/content.js', import.meta.url), 'utf8');

  assert.match(adminHtml, /id="tabContentBtn"[\s\S]*?>[\s\S]*?<span>Turinys<\/span>[\s\S]*?<\/button>/);
  for (const id of [
    'tabContentBtn', 'contentTab', 'contentYearTabs', 'contentNewYearInput',
    'contentAddYearBtn', 'contentDeleteYearBtn', 'contentSelectFilesBtn',
    'cntStory', 'cntStoryEn', 'cntSeoTitle', 'cntSeoDescription',
    'contentMultiPhotoInput', 'contentPhotosGrid', 'saveContentBtn', 'contentStickySaveBtn'
  ]) {
    assert.ok(adminHtml.includes(`id="${id}"`), `Missing #${id} in admin.html`);
  }
  assert.match(adminHtml, /id="contentMultiPhotoInput"[^>]*multiple/);
  assert.match(adminMainJs, /from ["']\.\/content\.js["']/);
  assert.match(adminMainJs, /showOnlyTabContent\(["']contentTab["']\)/);
  assert.match(adminMainJs, /initContent\(\)/);
  assert.match(contentJs, /export function initContent/);
  assert.match(contentJs, /export function subscribeContent/);
  assert.match(contentJs, /db\.collection\(["']content["']\)\.doc\(key\)\.set/);
});

test('content.js saves unified content/2028 + mirror editions/2028 and falls back cleanly on image upload', async () => {
  const f = fixture();
  const elements = new Map();
  function makeEl(id) {
    if (!elements.has(id)) {
      const classes = new Set();
      const attrs = {};
      elements.set(id, {
        id,
        value: '',
        src: '',
        href: '',
        innerHTML: '',
        textContent: '',
        disabled: false,
        handlers: {},
        style: {},
        setAttribute(k, v) { attrs[k] = String(v); },
        getAttribute(k) { return attrs[k]; },
        dispatchEvent() {},
        classList: {
          add: c => classes.add(c),
          remove: c => classes.delete(c),
          contains: c => classes.has(c),
          toggle: (c, force) => (force === undefined ? (classes.has(c) ? !classes.delete(c) : !!classes.add(c)) : (force ? !!classes.add(c) : !classes.delete(c)))
        },
        addEventListener(evt, fn) { this.handlers[evt] = fn; },
        click() { if (this.handlers.click) this.handlers.click({ target: this, stopPropagation() {}, preventDefault() {} }); }
      });
    }
    return elements.get(id);
  }

  const toasts = [];
  const apiCalls = [];
  const dispatched = [];
  class MockFileReader {
    readAsDataURL() {
      this.result = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
      if (this.onload) this.onload();
    }
  }
  class MockImage {
    set src(v) {
      this._src = v;
      this.width = 800;
      this.height = 600;
      if (this.onload) this.onload();
    }
  }

  const contentSrc = fs.readFileSync(new URL('../js/content.js', import.meta.url), 'utf8')
    .replace(/^import .*;\n/gm, '')
    .replace(/^export /gm, '');

  Object.assign(f.context, {
    db: f.database,
    storage: null,
    auth: f.authentication,
    DEFAULT_CONTENT: { lt: { topic: 'Mano pašaukimas', aboutText: 'Apie' }, en: { topic: 'My Purpose', aboutText: 'About' } },
    showToast: (message, type) => toasts.push({ message, type }),
    sessionStorage: { getItem: (k) => (k === 'admin_user_email' ? 'azuolynasfilmfestival@gmail.com' : 'jwt-tok') },
    Blob,
    Headers,
    Event: class Event { constructor(name) { this.type = name; } },
    FileReader: MockFileReader,
    Image: MockImage,
    CustomEvent: class CustomEvent { constructor(name) { this.type = name; } },
    dispatchEvent: (e) => dispatched.push(e.type),
    document: {
      getElementById: makeEl,
      querySelectorAll: () => [],
      createElement: () => ({ width: 800, height: 600, getContext: () => ({ drawImage() {} }), toDataURL: () => 'data:image/jpeg;base64,compressed' })
    },
    fetch: async (route, opts) => {
      apiCalls.push({ route, method: opts?.method || 'GET' });
      return {
        ok: false,
        status: 405,
        headers: new Headers({ 'content-type': 'text/html' }),
        json: async () => { throw new Error('Unexpected token <'); }
      };
    }
  });
  f.context.window = f.context;

  vm.runInContext(contentSrc, f.context);
  f.context.initContent();
  f.context.selectContentKey('2027');

  assert.match(makeEl('contentYearTabs').innerHTML, /Pagrindinis/);
  assert.match(makeEl('contentYearTabs').innerHTML, /2026 m\./);
  assert.match(makeEl('contentYearTabs').innerHTML, /2027 m\./);

  // Add custom year 2028 via sub-tab bar
  makeEl('contentNewYearInput').value = '2028';
  await makeEl('contentAddYearBtn').handlers.click();
  makeEl('cntTitle').value = 'FEST 2028';
  makeEl('cntStory').value = 'Custom 2028 festival story';
  makeEl('cntSeoTitle').value = 'FEST 2028 SEO';

  const saved = await f.context.saveCurrentContent(false);
  assert.equal(saved, true);
  assert.equal(apiCalls.filter(c => c.route.startsWith('/api/')).length, 0, 'Static host should not emit /api/* calls');
  assert.equal(toasts.at(-1).type, 'success');
  assert.doesNotMatch(toasts.at(-1).message, /405/);
  assert.equal(f.store.get('content/2028')?.title, 'FEST 2028');
  assert.equal(f.store.get('content/2028')?.story, 'Custom 2028 festival story');
  assert.equal(f.store.get('content/2028')?.seoTitle, 'FEST 2028 SEO');
  assert.equal(f.store.get('editions/2028')?.title, 'FEST 2028');

  // Verify uploadSingleImage requires Storage (no base64 DataURL fallback) and throws clear error
  await assert.rejects(
    () => f.context.uploadSingleImage({ name: 'photo.jpg', size: 1000, type: 'image/jpeg' }, '2028', 0),
    /Firebase Storage/i
  );
});

test('SEO metadata, canonical, og:image, twitter cards, sitemap, and valid JSON-LD across all public pages', () => {
  const publicHtmlPages = [
    '../index.html',
    '../lt/index.html',
    '../en/index.html',
    '../lt/azuolynas-fest-2027.html',
    '../en/azuolynas-fest-2027.html',
    '../lt/azuolynas-fest-2026.html',
    '../en/azuolynas-fest-2026.html',
    '../lt/faq.html',
    '../en/faq.html',
    '../voting.html',
    '../live.html',
    '../lt/privatumo-politika.html',
    '../en/privacy-policy.html',
    '../lt/naudojimosi-taisykles.html',
    '../en/terms-of-service.html',
    '../privacy-policy.html',
    '../terms-of-service.html'
  ];

  for (const relPath of publicHtmlPages) {
    const html = fs.readFileSync(new URL(relPath, import.meta.url), 'utf8');
    assert.match(html, /<meta\s+name="keywords"\s+content="/i, `${relPath} should define keywords`);
    assert.match(html, /<link\s+rel="canonical"\s+href="https:\/\/www\.azuolynasfilmfestival\.lt\//i, `${relPath} should define canonical`);
    assert.match(html, /<meta\s+property="og:image"\s+content="https:\/\//i, `${relPath} should define og:image`);
    assert.match(html, /<meta\s+name="twitter:card"\s+content="summary_large_image"/i, `${relPath} should define twitter:card`);

    const ldMatches = [...html.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
    assert.ok(ldMatches.length > 0, `${relPath} should include at least one Schema.org JSON-LD block`);
    for (const m of ldMatches) {
      assert.doesNotThrow(() => JSON.parse(m[1]), `${relPath} JSON-LD must be valid JSON`);
    }
  }

  const adminHtml = fs.readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
  assert.match(adminHtml, /<meta\s+name="robots"\s+content="noindex,\s*nofollow"/i);

  const sitemap = fs.readFileSync(new URL('../sitemap.xml', import.meta.url), 'utf8');
  for (const requiredUrl of [
    'https://www.azuolynasfilmfestival.lt/lt/index.html',
    'https://www.azuolynasfilmfestival.lt/en/index.html',
    'https://www.azuolynasfilmfestival.lt/lt/azuolynas-fest-2027.html',
    'https://www.azuolynasfilmfestival.lt/en/azuolynas-fest-2027.html',
    'https://www.azuolynasfilmfestival.lt/lt/azuolynas-fest-2026.html',
    'https://www.azuolynasfilmfestival.lt/en/azuolynas-fest-2026.html',
    'https://www.azuolynasfilmfestival.lt/voting.html',
    'https://www.azuolynasfilmfestival.lt/live.html'
  ]) {
    assert.ok(sitemap.includes(requiredUrl), `sitemap.xml should include ${requiredUrl}`);
  }
  assert.equal(sitemap.includes('admin.html'), false, 'sitemap.xml must not expose admin.html');
});

test('2026 edition uses 6612 cover and only 3 approved public photos while keeping legacy records hidden', () => {
  const COVER_6612 = 'https://i.postimg.cc/vmKKp6m6/ceremonija-2026-03-6612.jpg';
  const HALL_PHOTO = 'https://i.postimg.cc/25ttPB5n/ceremonija-2026-04-30-01.jpg';
  const LAUREATES_PHOTO = 'https://i.postimg.cc/25ttPB5q/laureatai-2026-04-30-01.jpg';
  const APPROVED_THREE = [COVER_6612, HALL_PHOTO, LAUREATES_PHOTO];
  const HIDDEN_2026_PHOTOS = [
    'https://i.postimg.cc/5trrZFtv/ceremonija-2026-02.jpg',
    'https://i.postimg.cc/jj11GJjD/ceremonija-2026-04-30-02.jpg',
    'https://i.postimg.cc/vmKKp6mV/laureatai-2026-04-30-02.jpg',
    'https://i.postimg.cc/tgccLVgZ/laureatai-2026-04-30-03.jpg'
  ];

  const editionsJson = JSON.parse(fs.readFileSync(new URL('../data/editions.json', import.meta.url), 'utf8'));
  const ed2026 = editionsJson.editions.find(e => e.id === '2026');
  assert.ok(ed2026, 'data/editions.json must include 2026 edition');
  assert.equal(ed2026.heroImage, COVER_6612);
  assert.equal(ed2026.date, '2026 m. balandžio 30 d.');
  assert.equal(ed2026.dateEn, 'April 30, 2026');
  assert.match(ed2026.story, /What If/);
  assert.deepEqual(
    ed2026.photos.filter(p => p.hidden !== true).map(p => p.url),
    APPROVED_THREE,
    'data/editions.json 2026 must expose only the 3 approved photos publicly'
  );
  for (const hiddenUrl of HIDDEN_2026_PHOTOS) {
    assert.ok(
      ed2026.photos.some(p => p.url === hiddenUrl && p.hidden === true),
      `data/editions.json 2026 should keep ${hiddenUrl} marked hidden: true`
    );
  }

  const contentJs = fs.readFileSync(new URL('../js/content.js', import.meta.url), 'utf8');
  assert.match(contentJs, /What If/, 'js/content.js must mention What If theme');
  assert.doesNotMatch(contentJs, /2026-04-17|2026 m\. balandžio 17 d\.|April 17(?:th)?,\s*2026/, 'js/content.js must not use outdated April 17 date');
  for (const photoUrl of APPROVED_THREE) {
    assert.ok(contentJs.includes(photoUrl), `js/content.js must include ${photoUrl}`);
  }

  for (const relPath of [
    '../lt/azuolynas-fest-2026.html',
    '../en/azuolynas-fest-2026.html'
  ]) {
    const html = fs.readFileSync(new URL(relPath, import.meta.url), 'utf8');
    assert.match(html, new RegExp(`<meta\\s+property="og:image"\\s+content="${COVER_6612.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`), `${relPath} og:image should be 6612`);
    assert.match(html, /"startDate":\s*"2026-04-30"/, `${relPath} JSON-LD startDate should be 2026-04-30`);
    assert.match(html, /"endDate":\s*"2026-04-30"/, `${relPath} JSON-LD endDate should be 2026-04-30`);
    assert.doesNotMatch(html, /15:00|18:00/, `${relPath} must not contain unconfirmed ceremony times`);
    assert.doesNotMatch(html, /2026-04-17|2026 m\. balandžio 17 d\.|April 17(?:th)?,\s*2026/, `${relPath} must not use outdated April 17 date`);
    for (const photoUrl of APPROVED_THREE) {
      assert.ok(html.includes(photoUrl), `${relPath} must render ${photoUrl}`);
    }
    for (const hiddenUrl of HIDDEN_2026_PHOTOS) {
      assert.equal(html.includes(hiddenUrl), false, `${relPath} must not render hidden photo ${hiddenUrl}`);
    }
  }

  for (const indexRel of ['../lt/index.html', '../en/index.html']) {
    const idxHtml = fs.readFileSync(new URL(indexRel, import.meta.url), 'utf8');
    for (const photoUrl of APPROVED_THREE) {
      assert.ok(idxHtml.includes(photoUrl), `${indexRel} should include approved photo ${photoUrl}`);
    }
    assert.match(idxHtml, /What If/, `${indexRel} should mention FEST 2026 What If theme`);
    assert.doesNotMatch(idxHtml, /2026 m\. balandžio 17 d\.|April 17th, 2026/, `${indexRel} must use April 30 date for FEST 2026`);
  }
});

test('Priority 1: ARIA tablist/tab/tabpanel semantics, keyboard navigation, and accessible lightbox dialog', () => {
  for (const rel of ['../lt/index.html', '../en/index.html']) {
    const html = fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
    assert.match(html, /<div class="photo-albums-tabs" id="photoAlbumTabs" role="tablist"/);
    assert.match(html, /id="archivePhotosContainer"[^>]*role="tabpanel"[^>]*aria-labelledby=/);
    assert.match(html, /id="resultsFilterBar"[^>]*role="tablist"/);
    assert.match(html, /id="winnersListContainer"[^>]*role="tabpanel"/);
    assert.match(html, /id="votingTabsGroup"[^>]*role="tablist"/);
    assert.match(html, /id="filmsGalleryContainer"[^>]*role="tabpanel"/);
    assert.match(html, /id="lightboxModal"[^>]*role="dialog"[^>]*aria-modal="true"/);
  }

  const votingHtml = fs.readFileSync(new URL('../voting.html', import.meta.url), 'utf8');
  assert.match(votingHtml, /role="tablist"/);
  assert.match(votingHtml, /role="tab"[^>]*aria-selected="true"[^>]*aria-controls="votingFilmsContainer"/);
  assert.match(votingHtml, /id="votingFilmsContainer"[^>]*role="tabpanel"/);

  const lightboxJs = fs.readFileSync(new URL('../js/photo-lightbox.js', import.meta.url), 'utf8');
  assert.match(lightboxJs, /role="tab"[^>]*aria-selected=/);
  assert.match(lightboxJs, /aria-controls="archivePhotosContainer"/);
  assert.match(lightboxJs, /ArrowLeft/);
  assert.match(lightboxJs, /ArrowRight/);
  assert.match(lightboxJs, /e\.key === "Home"/);
  assert.match(lightboxJs, /e\.key === "End"/);
  assert.match(lightboxJs, /e\.key === "Tab"/);
  assert.match(lightboxJs, /role="dialog"/);
  assert.match(lightboxJs, /aria-modal="true"/);

  const votingJs = fs.readFileSync(new URL('../js/voting-and-winners.js', import.meta.url), 'utf8');
  assert.match(votingJs, /aria-selected/);
  assert.match(votingJs, /ArrowRight/);
  assert.match(votingJs, /ArrowLeft/);
});

test('Priority 2 & 3: YouTube embeds use click-to-load facades and static pages avoid unconditional /api/* calls', async () => {
  for (const rel of ['../lt/index.html', '../en/index.html', '../lt/azuolynas-fest-2026.html', '../en/azuolynas-fest-2026.html']) {
    const html = fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
    assert.doesNotMatch(html, /<iframe[^>]+youtube(?:-nocookie)?\.com/i, `${rel} must not load eager YouTube iframes`);
  }

  const ytJs = fs.readFileSync(new URL('../js/yt-facade.js', import.meta.url), 'utf8');
  assert.match(ytJs, /<button type="button" class="yt-facade-btn"/);
  assert.match(ytJs, /youtube-nocookie\.com\/embed\//);
  assert.match(ytJs, /loading="lazy"/);
  assert.match(ytJs, /ensureYouTubePreconnect/);

  let calls = [];
  const ctx = vm.createContext({
    URL, Headers, Request,
    sessionStorage: { getItem: () => null },
    location: { href: 'https://www.azuolynasfilmfestival.lt/lt/index.html', origin: 'https://www.azuolynasfilmfestival.lt', hostname: 'www.azuolynasfilmfestival.lt' },
    fetch: async (url) => { calls.push(url); return { ok: true }; }
  });
  ctx.window = ctx;
  vm.runInContext(fs.readFileSync(new URL('../js/server-api.js', import.meta.url), 'utf8'), ctx);
  assert.equal(await ctx.FestivalApi.hasServer(), false);
  assert.equal(calls.length, 0, 'Static custom domain must not probe /health or /api/*');

  for (const rel of ['../lt/index.html', '../en/index.html', '../lt/azuolynas-fest-2026.html', '../en/azuolynas-fest-2026.html', '../voting.html', '../live.html', '../stream-overlay.html']) {
    const html = fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
    assert.doesNotMatch(html, /fetch\(["']\/api\/editions["']\)/, `${rel} must not call missing /api/editions`);
  }
});

test('Priority 4: public pages use modular lazy Firebase v10.8.0 (no compat SDK) with transaction support', () => {
  for (const rel of [
    '../lt/index.html', '../en/index.html', '../voting.html', '../live.html',
    '../lt/azuolynas-fest-2027.html', '../en/azuolynas-fest-2027.html',
    '../lt/azuolynas-fest-2026.html', '../en/azuolynas-fest-2026.html'
  ]) {
    const html = fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
    assert.doesNotMatch(html, /firebase-app-compat\.js|firebase-auth-compat\.js|firebase-firestore-compat\.js/, `${rel} must not load compat SDK`);
  }
  const lazyJs = fs.readFileSync(new URL('../js/firebase-public-lazy.js', import.meta.url), 'utf8');
  assert.match(lazyJs, /firebasejs\/10\.8\.0\//);
  assert.match(lazyJs, /IntersectionObserver/);
  assert.match(lazyJs, /runTransaction:/);
  assert.match(lazyJs, /delete:\s*\(/);
  assert.doesNotMatch(lazyJs, /enableIndexedDbPersistence/);
});

test('Priority 5 & 6: public images include explicit dimensions, CSS/JS assets are minified, and pages inline critical CSS with deferred scripts', () => {
  const publicHtml = [
    '../lt/index.html', '../en/index.html',
    '../lt/azuolynas-fest-2027.html', '../en/azuolynas-fest-2027.html',
    '../lt/azuolynas-fest-2026.html', '../en/azuolynas-fest-2026.html',
    '../voting.html', '../live.html',
    '../lt/faq.html', '../en/faq.html',
    '../lt/privatumo-politika.html', '../lt/naudojimosi-taisykles.html',
    '../en/privacy-policy.html', '../en/terms-of-service.html'
  ];
  for (const [rel, ltHref, enHref] of [
    ['../privacy-policy.html', 'lt/privatumo-politika.html', 'en/privacy-policy.html'],
    ['../terms-of-service.html', 'lt/naudojimosi-taisykles.html', 'en/terms-of-service.html']
  ]) {
    const html = fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
    assert.ok(html.length < 5000, `${rel} should be a lightweight redirect`);
    assert.ok(html.includes(ltHref) && html.includes(enHref), `${rel} must link both LT and EN pages`);
  }
  for (const rel of publicHtml) {
    const html = fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
    assert.match(html, /<style id="criticalCss">/, `${rel} missing inline criticalCss`);
    assert.match(html, /style\.min\.css" media="print" onload="this\.media='all'"/, `${rel} missing async style.min.css`);
    for (const m of html.matchAll(/<img\b[^>]*>/g)) {
      assert.match(m[0], /width=/i, `${rel} <img> missing width: ${m[0].slice(0, 80)}`);
      assert.match(m[0], /height=/i, `${rel} <img> missing height: ${m[0].slice(0, 80)}`);
    }
    for (const s of html.matchAll(/<script\b([^>]*src="[^"]+"[^>]*)>/g)) {
      assert.match(s[1], /\bdefer\b/, `${rel} external script must be deferred: ${s[0]}`);
      if (!/https?:/.test(s[1])) {
        assert.match(s[1], /\.min\.js["']/, `${rel} local script should use .min.js: ${s[0]}`);
      }
    }
  }

  for (const [srcRel, minRel] of [
    ['../style.css', '../style.min.css'],
    ['../live.css', '../live.min.css'],
    ['../config.js', '../config.min.js'],
    ['../js/firebase-public-lazy.js', '../js/firebase-public-lazy.min.js'],
    ['../js/content-public.js', '../js/content-public.min.js'],
    ['../js/yt-facade.js', '../js/yt-facade.min.js'],
    ['../js/photo-lightbox.js', '../js/photo-lightbox.min.js'],
    ['../js/voting-and-winners.js', '../js/voting-and-winners.min.js'],
    ['../js/burger-menu.js', '../js/burger-menu.min.js'],
    ['../js/server-api.js', '../js/server-api.min.js']
  ]) {
    const rawSize = fs.statSync(new URL(srcRel, import.meta.url)).size;
    const minSize = fs.statSync(new URL(minRel, import.meta.url)).size;
    assert.ok(minSize < rawSize, `${minRel} (${minSize} B) must be smaller than ${srcRel} (${rawSize} B)`);
  }
});

test('Admin participant PDF download avoids static HTTP 405 and builds a valid client PDF fallback', async () => {
  const pdfClient = await import('../js/submission-pdf-client.js');
  const filename = pdfClient.buildReadablePdfFilename({
    directorFirstName: 'Ąžuolas',
    directorLastName: 'Žukauskas',
    filmTitle: 'Šviesa tamsoje'
  });
  assert.equal(filename, 'Azuolas_Zukauskas_-_Sviesa_tamsoje.pdf');

  const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9]);
  const pdfBytes = pdfClient.buildPdfFromJpegPages([
    { jpegBytes: fakeJpeg, pixelWidth: 1240, pixelHeight: 1754 }
  ]);
  const asciiHead = Buffer.from(pdfBytes.slice(0, 8)).toString('ascii');
  const asciiTail = Buffer.from(pdfBytes.slice(-32)).toString('ascii');
  assert.ok(asciiHead.startsWith('%PDF-1.4'), 'Client PDF must emit valid %PDF-1.4 header');
  assert.ok(asciiTail.includes('%%EOF'), 'Client PDF must terminate with %%EOF');

  const submissionsJs = fs.readFileSync(new URL('../js/submissions.js', import.meta.url), 'utf8');
  assert.match(submissionsJs, /generateClientSubmissionPdf/);
  assert.match(submissionsJs, /hasBackendServer\(\)/);
  assert.ok(submissionsJs.indexOf('hasBackendServer()') < submissionsJs.indexOf('/api/admin/submissions/pdf'));
});

test('voting.html keeps public voting gated explicitly by ceremony-day settings (resolveVotingStatus)', () => {
  const votingHtml = fs.readFileSync(new URL('../voting.html', import.meta.url), 'utf8');
  assert.match(votingHtml, /const status = resolveVotingStatus\(primary\);/);
  assert.match(votingHtml, /globalSettings\.votingStatus = status;/);
  assert.match(votingHtml, /globalSettings\.votingOpen = status === ["']open["'];/);
  assert.doesNotMatch(votingHtml, /const hasInVotingFilms = moviesList\.some/);
});

test('Admin Jury & Winners UI keeps winners clickable/editable live with Firestore-first sync and no raw prompts', () => {
  const adminHtml = fs.readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
  for (const requiredId of [
    'id="filterVotingStage"',
    'id="winnersManagerCard"',
    'id="adminSelectFilm"',
    'id="adminAwardTitle"',
    'id="adminJuryPlace"',
    'id="assignWinnerBtn"',
    'id="adminWinnersList"',
    'id="winnerEditModal"',
    'id="mJuryPlace"'
  ]) {
    assert.ok(adminHtml.includes(requiredId), `admin.html missing ${requiredId}`);
  }

  const votingAnalyticsJs = fs.readFileSync(new URL('../js/voting-analytics.js', import.meta.url), 'utf8');
  assert.match(votingAnalyticsJs, /subscribeVotingAnalytics/);
  assert.match(votingAnalyticsJs, /collection\(["']judge_evaluations["']\)(?:\.limit\(\d+\))?\.onSnapshot/);
  assert.match(votingAnalyticsJs, /openWinnerEditModal/);
  assert.match(votingAnalyticsJs, /Keisti laureatą/);
  assert.match(votingAnalyticsJs, /btn-toggle-live-voting/);
  assert.match(votingAnalyticsJs, /collection\(["']stream_config["']\)\.doc\(["']broadcast["']\)/);
  assert.doesNotMatch(votingAnalyticsJs, /\bwindow\.prompt\(|\bprompt\(/);

  const submissionsJs = fs.readFileSync(new URL('../js/submissions.js', import.meta.url), 'utf8');
  assert.match(submissionsJs, /openWinnerEditModal/);
  assert.match(submissionsJs, /edit-winner/);
  assert.match(submissionsJs, /notifySubmissionsUpdated/);
  assert.ok(submissionsJs.indexOf('db.collection("submissions").doc(filmId).update') < submissionsJs.indexOf('/api/admin/declare-winner'));
  assert.ok(submissionsJs.indexOf('hasBackendServer()') < submissionsJs.indexOf('/api/admin/revoke-winner'));
});

test('Real finalist films & full participant names power admin graphics, stream overlay, public voting, and HTML emails', () => {
  const adminMainJs = fs.readFileSync(new URL('../js/admin-main.js', import.meta.url), 'utf8');
  assert.match(adminMainJs, /subscribeVotingAnalytics/);
  assert.match(adminMainJs, /db\.collection\(["']stream_config["']\)\.doc\(["']broadcast["']\)/);
  assert.match(adminMainJs, /directorFirstName,\s*film\.directorLastName/);

  const overlayHtml = fs.readFileSync(new URL('../stream-overlay.html', import.meta.url), 'utf8');
  assert.match(overlayHtml, /firestore\.googleapis\.com\/v1\/projects\/filmfest-509606/);
  assert.match(overlayHtml, /stream_config\/broadcast/);
  assert.match(overlayHtml, /directorFirstName,\s*film\.directorLastName/);

  const h2hJs = fs.readFileSync(new URL('../h2h-export.js', import.meta.url), 'utf8');
  assert.match(h2hJs, /directorFirstName,\s*item\.directorLastName/);

  const votingHtml = fs.readFileSync(new URL('../voting.html', import.meta.url), 'utf8');
  assert.match(votingHtml, /\[film\.directorFirstName,\s*film\.directorLastName\]/);
  assert.doesNotMatch(votingHtml, /Official festival competition selection\./);
  assert.match(votingHtml, /film\.awardTitle/);

  const votingJs = fs.readFileSync(new URL('../js/voting-and-winners.js', import.meta.url), 'utf8');
  assert.match(votingJs, /formatParticipantName/);
  assert.match(votingJs, /directorFirstName,\s*film\.directorLastName/);
  assert.match(votingJs, /juryPlace/);

  const dashboardJs = fs.readFileSync(new URL('../admin-dashboard.js', import.meta.url), 'utf8');
  assert.match(dashboardJs, /hasServer/);

  const emailCtx = vm.createContext({ module: { exports: {} }, exports: {} });
  emailCtx.window = emailCtx;
  vm.runInContext(fs.readFileSync(new URL('../email-templates.js', import.meta.url), 'utf8'), emailCtx);
  const { generateEmailHtml, generateSubmissionPlainText } = emailCtx;

  const htmlLt = generateEmailHtml('winner', 'lt', {
    directorFirstName: 'Aistė',
    directorLastName: 'Kazlauskaitė',
    filmTitle: 'Šviesos šešėlyje',
    category: 'II Kategorija (14–18 m.)',
    institution: 'Kauno gimnazija',
    awardTitle: '1-oji vieta — Geriausias filmas',
    juryPlace: 1
  });
  assert.match(htmlLt, /Aistė Kazlauskaitė/);
  assert.match(htmlLt, /Šviesos šešėlyje/);
  assert.match(htmlLt, /1-oji vieta — Geriausias filmas/);
  assert.match(htmlLt, /1-oji vieta/);

  const plainLt = generateSubmissionPlainText({
    name: 'Aistė Kazlauskaitė',
    filmTitle: 'Šviesos šešėlyje',
    category: 'II Kategorija',
    email: 'aiste@example.lt',
    phone: '+37060000000',
    location: 'Kaunas, Lietuva',
    awardTitle: '1-oji vieta',
    juryPlace: 1
  });
  assert.match(plainLt, /1-oji vieta/);
  assert.match(plainLt, /Komisijos vieta:\s*1/);
});

test('content-public.js resolves dynamic edition URLs, sanitizes story HTML, and updates header nav cleanly', () => {
  const navEl = { innerHTML: '' };
  const ctx = vm.createContext({
    location: { pathname: '/lt/index.html' },
    document: {
      querySelector: (sel) => (sel === 'header .header-edition-nav' ? navEl : null)
    }
  });
  ctx.window = ctx;
  vm.runInContext(fs.readFileSync(new URL('../js/content-public.js', import.meta.url), 'utf8'), ctx);
  const api = ctx.FestivalContentPublic;

  assert.equal(api.resolveEditionUrl('2027', 'lt'), 'azuolynas-fest-2027.html');
  assert.equal(api.resolveEditionUrl('2026', 'en'), 'azuolynas-fest-2026.html');
  assert.equal(api.resolveEditionUrl('2028', 'lt'), 'index.html#editions');
  assert.equal(api.safeUrl('javascript:alert(1)', 'fallback.jpg'), 'fallback.jpg');

  const safeStory = api.sanitizeEditorialStory('<b>Labas</b>\n\n<script>alert(1)</script>');
  assert.match(safeStory, /<b>Labas<\/b>/);
  assert.doesNotMatch(safeStory, /<script>/);

  api.updateHeaderEditionNav({
    '2028': { year: '2028', _fromContentDoc: true },
    '2027': { year: '2027', _fromContentDoc: true },
    '2026': { year: '2026', _fromContentDoc: true }
  }, 'lt', '2028');
  assert.match(navEl.innerHTML, /href="index\.html#editions" class="header-edition-link active">2028<\/a>/);
  assert.match(navEl.innerHTML, /href="azuolynas-fest-2027\.html"/);
  assert.match(navEl.innerHTML, /href="azuolynas-fest-2026\.html"/);
});

test('firestore.rules, storage.rules, and GitHub Actions SEO sync enforce schema & zero secrets', () => {
  const firestoreRules = fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  assert.match(firestoreRules, /match \/content\/\{contentId\}/);
  assert.match(firestoreRules, /isValidFestivalContent\(incoming\(\)\)/);

  const storageRules = fs.readFileSync(new URL('../storage.rules', import.meta.url), 'utf8');
  assert.match(storageRules, /ai-studio-azuolynasinterna-cd7ce36e-5213-4751-8aa0-a7141d397a83/);
  assert.match(storageRules, /match \/content\/\{allPaths=\*\*\}/);

  const syncSeoJs = fs.readFileSync(new URL('../scripts/sync-seo.mjs', import.meta.url), 'utf8');
  assert.match(syncSeoJs, /PROJECT_ID\s*=\s*['"]filmfest-509606['"]/);
  assert.match(syncSeoJs, /DATABASE_ID\s*=\s*['"]ai-studio-azuolynasinterna-cd7ce36e-5213-4751-8aa0-a7141d397a83['"]/);
  assert.match(syncSeoJs, /firestore\.googleapis\.com\/v1\/projects\/\$\{PROJECT_ID\}\/databases\/\$\{DATABASE_ID\}\/documents\/content/);
  assert.doesNotMatch(syncSeoJs, /AIza|BEGIN PRIVATE KEY|SERVICE_ACCOUNT/);

  const workflowYml = fs.readFileSync(new URL('../.github/workflows/sync-seo.yml', import.meta.url), 'utf8');
  assert.match(workflowYml, /node scripts\/sync-seo\.mjs/);
  assert.doesNotMatch(workflowYml, /secrets\.[A-Z0-9_]*KEY|FIREBASE_SERVICE_ACCOUNT/);
});

test('Batch 2 & 4: Submission success screen exposes PDF download CTA and public pages enforce FEST 2027 theme, venue Vytauto pr. 50, and SEO parity', () => {
  for (const rel of ['../lt/index.html', '../en/index.html']) {
    const html = fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
    assert.ok(html.includes('id="downloadSuccessPdfBtn"'), `${rel} missing #downloadSuccessPdfBtn`);
  }

  for (const rel of [
    '../index.html',
    '../lt/index.html',
    '../en/index.html',
    '../lt/azuolynas-fest-2027.html',
    '../en/azuolynas-fest-2027.html',
    '../lt/azuolynas-fest-2026.html',
    '../en/azuolynas-fest-2026.html',
    '../live.html'
  ]) {
    const html = fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
    assert.ok(html.includes('Vytauto pr. 50'), `${rel} must use venue Vytauto pr. 50`);
    assert.doesNotMatch(html, /Vytauto[^0-9<]{1,12}44\b/i, `${rel} must not contain old venue number 44`);
  }

  const lt2027 = fs.readFileSync(new URL('../lt/azuolynas-fest-2027.html', import.meta.url), 'utf8');
  const en2027 = fs.readFileSync(new URL('../en/azuolynas-fest-2027.html', import.meta.url), 'utf8');
  assert.match(lt2027, /<title>[^<]*Mano pašaukimas[^<]*<\/title>/);
  assert.match(en2027, /<title>[^<]*MY PURPOSE[^<]*<\/title>/);

  const syncSeo = fs.readFileSync(new URL('../scripts/sync-seo.mjs', import.meta.url), 'utf8');
  assert.match(syncSeo, /file:\s*['"]index\.html['"]/);
  assert.match(syncSeo, /\(<title\\b\[\^>\]\*>\)/);
});

test('Batch 3A: FirebaseClient routes stream/token/resend operations directly to Firestore on static hosting with zero /api/* calls', async () => {
  const f = fixture({
    'settings/festival': { streamLive: false },
    'stream_config/broadcast': { isLive: false }
  });
  const apiCalls = [];
  const encoder = new TextEncoder();
  const webCrypto = {
    subtle: {
      digest: async (alg, data) => {
        const nodeAlg = String(alg).toLowerCase().replace('-', '');
        return crypto.createHash(nodeAlg).update(Buffer.from(data)).digest().buffer;
      }
    }
  };
  Object.assign(f.context, {
    TextEncoder,
    crypto: webCrypto,
    FestivalApi: { hasServer: async () => false },
    sessionStorage: { getItem: (k) => (k === 'admin_user_email' ? 'azuolynasfilmfestival@gmail.com' : null) },
    fetch: async (url) => { apiCalls.push(url); return { ok: false, status: 405 }; }
  });
  f.context.firebase = {
    auth: () => f.authentication,
    firestore: Object.assign(() => f.database, {
      FieldValue: {
        serverTimestamp: () => ({ sentinel: 'timestamp' }),
        delete: () => ({ sentinel: 'delete' })
      },
      Timestamp: {
        fromDate: (d) => ({ _seconds: Math.floor(d.getTime() / 1000) }),
        fromMillis: (ms) => ({ toMillis: () => ms })
      }
    })
  };
  vm.runInContext(fs.readFileSync(new URL('../js/mail-client.js', import.meta.url), 'utf8'), f.context);
  vm.runInContext(fs.readFileSync(new URL('../js/firebase-client.js', import.meta.url), 'utf8'), f.context);

  const created = await f.context.FirebaseClient.request('stream.viewers.create', {
    method: 'POST',
    body: {
      name: 'Jonas Kazlauskas',
      email: 'jonas@example.lt',
      role: 'teacher',
      sendEmail: true,
      expiresHours: 24
    }
  });
  assert.equal(created.success, true);
  assert.ok(created.token && created.token.length >= 12);
  assert.equal(apiCalls.length, 0, 'Static host stream.viewers.create must not hit /api/*');

  const expectedHash = crypto.createHash('sha256').update(created.token).digest('hex');
  assert.ok(f.store.has(`live_viewers/${created.token}`), 'live_viewers/{token} must be created');
  assert.ok(f.store.has(`stream_tokens/${expectedHash}`), 'stream_tokens/{sha256} must be mirrored');
  assert.equal(typeof f.store.get(`stream_tokens/${expectedHash}`).expiresAt._seconds, 'number');
  assert.equal([...f.store.keys()].filter((k) => k.startsWith('mail/')).length, 1);

  const statusRes = await f.context.FirebaseClient.request('stream.status', {
    method: 'POST',
    body: { isLive: true }
  });
  assert.equal(statusRes.success, true);
  assert.equal(f.store.get('stream_config/broadcast').isLive, true);
  assert.equal(f.store.get('settings/festival').streamLive, true);

  const resendRes = await f.context.FirebaseClient.request('resend-live-link', {
    method: 'POST',
    body: { email: 'jonas@example.lt', lang: 'lt' }
  });
  assert.equal(resendRes.success, true);
  assert.equal([...f.store.keys()].filter((k) => k.startsWith('mail/')).length, 2);
  assert.equal(apiCalls.length, 0, 'Static host resend-live-link must not hit /api/*');
});

test('Batch 3B: qr-code.js encodes valid ISO/IEC 18004 QR matrices and static host guards wrap remaining admin /api/* endpoints', () => {
  const fillCalls = [];
  const fakeCanvas = {
    width: 0,
    height: 0,
    style: {},
    setAttribute() {},
    getContext: () => ({
      fillStyle: '#000',
      fillRect: (...args) => fillCalls.push(args)
    })
  };
  const ctx = vm.createContext({
    TextEncoder,
    document: { createElement: () => fakeCanvas }
  });
  ctx.window = ctx;
  vm.runInContext(fs.readFileSync(new URL('../qr-code.js', import.meta.url), 'utf8'), ctx);

  const qr = ctx.FestivalQR.encodeMatrix('https://www.azuolynasfilmfestival.lt/live.html?token=cfs_test_token_123');
  assert.ok(qr.size >= 21 && (qr.size - 21) % 4 === 0, `QR size ${qr.size} must follow 21 + 4*(v-1)`);
  // Top-left 7x7 finder pattern outer ring is dark, inner 5x5 border is light, 3x3 center is dark
  assert.equal(qr.matrix[0][0], 1);
  assert.equal(qr.matrix[0][6], 1);
  assert.equal(qr.matrix[1][1], 0);
  assert.equal(qr.matrix[3][3], 1);
  // Alternating dark-light timing pattern on row 6 between columns 8..size-9
  assert.equal(qr.matrix[6][8], 1);
  assert.equal(qr.matrix[6][9], 0);

  const container = { innerHTML: '', appendChild(el) { this.child = el; } };
  ctx.FestivalQR.render(container, 'https://www.azuolynasfilmfestival.lt/live.html?token=abc', 200);
  assert.ok(container.child === fakeCanvas);
  assert.ok(fillCalls.length > 50);

  for (const rel of ['../js/settings.js', '../js/invite-modal.js', '../js/notifications-log.js', '../js/users.js', '../js/auth.js', '../js/diagnostics.js']) {
    const src = fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
    assert.match(src, /hasBackendServer|FestivalApi\.hasServer/, `${rel} must guard /api/* calls for static hosting`);
  }
});

test('Instagram share modal removed, criticalCss prevents overlay flash, edition pages follow mockup, and zero legacy IMG_34 URLs remain', () => {
  for (const rel of ['../lt/index.html', '../en/index.html']) {
    const html = fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
    assert.equal(html.includes('instagramShareModal'), false, `${rel} must not contain #instagramShareModal`);
    assert.equal(html.includes('openInstagramModal'), false, `${rel} must not reference openInstagramModal`);
    assert.equal(html.includes('share-modal-overlay'), false, `${rel} must not contain .share-modal-overlay`);
  }

  const styleCss = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  assert.doesNotMatch(styleCss, /\.share-modal/, 'style.css must not contain .share-modal rules');

  const socialJs = fs.readFileSync(new URL('../js/social-share.js', import.meta.url), 'utf8');
  assert.doesNotMatch(socialJs, /instagramShareModal|openInstagramModal/, 'social-share.js must not reference deleted share modal');
  assert.match(socialJs, /navigator\.share/, 'social-share.js should support native Web Share API');

  for (const rel of [
    '../lt/azuolynas-fest-2026.html',
    '../en/azuolynas-fest-2026.html',
    '../lt/azuolynas-fest-2027.html',
    '../en/azuolynas-fest-2027.html'
  ]) {
    const html = fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
    assert.match(html, /class="ed-top"/, `${rel} must use mockup .ed-top hero`);
    assert.match(html, /class="ed-facts"/, `${rel} must use mockup .ed-facts bar`);
    assert.match(html, /class="ed-sec"/, `${rel} must use mockup .ed-sec 2-column sections`);
    assert.match(html, /<figure class="ed-fig"/, `${rel} must use <figure class="ed-fig"> with captions below`);
    assert.match(html, /cms-hydrating/, `${rel} must prevent unhydrated CMS text flash`);
    assert.doesNotMatch(html, /gallery-overlay-hint/, `${rel} must not overlay text on photos`);
  }

  const publicFilesToScan = [
    '../index.html', '../voting.html', '../live.html', '../privacy-policy.html', '../terms-of-service.html',
    '../lt/index.html', '../en/index.html', '../lt/azuolynas-fest-2026.html', '../en/azuolynas-fest-2026.html',
    '../lt/azuolynas-fest-2027.html', '../en/azuolynas-fest-2027.html',
    '../lt/faq.html', '../en/faq.html', '../lt/privatumo-politika.html', '../en/privacy-policy.html',
    '../lt/naudojimosi-taisykles.html', '../en/terms-of-service.html',
    '../js/content-public.js', '../js/photo-lightbox.js', '../js/content.js'
  ];
  for (const rel of publicFilesToScan) {
    const body = fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
    assert.doesNotMatch(body, /IMG_34/, `${rel} must not contain legacy IMG_34 URLs`);
    if (rel.endsWith('.html') && body.includes('<style id="criticalCss">')) {
      assert.match(body, /\.modal-curtain:not\(\.active\)/, `${rel} criticalCss must hide inactive overlays synchronously`);
    }
  }

  const ctx = vm.createContext({ location: { pathname: '/lt/index.html' } });
  ctx.window = ctx;
  vm.runInContext(fs.readFileSync(new URL('../js/content-public.js', import.meta.url), 'utf8'), ctx);
  const filtered = ctx.FestivalContentPublic.filterVisiblePhotos([
    { url: 'https://i.postimg.cc/vmKKp6m6/ceremonija-2026-03-6612.jpg' },
    { url: 'https://i.postimg.cc/5trrZFtv/ceremonija-2026-02.jpg', hidden: true },
    { url: 'https://firebasestorage.googleapis.com/v0/b/azuolynas-film-fest.firebasestorage.app/o/IMG_3463.jpeg?alt=media' }
  ]);
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].url, 'https://i.postimg.cc/vmKKp6m6/ceremonija-2026-03-6612.jpg');
});

test('edition.html removed, new IMG_7102 logo applied across favicons & footers, and admin panel fixes remain intact', () => {
  assert.equal(fs.existsSync(new URL('../lt/edition.html', import.meta.url)), false, 'lt/edition.html must be deleted');
  assert.equal(fs.existsSync(new URL('../en/edition.html', import.meta.url)), false, 'en/edition.html must be deleted');

  const sitemap = fs.readFileSync(new URL('../sitemap.xml', import.meta.url), 'utf8');
  assert.doesNotMatch(sitemap, /edition\.html/, 'sitemap.xml must not reference edition.html');

  for (const rel of ['../index.html', '../admin.html', '../voting.html', '../live.html', '../lt/index.html', '../en/index.html']) {
    const html = fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
    assert.ok(html.includes('IMG_7102_3932b9fb.png'), `${rel} must reference new logo IMG_7102_3932b9fb.png`);
  }

  for (const rel of ['../lt/index.html', '../en/index.html', '../lt/azuolynas-fest-2027.html', '../en/azuolynas-fest-2027.html']) {
    const html = fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
    assert.match(html, /class="footer-logo"[^>]*azuolynas-logo-tamsiam-fonui\.png|azuolynas-logo-tamsiam-fonui\.png[^>]*class="footer-logo"/, `${rel} footer must use transparent dark-bg logo`);
  }

  const adminHtml = fs.readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
  for (const marker of [
    'data-admin-section="diagnostics"',
    'id="diagLogsTerminal"',
    'id="filterDiagLogLevel"',
    'id="adminInviteCard"',
    'id="cfgShowResults"',
    'id="usersEmptyState"',
    'id="adminConfirmModal"',
    'id="adminPhotoModal" class="admin-modal-overlay d-none"'
  ]) {
    assert.ok(adminHtml.includes(marker), `admin.html missing ${marker}`);
  }

  for (const rel of ['../js/submissions.js', '../js/stream-admin.js', '../js/notifications-log.js']) {
    const src = fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /window\.open\(/, `${rel} must not use window.open`);
    assert.doesNotMatch(src, /(?:^|[^\w.])confirm\(/m, `${rel} must use showAdminConfirm instead of native confirm()`);
  }
});

test('AI and independent student work rules, intrigue voting toggle, layout fixes, and 404 page are consistent across LT & EN', () => {
  const ltIndex = fs.readFileSync(new URL('../lt/index.html', import.meta.url), 'utf8');
  const enIndex = fs.readFileSync(new URL('../en/index.html', import.meta.url), 'utf8');
  const lt2027 = fs.readFileSync(new URL('../lt/azuolynas-fest-2027.html', import.meta.url), 'utf8');
  const en2027 = fs.readFileSync(new URL('../en/azuolynas-fest-2027.html', import.meta.url), 'utf8');
  const ltTerms = fs.readFileSync(new URL('../lt/naudojimosi-taisykles.html', import.meta.url), 'utf8');
  const enTerms = fs.readFileSync(new URL('../en/terms-of-service.html', import.meta.url), 'utf8');
  const ltFaq = fs.readFileSync(new URL('../lt/faq.html', import.meta.url), 'utf8');
  const enFaq = fs.readFileSync(new URL('../en/faq.html', import.meta.url), 'utf8');
  const page404 = fs.readFileSync(new URL('../404.html', import.meta.url), 'utf8');
  const votingHtml = fs.readFileSync(new URL('../voting.html', import.meta.url), 'utf8');
  const styleCss = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');

  for (const doc of [ltIndex, lt2027, ltTerms, ltFaq]) {
    assert.match(doc, /be suaugusiojo pagalbos|be suaugusiųjų pagalbos/i);
    assert.match(doc, /pagalbinei grafikai ar muzikai\/garsui|pagalbinei grafikai arba muzikai\/garsui/i);
  }
  for (const doc of [enIndex, en2027, enTerms, enFaq]) {
    assert.match(doc, /without adult help/i);
    assert.match(doc, /auxiliary graphics or music\/sound/i);
  }

  for (const idx of [ltIndex, enIndex]) {
    assert.match(idx, /id="dynRule5"/);
    assert.match(idx, /id="consentAiRule"[^>]*required/);
    assert.match(idx, /window\.__publicFilmsListenersAttached/);
    assert.match(idx, /showVotingResults:\s*d\.showVotingResults === true/);
  }

  assert.match(votingHtml, /globalSettings\.showVotingResults === true/);
  assert.match(styleCss, /overflow-x:\s*clip/);
  assert.match(styleCss, /scroll-margin-top:\s*84px/);

  assert.match(page404, /id="cinemaSlate"/);
  assert.match(page404, /id="clapBtn"/);
  assert.match(page404, /\/lt\/index\.html/);
  assert.match(page404, /\/en\/index\.html/);
  assert.match(page404, /\/voting\.html/);
  assert.match(page404, /dash/);
});

test('No-flash admin auth, device-bound /dash/<code> sessions, 404 /dash redirect, and admin_sessions rules', async () => {
  const adminHtml = fs.readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
  assert.ok(adminHtml.includes('id="authCheckingOverlay"'), 'admin.html must render #authCheckingOverlay while checking session');
  assert.match(adminHtml, /<div id="loginSection"[^>]*\bd-none\b/, '#loginSection must start hidden with d-none to prevent login flash');
  assert.match(adminHtml, /<div id="panelSection"[^>]*\bd-none\b/, '#panelSection must start hidden with d-none');
  assert.ok(adminHtml.includes('id="cfgSessionTtlMinutes"'), 'admin.html must include session TTL selector');
  assert.ok(adminHtml.includes('value="broadcastReminder"'), 'admin.html email selects must include broadcastReminder');

  const page404 = fs.readFileSync(new URL('../404.html', import.meta.url), 'utf8');
  assert.match(page404, /replace\('\/admin\.html\?dash=' \+ code \+ extra\)/);
  assert.match(page404, /window\.location\.replace\('\/admin\.html'\s*\+/);

  const serverJs = fs.readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  assert.match(serverJs, /app\.get\('\/dash'/);
  assert.match(serverJs, /app\.get\('\/dash\/:code'/);

  const firestoreRules = fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  assert.match(firestoreRules, /match \/admin_sessions\/\{sessionCode\}/);
  assert.match(firestoreRules, /isValidAdminSession\(incoming\(\), sessionCode\)/);

  // Simulate device-bound /dash/<code> login, valid reload, cross-device rejection, and logout revocation
  const store = new Map([
    ['settings/festival', { sessionTtlMinutes: 60 }]
  ]);
  const makeDb = () => ({
    collection: (col) => ({
      doc: (id) => ({
        get: async () => {
          const val = store.get(`${col}/${id}`);
          return { exists: Boolean(val), data: () => val };
        },
        set: async (data, opts) => {
          const key = `${col}/${id}`;
          const prev = (opts && opts.merge && store.get(key)) || {};
          store.set(key, { ...prev, ...data });
        }
      })
    })
  });
  const makeDom = () => {
    const els = new Map();
    return {
      readyState: 'loading',
      addEventListener() {},
      getElementById(id) {
        if (!els.has(id)) {
          const cls = new Set(id === 'authCheckingOverlay' ? [] : ['d-none']);
          els.set(id, {
            value: '',
            textContent: '',
            innerHTML: '',
            style: {},
            classList: {
              add: (c) => cls.add(c),
              remove: (c) => cls.delete(c),
              contains: (c) => cls.has(c)
            },
            addEventListener() {},
            setAttribute() {},
            click() {}
          });
        }
        return els.get(id);
      }
    };
  };

  const authSrc = fs.readFileSync(new URL('../js/auth.js', import.meta.url), 'utf8')
    .replace(/^import .*;\n/gm, '')
    .replace(/^export /gm, '');

  const localStore1 = new Map();
  const sessStore1 = new Map();
  let urlPath = '/admin.html';
  let urlSearch = '';
  let authCb = null;
  let signedOutCalls = 0;
  const user = { email: 'azuolynasfilmfestival@gmail.com', uid: 'uid_admin_1' };
  const fakeAuth = {
    currentUser: user,
    onAuthStateChanged(cb) { authCb = cb; },
    async signOut() { signedOutCalls += 1; }
  };
  const doc1 = makeDom();
  const win1 = {
    location: {
      get pathname() { return urlPath; },
      get search() { return urlSearch; }
    },
    history: {
      replaceState(_st, _t, next) {
        const [p, q] = String(next).split('?');
        urlPath = p;
        urlSearch = q ? `?${q}` : '';
      }
    }
  };
  const makeFactory = (d, w, ls, ss) => new Function(
    'defaultAuth', 'getFirebaseAuth', 'db', 'AUTHORIZED_ADMIN_EMAILS', 'PRIMARY_SUPERADMIN_EMAIL',
    'auth', 'document', 'window', 'localStorage', 'sessionStorage', 'showToast',
    authSrc + '\nreturn initAuth;'
  )(
    fakeAuth, () => fakeAuth, makeDb(),
    ['azuolynasfilmfestival@gmail.com', 'karina.brdar@gmail.com'],
    'azuolynasfilmfestival@gmail.com',
    fakeAuth, doc1, w, ls, ss, () => {}
  );

  // 1. Fresh login issues a /dash/<code> URL and hides checking overlay + loginSection
  const init1 = makeFactory(doc1, win1, {
    getItem: (k) => localStore1.get(k) || null,
    setItem: (k, v) => localStore1.set(k, String(v))
  }, {
    getItem: (k) => sessStore1.get(k) || null,
    setItem: (k, v) => sessStore1.set(k, String(v)),
    removeItem: (k) => sessStore1.delete(k)
  });
  let loggedInCount = 0;
  init1({ onLoginSuccess: () => { loggedInCount += 1; } });
  await authCb(user);
  assert.equal(loggedInCount, 1);
  assert.match(urlPath, /^\/dash\/[a-f0-9]{24}$/);
  assert.equal(doc1.getElementById('authCheckingOverlay').classList.contains('d-none'), true);
  assert.equal(doc1.getElementById('loginSection').classList.contains('d-none'), true);
  assert.equal(doc1.getElementById('panelSection').classList.contains('d-none'), false);

  const mintedCode = urlPath.replace('/dash/', '');
  const sessionDoc = store.get(`admin_sessions/${mintedCode}`);
  assert.ok(sessionDoc && sessionDoc.deviceId && sessionDoc.expiresAtMs > Date.now());
  assert.equal(sessionDoc.ttlMinutes, 60);

  // 2. Reload on SAME device accepts /dash/<code> without flashing login
  await authCb(user);
  assert.equal(loggedInCount, 2);
  assert.equal(signedOutCalls, 0);

  // 3. Opening same /dash/<code> on a DIFFERENT device rejects back to login and signs out
  const doc2 = makeDom();
  let urlPath2 = `/dash/${mintedCode}`;
  let urlSearch2 = `?dash=${mintedCode}`;
  let authCb2 = null;
  let signedOut2 = 0;
  const fakeAuth2 = {
    currentUser: user,
    onAuthStateChanged(cb) { authCb2 = cb; },
    async signOut() { signedOut2 += 1; }
  };
  const win2 = {
    location: {
      get pathname() { return urlPath2; },
      get search() { return urlSearch2; }
    },
    history: {
      replaceState(_st, _t, next) {
        urlPath2 = String(next);
        urlSearch2 = '';
      }
    }
  };
  const localStore2 = new Map([['aisff_admin_device_id', 'dev_other_browser_9999']]);
  const sessStore2 = new Map();
  const init2 = new Function(
    'defaultAuth', 'getFirebaseAuth', 'db', 'AUTHORIZED_ADMIN_EMAILS', 'PRIMARY_SUPERADMIN_EMAIL',
    'auth', 'document', 'window', 'localStorage', 'sessionStorage', 'showToast',
    authSrc + '\nreturn initAuth;'
  )(
    fakeAuth2, () => fakeAuth2, makeDb(),
    ['azuolynasfilmfestival@gmail.com', 'karina.brdar@gmail.com'],
    'azuolynasfilmfestival@gmail.com',
    fakeAuth2, doc2, win2,
    { getItem: (k) => localStore2.get(k) || null, setItem: (k, v) => localStore2.set(k, String(v)) },
    { getItem: (k) => sessStore2.get(k) || null, setItem: (k, v) => sessStore2.set(k, String(v)), removeItem: (k) => sessStore2.delete(k) },
    () => {}
  );
  init2();
  await authCb2(user);
  assert.equal(signedOut2, 1, 'Cross-device /dash/<code> must force signOut');
  assert.equal(urlPath2, '/admin.html', 'Rejected session must clear /dash/<code> URL');
  assert.equal(doc2.getElementById('loginSection').classList.contains('d-none'), false);
  assert.equal(doc2.getElementById('panelSection').classList.contains('d-none'), true);

  // 4. Logout marks admin_sessions/{code} revoked: true
  await doc1.getElementById('logoutBtn').onclick({ preventDefault() {} });
  assert.equal(store.get(`admin_sessions/${mintedCode}`).revoked, true);
});

test('broadcastReminder pre-event email template includes event time, code, stream link, voting guide, and help contact', () => {
  const emailCtx = vm.createContext({ module: { exports: {} }, exports: {} });
  emailCtx.window = emailCtx;
  vm.runInContext(fs.readFileSync(new URL('../email-templates.js', import.meta.url), 'utf8'), emailCtx);
  const { generateEmailHtml, getEmailSubject, generateSubmissionPlainText } = emailCtx;

  const payload = {
    name: '8b klasė',
    eventTime: '2027 m. balandžio 27 d., 14:00',
    liveToken: 'aisff_cls_abc123',
    liveStreamUrl: 'https://www.azuolynasfilmfestival.lt/live.html?t=aisff_cls_abc123'
  };

  const subjLt = getEmailSubject('broadcastReminder', 'lt', payload);
  const htmlLt = generateEmailHtml('broadcastReminder', 'lt', payload);
  const txtLt = generateSubmissionPlainText('broadcastReminder', 'lt', payload);
  assert.match(subjLt, /Priminimas/);
  for (const body of [htmlLt, txtLt]) {
    assert.match(body, /2027 m\. balandžio 27 d\., 14:00/);
    assert.match(body, /aisff_cls_abc123/);
    assert.match(body, /live\.html\?t=aisff_cls_abc123/);
    assert.match(body, /voting\.html/);
    assert.match(body, /azuolynasfilmfestival@gmail\.com/);
  }

  const htmlEn = generateEmailHtml('broadcastReminder', 'en', payload);
  const txtEn = generateSubmissionPlainText('broadcastReminder', 'en', payload);
  for (const body of [htmlEn, txtEn]) {
    assert.match(body, /aisff_cls_abc123/);
    assert.match(body, /voting\.html/);
    assert.match(body, /azuolynasfilmfestival@gmail\.com/);
  }
});

test('Lossless 300 DPI FlateDecode client PDF encoder & pdfkit generator emit valid PDF with oak logo framing', async () => {
  const pdfClient = await import('../js/submission-pdf-client.js');
  const zlib = await import('node:zlib');

  const w = 4;
  const h = 2;
  const rgba = new Uint8Array([
    10, 20, 30, 255,   15, 25, 35, 255,   15, 25, 35, 255,   100, 120, 140, 255,
    244, 241, 230, 255, 244, 241, 230, 255, 0, 0, 0, 255,    255, 255, 255, 255
  ]);
  const filtered = pdfClient.pngSubFilterRgbFromImageData(rgba, w, h);
  assert.equal(filtered.length, (1 + w * 3) * h);
  assert.equal(filtered[0], 1);
  assert.equal(filtered[1], 10);
  assert.equal(filtered[4], 5);

  const compressedRgb = zlib.deflateSync(filtered);
  const flatePdf = pdfClient.buildPdfFromFlatePages([{ compressedRgb, pixelWidth: w, pixelHeight: h }]);
  const asciiPdf = Buffer.from(flatePdf).toString('latin1');
  assert.ok(asciiPdf.startsWith('%PDF-1.4'));
  assert.match(asciiPdf, /\/Filter \/FlateDecode \/DecodeParms << \/Predictor 12 \/Colors 3 \/BitsPerComponent 8 \/Columns 4 >>/);
  assert.ok(asciiPdf.trimEnd().endsWith('%%EOF'));

  const clientSrc = fs.readFileSync(new URL('../js/submission-pdf-client.js', import.meta.url), 'utf8');
  assert.match(clientSrc, /compact\s*\?\s*1\.25\s*:\s*2\.0/);
  assert.match(clientSrc, /IMG_7102_3932b9fb\.png/);

  const { generateSubmissionPdf } = await import('../pdf-generator.js');
  const serverPdf = await generateSubmissionPdf({
    id: 'sub_test_1',
    submissionLang: 'lt',
    directorFirstName: 'Ąžuolas',
    directorLastName: 'Žukauskas',
    filmTitle: 'Šviesos šešėliai',
    email: 'azuolas@example.lt',
    category: 'II Kategorija (14–18 m.)',
    hasEnglishSubtitles: true,
    synopsis: 'Trumpas filmo aprašymas su lietuviškomis raidėmis ąčęėįšųūž.'
  });
  assert.ok(serverPdf.buffer.length > 5000);
  assert.ok(serverPdf.buffer.subarray(0, 5).toString('ascii') === '%PDF-');
  assert.equal(serverPdf.filename, 'Azuolas_Zukauskas_-_Sviesos_seseliai.pdf');
});

test('stream-overlay.html renders festival logo on a crisp white card and supports per-film sponsor strip', () => {
  const overlayHtml = fs.readFileSync(new URL('../stream-overlay.html', import.meta.url), 'utf8');
  assert.match(overlayHtml, /\.overlay-logo-frame\s*\{[\s\S]*background:\s*(?:var\(--white-plinth\)|#FFFFFF);/i);
  assert.match(overlayHtml, /<div class="overlay-logo-frame">\s*<img[\s\S]*src="public\/assets\/aistudio\/IMG_7102_3932b9fb\.png"/);
  assert.match(overlayHtml, /id="overlayNpSponsor"/);
  assert.match(overlayHtml, /id="overlayNpSponsorLogo"/);
  assert.match(overlayHtml, /pointer-events:\s*none\s*!important/);
  assert.match(overlayHtml, /prefers-reduced-motion:\s*reduce/);
});

test('ceremony.html and js/ceremony.js build Intro -> Category I & Films -> Category II & Films -> Nominations -> Outro + QR', () => {
  const ceremonyHtml = fs.readFileSync(new URL('../ceremony.html', import.meta.url), 'utf8');
  assert.match(ceremonyHtml, /src="qr-code\.js"/);
  assert.match(ceremonyHtml, /src="js\/ceremony\.js"/);
  assert.match(ceremonyHtml, /id="ceremonyHud"/);
  assert.match(ceremonyHtml, /id="sceneDrawer"/);
  assert.match(ceremonyHtml, /body\.obs-clean \.ceremony-hud/);

  const ctx = vm.createContext({
    URLSearchParams,
    Headers,
    fetch: async () => ({ ok: false })
  });
  ctx.window = ctx;
  vm.runInContext(fs.readFileSync(new URL('../js/ceremony.js', import.meta.url), 'utf8'), ctx);
  const ceremony = ctx.FestivalCeremony;

  const sampleFilms = [
    {
      id: 'sub_cat1_a',
      filmTitle: 'Mažas žingsnis',
      directorFirstName: 'Ugnė',
      directorLastName: 'Vaitkutė',
      age: 12,
      category: 'I Kategorija (10-13 m.)',
      location: 'Kaunas, Lietuva',
      institution: 'Ąžuolyno progimnazija',
      videoDurationSeconds: 118,
      synopsis: 'Filmas apie drąsą žengti pirmąjį žingsnį.',
      status: 'winner',
      inVoting: true,
      isWinner: true,
      awardTitle: '1-oji vieta — I Kategorija',
      juryPlace: 1,
      sponsorName: 'Kauno Kino Partneris',
      sponsorLogoUrl: 'https://example.test/partner-logo.png',
      sponsorInfo: 'Specialusis rėmėjo prizas už idėją'
    },
    {
      id: 'sub_cat2_a',
      filmTitle: 'Kelio ženklai',
      directorFirstName: 'Matas',
      directorLastName: 'Kazlauskas',
      age: 17,
      category: 'II Kategorija (14-18 m.)',
      location: 'Vilnius, Lietuva',
      institution: 'Licėjus',
      videoDurationSeconds: 165,
      synopsis: 'Istorija apie pasirinkimą baigus mokyklą.',
      status: 'final',
      inVoting: true
    },
    {
      id: 'sub_rejected',
      filmTitle: 'Atmestas darbas',
      directorFirstName: 'Jonas',
      directorLastName: 'Atmestaitis',
      age: 16,
      category: 'II Kategorija (14-18 m.)',
      status: 'rejected',
      inVoting: false
    }
  ];

  const slides = ceremony.buildCeremonySlides({
    films: sampleFilms,
    festivalMeta: { themeLt: 'Mano pašaukimas', themeEn: 'My Purpose', editionYear: '2027' }
  });

  assert.deepEqual(
    Array.from(slides.map(s => s.id)),
    [
      'intro',
      'cat-1-intro',
      'film-sub_cat1_a',
      'cat-2-intro',
      'film-sub_cat2_a',
      'nominations-intro',
      'nominations-cat1',
      'nominations-cat2',
      'outro'
    ]
  );

  // Intro & Nominations Intro use transparent backgroundless oak+film logo
  const introHtml = ceremony.renderSlideMarkup(slides[0]);
  assert.match(introHtml, /src="assets\/azuolynas-logo-tamsiam-fonui\.png"/);
  assert.doesNotMatch(introHtml, /IMG_7102_3932b9fb\.png/);
  assert.match(introHtml, /My Purpose/);

  const nomIntroHtml = ceremony.renderSlideMarkup(slides.find(s => s.id === 'nominations-intro'));
  assert.match(nomIntroHtml, /src="assets\/azuolynas-logo-tamsiam-fonui\.png"/);
  assert.match(nomIntroHtml, /Nominations &amp; Laureates/);

  // Film with sponsor shows sponsor banner card, film without sponsor omits it
  const cat1FilmHtml = ceremony.renderSlideMarkup(slides.find(s => s.id === 'film-sub_cat1_a'));
  assert.match(cat1FilmHtml, /Ugnė Vaitkutė/);
  assert.match(cat1FilmHtml, /Kauno Kino Partneris/);
  assert.match(cat1FilmHtml, /https:\/\/example\.test\/partner-logo\.png/);
  assert.match(cat1FilmHtml, /Specialusis rėmėjo prizas už idėją/);

  const cat2FilmHtml = ceremony.renderSlideMarkup(slides.find(s => s.id === 'film-sub_cat2_a'));
  assert.match(cat2FilmHtml, /film-scene no-sponsor/);
  assert.doesNotMatch(cat2FilmHtml, /film-sponsor-col/);

  // Nominations grouped by category contain English winner details
  const nomCat1Html = ceremony.renderSlideMarkup(slides.find(s => s.id === 'nominations-cat1'));
  assert.match(nomCat1Html, /1st Place — Category I/);
  assert.doesNotMatch(nomCat1Html, /1-oji vieta/);
  assert.match(nomCat1Html, /Mažas žingsnis/);

  // Outro contains QR mount target and voting URL
  const outroSlide = slides.find(s => s.id === 'outro');
  const outroHtml = ceremony.renderSlideMarkup(outroSlide);
  assert.equal(outroSlide.votingUrl, 'https://www.azuolynasfilmfestival.lt/voting.html');
  assert.match(outroHtml, /id="outroQrContainer"/);
  assert.match(outroHtml, /www\.azuolynasfilmfestival\.lt\/voting\.html/);
});

test('Admin modal & Firebase security rules support per-film sponsor assignment and ceremony OBS links', () => {
  const adminHtml = fs.readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
  for (const id of [
    'mSponsorName',
    'mSponsorLogoUrl',
    'mSponsorLogoFile',
    'mSponsorLogoClearBtn',
    'mSponsorPreviewWrap',
    'mSponsorInfo',
    'btnCopyCeremonyObsUrl'
  ]) {
    assert.ok(adminHtml.includes(`id="${id}"`), `admin.html missing #${id}`);
  }
  assert.match(adminHtml, /href="\/ceremony\.html"/);

  const subsJs = fs.readFileSync(new URL('../js/submissions.js', import.meta.url), 'utf8');
  assert.match(subsJs, /sponsorName:\s*sponsorNameVal/);
  assert.match(subsJs, /sponsors\/\$\{currentEntry\.id\}/);
  assert.match(subsJs, /updateSponsorPreview/);

  const streamAdminJs = fs.readFileSync(new URL('../js/stream-admin.js', import.meta.url), 'utf8');
  assert.match(streamAdminJs, /btnCopyCeremonyObsUrl/);
  assert.match(streamAdminJs, /ceremony\.html\?obs=1/);

  const fsRules = fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  assert.match(fsRules, /!\('sponsorName' in data\)/);
  assert.match(fsRules, /!\('sponsorLogoUrl' in data\)/);

  const stRules = fs.readFileSync(new URL('../storage.rules', import.meta.url), 'utf8');
  assert.match(stRules, /match \/sponsors\/\{allPaths=\*\*\}/);
});

test('Ceremony Graphics Studio, custom meta rendering, and standalone Ceremony/OBS HTML generators work end-to-end', () => {
  const adminHtml = fs.readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
  for (const id of [
    'btnDownloadCeremonyHtml',
    'btnDownloadLeaderboardHtml',
    'btnDownloadSelectedGraphic',
    'gfxSeparateDownloadSelect',
    'gfxSeparateFilmSelect',
    'gfxEditionYear',
    'gfxIntroLogoMode',
    'gfxTypographyScale',
    'gfxAnimationStyle',
    'gfxShowObsLogo',
    'gfxAccentHex',
    'gfxOutroHeading',
    'gfxLivePreviewFrame',
    'gfxPreviewSceneTabs',
    'btnResetCeremonyGraphics'
  ]) {
    assert.ok(adminHtml.includes(`id="${id}"`), `admin.html missing #${id}`);
  }
  assert.match(adminHtml, /src="js\/ceremony\.js"/);

  const ctx = vm.createContext({
    Buffer,
    URLSearchParams,
    Headers,
    fetch: async () => ({ ok: false })
  });
  ctx.window = ctx;
  vm.runInContext(fs.readFileSync(new URL('../qr-code.js', import.meta.url), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(new URL('../js/ceremony.js', import.meta.url), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(new URL('../h2h-export.js', import.meta.url), 'utf8'), ctx);

  const films = [
    {
      id: 'c1_1',
      filmTitle: 'Šviesos kelias',
      directorFirstName: 'Aistė',
      directorLastName: 'Petrauskaitė',
      age: 13,
      category: 'I Kategorija (10-13 m.)',
      location: 'Kaunas, Lithuania',
      institution: 'Ąžuolyno progimnazija',
      videoDurationSeconds: 120,
      status: 'winner',
      isWinner: true,
      inVoting: true,
      juryPlace: 1,
      awardTitle: 'Grand Prix',
      sponsorName: 'Filmo Partneris',
      sponsorLogoUrl: 'https://example.test/film-sponsor.png'
    },
    {
      id: 'c2_1',
      filmTitle: 'Vėjas',
      directorFirstName: 'Lukas',
      directorLastName: 'Jonaitis',
      age: 16,
      category: 'II Kategorija (14-18 m.)',
      status: 'final',
      inVoting: true
    }
  ];

  const customMeta = ctx.FestivalCeremony.normalizeCeremonyMeta({
    editionYear: '2028',
    introLogoMode: 'white-badge',
    typographyScale: 'cinema',
    animationStyle: 'fade',
    showObsLogo: true,
    accentColor: '#D4B88C',
    cat1Title: 'Junior Filmmakers',
    defaultSponsorName: 'General Festival Sponsor',
    outroHeading: 'Vote Live Now'
  });

  const customSlides = ctx.FestivalCeremony.buildCeremonySlides({ films, festivalMeta: customMeta });
  const introCustom = ctx.FestivalCeremony.renderSlideMarkup(customSlides[0]);
  assert.match(introCustom, /intro-logo-white-frame/);
  assert.match(introCustom, /IMG_7102_3932b9fb\.png/);

  const filmWithoutOwnSponsor = ctx.FestivalCeremony.renderSlideMarkup(customSlides.find(s => s.id === 'film-c2_1'));
  assert.match(filmWithoutOwnSponsor, /General Festival Sponsor/);

  const obsHtml = ctx.H2HExport.generateOBSHtml({
    nowPlaying: films[0],
    nextFilm: films[1],
    ceremonyMeta: customMeta
  });
  assert.match(obsHtml, /border-top:\s*2px solid var\(--oak\)/);
  assert.match(obsHtml, /Šviesos kelias/);
  assert.match(obsHtml, /Filmo Partneris/);
  assert.match(obsHtml, /LIVE ON AIR/);
  assert.match(obsHtml, /data:image\/svg\+xml;base64,/);
  assert.match(obsHtml, /data-scale="cinema"/);
  assert.match(obsHtml, /data-anim="fade"/);

  const standaloneCeremony = ctx.H2HExport.generateCeremonyHtml({
    films,
    ceremonyMeta: customMeta
  });
  assert.match(standaloneCeremony, /<!DOCTYPE html>/i);
  assert.match(standaloneCeremony, /Šviesos kelias/);
  assert.match(standaloneCeremony, /Filmo Partneris/);
  assert.match(standaloneCeremony, /General Festival Sponsor/);
  assert.match(standaloneCeremony, /Vote Live Now/);
  assert.doesNotMatch(standaloneCeremony, /ceremony-reticle/);
  assert.doesNotMatch(standaloneCeremony, /border-left:\s*3px/);
  assert.match(standaloneCeremony, /data-scale="cinema"/);
  assert.match(standaloneCeremony, /data-anim="fade"/);
  assert.match(standaloneCeremony, /data:image\/svg\+xml;base64,/);
  assert.match(standaloneCeremony, /ceremonySlidesData/);
  const slidesMatch = standaloneCeremony.match(/<script id="ceremonySlidesData"[^>]*>([\s\S]*?)<\/script>/);
  assert.ok(slidesMatch, 'Expected embedded ceremonySlidesData JSON');
  const parsedSlides = JSON.parse(slidesMatch[1]);
  const parsedOutro = parsedSlides.find((s) => s.id === 'outro');
  assert.ok(parsedOutro, 'Expected outro slide in ceremonySlidesData');
  assert.match(parsedOutro.html, /<svg[^>]+viewBox=/i);

  // Clean ceremony.html also stays free of HUD reticles & pulsing dots
  const ceremonyPageHtml = fs.readFileSync(new URL('../ceremony.html', import.meta.url), 'utf8');
  assert.doesNotMatch(ceremonyPageHtml, /ceremony-reticle/);
  assert.doesNotMatch(ceremonyPageHtml, /border-left:\s*3px/);
});

test('Broadcast graphics are 100% English, support separate HTML scene & background downloads, embedded Base64 logos, OBS toggle, and fast stream overlay', async () => {
  const adminHtml = fs.readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
  assert.match(adminHtml, /<option value="background">/);
  assert.match(adminHtml, /data-preview-scene="background"/);

  const fetchHistory = [];
  class MockFileReader {
    readAsDataURL(blob) {
      this.result = `data:${blob.type};base64,${Buffer.from(blob.bytes).toString('base64')}`;
      if (typeof this.onloadend === 'function') this.onloadend();
    }
  }

  const ctx = vm.createContext({
    Buffer,
    URLSearchParams,
    Headers,
    Blob: class MockBlob {
      constructor(parts, opts = {}) {
        this.parts = parts;
        this.type = opts.type || 'application/octet-stream';
        this.bytes = String(parts[0] || '');
        this.size = this.bytes.length;
      }
    },
    URL: {
      createObjectURL: () => 'blob:mock-download',
      revokeObjectURL: () => {}
    },
    FileReader: MockFileReader,
    document: {
      readyState: 'complete',
      getElementById: () => null,
      addEventListener: () => {},
      createElement: () => ({ click() {}, style: {} }),
      body: { appendChild() {}, removeChild() {} }
    },
    setTimeout,
    fetch: async (url) => {
      fetchHistory.push(url);
      if (url === '/assets/azuolynas-logo-tamsiam-fonui.png') {
        // Simulate GitHub Pages SPA HTML fallback when route is malformed
        return {
          ok: true,
          headers: { get: () => 'text/html; charset=utf-8' },
          blob: async () => ({ type: 'text/html', bytes: '<html>404</html>', size: 16 })
        };
      }
      if (url === 'assets/azuolynas-logo-tamsiam-fonui.png' || url === '/public/assets/aistudio/IMG_7102_3932b9fb.png') {
        return {
          ok: true,
          headers: { get: () => 'image/png' },
          blob: async () => ({ type: 'image/png', bytes: 'PNG_BYTES', size: 9 })
        };
      }
      return { ok: false };
    }
  });
  ctx.window = ctx;
  vm.runInContext(fs.readFileSync(new URL('../qr-code.js', import.meta.url), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(new URL('../js/ceremony.js', import.meta.url), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(new URL('../h2h-export.js', import.meta.url), 'utf8'), ctx);

  // Verify preloadLogos tries root-relative /assets/... and skips text/html SPA fallbacks
  const logos = await ctx.H2HExport.preloadLogos();
  assert.ok(fetchHistory.includes('/assets/azuolynas-logo-tamsiam-fonui.png'));
  assert.ok(logos.transparent.startsWith('data:image/png;base64,'));
  assert.ok(logos.whiteBadge.startsWith('data:image/png;base64,'));

  const films = [
    {
      id: 'film_a',
      filmTitle: 'Echoes of Kaunas',
      directorFirstName: 'Jonas',
      directorLastName: 'Rimkus',
      age: 12,
      category: 'I Kategorija (10-13 m.)',
      location: 'Kaunas, Lithuania',
      institution: 'Azuolynas School',
      videoDurationSeconds: 95,
      status: 'winner',
      isWinner: true,
      inVoting: true,
      votesCount: 42,
      juryPlace: 1,
      awardTitle: '1st Place — Category I'
    },
    {
      id: 'film_b',
      filmTitle: 'Quiet Horizon',
      directorFirstName: 'Ema',
      directorLastName: 'Stonyte',
      age: 16,
      category: 'II Kategorija (14-18 m.)',
      location: 'Vilnius, Lithuania',
      institution: 'Lyceum',
      videoDurationSeconds: 140,
      status: 'final',
      inVoting: true,
      votesCount: 18
    }
  ];

  const payload = {
    films,
    nowPlaying: films[0],
    nextFilm: films[1],
    nominations: [
      {
        title: 'Official Selection',
        category: 'Official Selection',
        films: films.map((f) => ({
          id: f.id,
          title: f.filmTitle,
          director: `${f.directorFirstName} ${f.directorLastName}`,
          category: f.category,
          votes: f.votesCount
        }))
      }
    ],
    ceremonyMeta: ctx.FestivalCeremony.normalizeCeremonyMeta({
      editionYear: '2027',
      themeLt: 'Mano pašaukimas',
      themeEn: 'My Purpose',
      cat1Title: 'Jaunučiai kūrėjai',
      outroHeading: 'Balsuokite už mėgstamiausią filmą!',
      typographyScale: 'cinema',
      animationStyle: 'none',
      showObsLogo: false
    })
  };

  const forbiddenLtTerms = [
    'Tiesiogiai eteryje',
    'DABAR ETERIS',
    'Nominacijos ir Laureatai',
    'Tiesioginės transliacijos rezultatai',
    'Balsų iš viso',
    'Režisierius:',
    'Rėmėjas',
    'Mano pašaukimas',
    'Jaunučiai kūrėjai',
    'Balsuokite už mėgstamiausią filmą',
    'I Kategorija',
    'II Kategorija',
    '1-oji vieta'
  ];

  // Separate scene downloads
  for (const sceneKey of ['intro', 'cat1', 'cat2', 'film:film_b', 'all-films', 'noms', 'outro']) {
    const html = ctx.H2HExport.generateCeremonyHtml(payload, { sceneFilter: sceneKey, obsClean: sceneKey !== 'all-films' });
    assert.match(html, /<!DOCTYPE html>/i, `${sceneKey} should produce complete HTML`);
    assert.match(html, /<html lang="en">/i, `${sceneKey} should use English html lang`);
    assert.match(html, /data-scale="cinema"/, `${sceneKey} should preserve typographyScale`);
    assert.match(html, /data-anim="none"/, `${sceneKey} should preserve animationStyle`);
    assert.doesNotMatch(html, /ceremony-reticle/, `${sceneKey} must not contain AI HUD reticle elements`);
    for (const badTerm of forbiddenLtTerms) {
      assert.equal(html.includes(badTerm), false, `${sceneKey} must not contain Lithuanian term: ${badTerm}`);
    }
    const slidesMatch = html.match(/<script id="ceremonySlidesData"[^>]*>([\s\S]*?)<\/script>/);
    assert.ok(slidesMatch, `${sceneKey} missing ceremonySlidesData`);
    const parsed = JSON.parse(slidesMatch[1]);
    if (sceneKey === 'film:film_b') {
      assert.equal(parsed.length, 1);
      assert.equal(parsed[0].id, 'film-film_b');
      assert.match(html, /class="obs-clean single-plate"/);
    } else if (sceneKey === 'intro') {
      assert.equal(parsed.length, 1);
      assert.match(parsed[0].html, /data:image\/png;base64,/);
    } else if (sceneKey === 'outro') {
      assert.equal(parsed.length, 1);
      assert.match(parsed[0].html, /<svg[^>]+viewBox=/i);
    } else if (sceneKey === 'all-films') {
      assert.equal(parsed.length, 2);
    }
  }

  // Separate Background Plate (16:9 canvas) export + download handler
  const bgHtml = ctx.H2HExport.generateBackgroundHtml(payload);
  assert.match(bgHtml, /Stage Background Plate \(16:9\)/);
  assert.match(bgHtml, /stage-gallery-border/);
  assert.doesNotMatch(bgHtml, /ceremonySlidesData|Echoes of Kaunas/);
  let downloadedBackground = '';
  ctx.H2HExport.triggerDownload = (content) => { downloadedBackground = content; };
  ctx.H2HExport.downloadSingleGraphicHtml('background', payload);
  assert.match(downloadedBackground, /Stage Background Plate \(16:9\)/);

  // Separate Leaderboard Overlay HTML
  const leaderboardHtml = ctx.H2HExport.generateLeaderboardHtml(payload);
  assert.match(leaderboardHtml, /<!DOCTYPE html>/i);
  assert.match(leaderboardHtml, /Live Broadcast Results/);
  assert.match(leaderboardHtml, /Live On Air/);
  assert.match(leaderboardHtml, /Total Votes/);
  assert.match(leaderboardHtml, /data:image\/png;base64,/);
  assert.match(leaderboardHtml, /Echoes of Kaunas/);
  assert.doesNotMatch(leaderboardHtml, /overlay-live-dot|border-left:\s*3px/);
  for (const badTerm of forbiddenLtTerms) {
    assert.equal(leaderboardHtml.includes(badTerm), false, `Leaderboard export must not contain: ${badTerm}`);
  }

  // OBS Lower-Third HTML respects showObsLogo: false & editorial clean styling
  const obsHiddenLogo = ctx.H2HExport.generateOBSHtml(payload);
  assert.match(obsHiddenLogo, /LIVE ON AIR/);
  assert.doesNotMatch(obsHiddenLogo, /class="bug-logo-frame"/);
  assert.doesNotMatch(obsHiddenLogo, /class="plate-logo-frame"/);
  assert.doesNotMatch(obsHiddenLogo, /border-left:\s*3px/);
  for (const badTerm of forbiddenLtTerms) {
    assert.equal(obsHiddenLogo.includes(badTerm), false, `OBS export must not contain: ${badTerm}`);
  }

  // stream-overlay.html uses English broadcast UI, anti-AI decluttered layout, and real-time Firestore snapshot sync
  const overlayHtml = fs.readFileSync(new URL('../stream-overlay.html', import.meta.url), 'utf8');
  assert.match(overlayHtml, /<html lang="en">/i);
  assert.match(overlayHtml, /Live Broadcast Results/);
  assert.match(overlayHtml, /Live On Air/);
  assert.match(overlayHtml, /Total Votes/);
  assert.match(overlayHtml, /function subscribeRealtimeFirestore\(/);
  assert.match(overlayHtml, /\.onSnapshot\(/);
  assert.match(overlayHtml, /\.slice\(0,\s*4\)/);
  assert.match(overlayHtml, /transition:\s*width 0\.18s ease-out/);
  assert.doesNotMatch(overlayHtml, /overlay-live-dot|row-leader-tag|border-left:\s*3px/);
  for (const badTerm of forbiddenLtTerms) {
    assert.equal(overlayHtml.includes(badTerm), false, `stream-overlay.html must not contain: ${badTerm}`);
  }
});

test('Server API error handling, fallback responses, and Firestore stream_config rules are synchronized', () => {
  const serverJs = fs.readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  assert.match(serverJs, /error:\s*'invalid_json'/);
  assert.match(serverJs, /error:\s*'not_found'/);
  assert.match(serverJs, /error:\s*statusCode === 500 \? 'Internal server error'/);
  assert.match(serverJs, /function fetchFirestoreDoc\(/);
  assert.match(serverJs, /function fetchFirestoreCollection\(/);
  assert.match(serverJs, /app\.post\('\/api\/broadcast\/overlay',\s*requireAdminAuth/);
  assert.match(serverJs, /function sanitizeBroadcastFilmNode\(/);
  assert.match(serverJs, /'Student Filmmaker'/);
  assert.match(serverJs, /'General Competition'/);

  const blueprint = JSON.parse(fs.readFileSync(new URL('../firebase-blueprint.json', import.meta.url), 'utf8'));
  assert.ok(blueprint.entities?.StreamConfig, 'firebase-blueprint.json should define StreamConfig');
  assert.ok(blueprint.firestore?.['/stream_config/{configId}'], 'firebase-blueprint.json should define /stream_config/{configId}');

  const rules = fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  assert.match(rules, /function isValidStreamConfig\(data\)/);
  assert.match(rules, /match \/stream_config\/\{configId\}/);

  const firebaseInit = fs.readFileSync(new URL('../js/firebase-init.js', import.meta.url), 'utf8');
  assert.match(firebaseInit, /export const OperationType/);
  assert.match(firebaseInit, /export function handleFirestoreError\(/);
  assert.match(firebaseInit, /export async function testFirestoreConnection\(/);
});

test('Voting lifecycle supports 4-state transitions, blind voting, strict podiums, zero-vote Audience Choice guard, and hashed committee invites', async () => {
  const admins = ['azuolynasfilmfestival@gmail.com', 'karina.brdar@gmail.com'];
  // 1. Verify settings.js 4-state helpers
  const settingsSrc = fs.readFileSync(new URL('../js/settings.js', import.meta.url), 'utf8')
    .replace(/^import .*;\n/gm, '')
    .replace(/^export /gm, '');
  const settingsMod = new Function(
    'db', 'auth', 'DEFAULT_CONTENT', 'PRIMARY_SUPERADMIN_EMAIL', 'AUTHORIZED_ADMIN_EMAILS', 'showToast', 'sendAdminInviteLink',
    settingsSrc + '\nreturn { resolveVotingStatus, buildVotingStatusPatch };'
  )({}, {}, {}, admins[0], admins, () => {}, async () => {});
  assert.equal(settingsMod.resolveVotingStatus({ votingStatus: 'upcoming' }), 'upcoming');
  assert.equal(settingsMod.resolveVotingStatus({ votingActive: true }), 'open');
  assert.equal(settingsMod.resolveVotingStatus({ showResults: true }), 'published');
  assert.equal(settingsMod.resolveVotingStatus({}), 'closed');
  assert.deepEqual(settingsMod.buildVotingStatusPatch('closed'), {
    votingStatus: 'closed',
    votingActive: false,
    votingOpen: false,
    showVoting: true,
    showResults: false,
    publicWinners: false
  });
  assert.deepEqual(settingsMod.buildVotingStatusPatch('published'), {
    votingStatus: 'published',
    votingActive: false,
    votingOpen: false,
    showVoting: true,
    showResults: true,
    publicWinners: true
  });

  // 2. Verify FestivalVoting handles 4 states & blind voting cleanly
  const vwCode = fs.readFileSync(new URL('../js/voting-and-winners.js', import.meta.url), 'utf8');
  const els = new Map();
  const makeEl = (id) => {
    if (!els.has(id)) {
      els.set(id, {
        id, innerHTML: '', textContent: '', className: '', style: {}, disabled: false, dataset: {},
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
        addEventListener() {}, setAttribute() {}, getAttribute() { return ''; }, hasAttribute() { return false; }, querySelectorAll: () => [], querySelector: () => null
      });
    }
    return els.get(id);
  };
  const vwCtx = vm.createContext({
    document: { getElementById: makeEl, querySelectorAll: () => [], createElement: () => ({ style: {}, setAttribute() {} }) },
    localStorage: { getItem: () => '', setItem() {} },
    FestivalApi: { hasServer: async () => false },
    setTimeout: () => 0
  });
  vwCtx.window = vwCtx;
  vm.runInContext(vwCode, vwCtx);
  const sampleFilms = [
    { id: 'f1', filmTitle: 'Autumn Shadow', category: 'Category II (14–18)', inVoting: true, votesCount: 19 },
    { id: 'f2', filmTitle: 'First Frame', category: 'Category I (10–13)', inVoting: true, votesCount: 8 }
  ];
  vwCtx.FestivalVoting.setSettings({ votingStatus: 'closed', showVotingResults: false });
  vwCtx.FestivalVoting.init(sampleFilms, 'en');
  const closedBanner = makeEl('voterStatusBanner').innerHTML;
  assert.match(closedBanner, /Audience Voting Closed/);
  const blindLb = makeEl('votingLeaderboardWidget').innerHTML;
  assert.match(blindLb, /hidden until reveal/i);
  assert.doesNotMatch(blindLb, /19 votes/);
  assert.doesNotMatch(makeEl('filmsGalleryContainer').innerHTML, /vote-bar-fill/);

  vwCtx.FestivalVoting.setSettings({ votingStatus: 'upcoming', showVotingResults: false });
  assert.match(makeEl('voterStatusBanner').innerHTML, /Has Not Started/);
  assert.match(makeEl('filmsGalleryContainer').innerHTML, /Voting not started/);

  vwCtx.FestivalVoting.setSettings({ votingStatus: 'open', showVotingResults: true });
  assert.match(makeEl('votingLeaderboardWidget').innerHTML, /Autumn Shadow/);
  assert.match(makeEl('filmsGalleryContainer').innerHTML, /vote-bar-fill/);

  // 3. Verify voting.html strict podium filtering, zero-vote Audience Choice guard & batched vote write
  const votingHtml = fs.readFileSync(new URL('../voting.html', import.meta.url), 'utf8');
  assert.match(votingHtml, /function resolveVotingStatus\(/);
  assert.match(votingHtml, /if \(typeof db\.batch === ["']function["']\)/);
  assert.match(votingHtml, /if \(topFilm && maxVotes > 0\)/);
  assert.match(votingHtml, /winnersOnly/);
  assert.doesNotMatch(votingHtml, /Compelling storytelling/);

  // Extract renderResultsView & renderCategoryPodium logic check via DOM simulation
  assert.match(fs.readFileSync(new URL('../lt/index.html', import.meta.url), 'utf8'), /votingStatus/);
  assert.match(fs.readFileSync(new URL('../en/index.html', import.meta.url), 'utf8'), /votingStatus/);

  // 4. Verify stream-overlay.html gates standings & totals behind settings/festival showVotingResults
  const overlayHtml = fs.readFileSync(new URL('../stream-overlay.html', import.meta.url), 'utf8');
  assert.match(overlayHtml, /settings\/festival/);
  assert.match(overlayHtml, /overlaySettings\.showVotingResults === true/);
  assert.doesNotMatch(overlayHtml, /var\(--accent-light\)/);

  // 5. Verify committee invitation preserves email/password + hashed 6-digit code alongside Google Sign-In
  const authJs = fs.readFileSync(new URL('../js/auth.js', import.meta.url), 'utf8');
  const inviteJs = fs.readFileSync(new URL('../js/invite-modal.js', import.meta.url), 'utf8');
  const rules = fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  assert.match(authJs, /codeHash/);
  assert.match(authJs, /signInWithPopup|GoogleAuthProvider/);
  assert.match(authJs, /createUserWithEmailAndPassword/);
  assert.match(inviteJs, /codeHash/);
  assert.match(inviteJs, /!\('code' in incoming\(\)\)|sha256|subtle\.digest/);
  assert.match(rules, /incoming\(\)\.keys\(\)\.hasAll\(\['token', 'email', 'role', 'codeHash', 'status'\]\)/);
});

test('Site modes (NORMAL/CEREMONY DAY/VOTING ONLY), hidden recording pages, S9/S11 notices, scroll gradient, student CTA, age cards, submissions closeAt, and overlay export controls', async () => {
  const siteModeSrc = fs.readFileSync(new URL('../js/site-mode.js', import.meta.url), 'utf8');
  const ctx = { Intl, Date, Number, Math, String, RegExp, console };
  ctx.globalThis = ctx;
  ctx.module = { exports: {} };
  vm.runInNewContext(siteModeSrc, ctx);
  const siteMode = ctx.FestivalSiteMode;
  assert.equal(siteMode.resolveEffectiveSiteMode({ siteMode: 'normal' }), 'normal');
  assert.equal(siteMode.resolveEffectiveSiteMode({}), 'normal');

  // Schedule window in Europe/Vilnius (2027-04-27 10:00 EEST == 07:00 UTC)
  const scheduled = {
    siteMode: 'voting_only',
    siteModeStartAt: '2027-04-27T10:00',
    siteModeEndAt: '2027-04-27T20:00'
  };
  assert.equal(siteMode.resolveEffectiveSiteMode(scheduled, new Date('2027-04-27T06:59:00Z')), 'normal');
  assert.equal(siteMode.resolveEffectiveSiteMode(scheduled, new Date('2027-04-27T07:00:00Z')), 'voting_only');
  assert.equal(siteMode.resolveEffectiveSiteMode(scheduled, new Date('2027-04-27T16:59:00Z')), 'voting_only');
  assert.equal(siteMode.resolveEffectiveSiteMode(scheduled, new Date('2027-04-27T17:00:00Z')), 'normal');

  // Ceremony day without schedule applies immediately
  assert.equal(siteMode.resolveEffectiveSiteMode({ siteMode: 'ceremony_day' }), 'ceremony_day');

  // Submissions open/closed schedule helper (Europe/Vilnius)
  assert.equal(siteMode.isSubmissionsClosed({ submissionsOpen: true, submissionsCloseAt: '' }, new Date('2027-04-04T20:00:00Z')), false);
  assert.equal(siteMode.isSubmissionsClosed({ submissionsOpen: false, submissionsCloseAt: '' }, new Date('2027-04-04T20:00:00Z')), true);
  assert.equal(siteMode.isSubmissionsClosed({ submissionsOpen: true, submissionsCloseAt: '2027-04-05T23:59' }, new Date('2027-04-05T20:58:00Z')), false);
  assert.equal(siteMode.isSubmissionsClosed({ submissionsOpen: true, submissionsCloseAt: '2027-04-05T23:59' }, new Date('2027-04-05T21:00:00Z')), true);

  // Server defaults remain dormant on NORMAL and submissions open without close date
  const serverSrc = fs.readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  assert.match(serverSrc, /siteMode:\s*"normal"/);
  assert.match(serverSrc, /siteModeStartAt:\s*""/);
  assert.match(serverSrc, /siteModeEndAt:\s*""/);
  assert.match(serverSrc, /recordingPublished:\s*false/);
  assert.match(serverSrc, /submissionsCloseAt:\s*""/);
  assert.match(serverSrc, /res\.redirect\(302,\s*`\/voting\?lang=\$\{lang\}`\)/);

  // Exact S9 ceremony notice, student CTA band, selectable age cards, and closed banner on home & hidden recording pages
  const ltIndex = fs.readFileSync(new URL('../lt/index.html', import.meta.url), 'utf8');
  const enIndex = fs.readFileSync(new URL('../en/index.html', import.meta.url), 'utf8');
  const ltRec = fs.readFileSync(new URL('../lt/irasas.html', import.meta.url), 'utf8');
  const enRec = fs.readFileSync(new URL('../en/recording.html', import.meta.url), 'utf8');
  assert.match(ltIndex, /Ceremonija vyks balandžio 27 d\. Įrašas bus paskelbtas po montavimo/);
  assert.match(enIndex, /The ceremony takes place on 27 April\. The recording will be published after editing/);
  assert.match(ltIndex, /student-cta-band/);
  assert.match(enIndex, /student-cta-band/);
  assert.match(ltIndex, /age-card/);
  assert.match(enIndex, /age-card/);
  assert.match(ltIndex, /submissionsClosedNotice/);
  assert.match(enIndex, /submissionsClosedNotice/);
  assert.match(ltRec, /noindex,\s*nofollow/i);
  assert.match(enRec, /noindex,\s*nofollow/i);

  // Exact S11 notice and graceful image fallback on voting page
  const votingHtml = fs.readFileSync(new URL('../voting.html', import.meta.url), 'utf8');
  assert.match(votingHtml, /Filmai rodomi tik ceremonijos metu\. Balsuokite už labiausiai patikusį filmą\./);
  assert.match(votingHtml, /The films are screened only at the ceremony\. Vote for the film you liked best\./);
  assert.match(votingHtml, /onerror=/);

  // Matte bubbles fully removed; scroll-gradient script drives --scroll-progress safely
  assert.equal(fs.existsSync(new URL('../js/matte-bubbles.js', import.meta.url)), false);
  const styleCss = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  assert.doesNotMatch(styleCss, /\.matte-bubble\b/);
  const scrollGradJs = fs.readFileSync(new URL('../js/scroll-gradient.js', import.meta.url), 'utf8');
  const scrollGradCode = scrollGradJs.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  assert.match(scrollGradCode, /prefers-reduced-motion/);
  assert.match(scrollGradCode, /visibilitychange/);
  assert.match(scrollGradCode, /--scroll-progress/);
  assert.doesNotMatch(scrollGradCode, /blur|boxShadow/i);

  // Stream overlay supports 1920x1080 PNG & HTML export behind ?controls=1
  const overlayHtml = fs.readFileSync(new URL('../stream-overlay.html', import.meta.url), 'utf8');
  assert.match(overlayHtml, /btnDownloadOverlayPng/);
  assert.match(overlayHtml, /btnDownloadOverlayHtml/);
  assert.match(overlayHtml, /mode-1080p/);
  assert.match(overlayHtml, /canvas\.width = 1920/);
  assert.match(overlayHtml, /canvas\.height = 1080/);
});

