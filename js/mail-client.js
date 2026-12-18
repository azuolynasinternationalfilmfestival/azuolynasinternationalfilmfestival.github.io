/* Static hosting uses Trigger Email; Node hosting keeps the SMTP dispatcher. */
(() => {
  // Reply-to address and organizer inbox (NOT used as "from").
  // The visible sender comes from the extension's Default FROM address:
  // AISFF <info@azuolynasfilmfestival.lt>
  const sender = 'azuolynasfilmfestival@gmail.com';
  const validAddress = value => typeof value === 'string' && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(value);
  function normalizeAttachments(attachments) {
    if (!Array.isArray(attachments) || !attachments.length) return undefined;
    const valid = attachments
      .filter(att => att && typeof att === 'object' && typeof att.filename === 'string' && att.filename.trim() && typeof att.content === 'string' && att.content.length > 0)
      .map(att => ({
        filename: att.filename.trim(),
        content: att.content,
        encoding: att.encoding || 'base64',
        contentType: att.contentType || 'application/pdf'
      }));
    return valid.length ? valid : undefined;
  }
  function buildMail({ to, subject, html, text, replyTo = sender, attachments }) {
    const recipients = (Array.isArray(to) ? to : [to]).map(value => typeof value === 'string' ? value.trim() : value);
    if (!recipients.length || !recipients.every(validAddress) || !validAddress(replyTo)) throw new Error('Nurodykite galiojantį el. pašto adresą.');
    if (typeof subject !== 'string' || !subject.trim() || typeof html !== 'string' || !html.trim() || (text !== undefined && typeof text !== 'string')) {
      throw new Error('Laiškui reikalinga tema ir HTML turinys.');
    }
    const message = { subject, html, text: text ?? subject };
    const cleanAttachments = normalizeAttachments(attachments);
    if (cleanAttachments) message.attachments = cleanAttachments;
    // No "from" field on purpose: the extension's Default FROM is used.
    return { to: recipients, replyTo, message, createdAt: new Date().toISOString() };
  }
  async function tryBuildPdfAttachment(data) {
    try {
      if (typeof document === 'undefined' || typeof document.createElement !== 'function') return undefined;
      let pdfApi = window.FestivalPdfClient;
      if (!pdfApi || typeof pdfApi.generateClientSubmissionPdfBase64 !== 'function') {
        try {
          pdfApi = await import('./submission-pdf-client.js');
        } catch {
          return undefined;
        }
      }
      if (!pdfApi || typeof pdfApi.generateClientSubmissionPdfBase64 !== 'function') return undefined;
      const pdf = await pdfApi.generateClientSubmissionPdfBase64(data, 440 * 1024);
      if (!pdf || !pdf.base64) return undefined;
      return [{
        filename: pdf.filename,
        content: pdf.base64,
        encoding: 'base64',
        contentType: 'application/pdf'
      }];
    } catch (err) {
      console.warn('Submission PDF email attachment skipped:', err?.message || err);
      return undefined;
    }
  }
  function viewer(data) {
    return { token: data.liveToken, email: data.email.toLowerCase(), name: data.name,
      filmTitle: data.filmTitle, role: 'remote_participant', status: 'authorized',
      createdAt: firebase.firestore.FieldValue.serverTimestamp() };
  }
  const PRIVATE_SUBMISSION_KEYS = ['email', 'age', 'liveToken', 'liveStreamUrl', 'storagePath', 'ownerUid'];

  function splitSubmissionPayload(data = {}, submissionId = '') {
    const publicData = {};
    for (const [k, v] of Object.entries(data)) {
      if (!PRIVATE_SUBMISSION_KEYS.includes(k) && v !== undefined) {
        publicData[k] = v;
      }
    }
    const parsedAge = data.age !== undefined && data.age !== null && data.age !== '' ? Number(data.age) : null;
    const dossierData = {
      submissionId: String(submissionId || ''),
      email: String(data.email || '').trim().toLowerCase(),
      createdAt: new Date().toISOString()
    };
    if (Number.isInteger(parsedAge)) dossierData.age = parsedAge;
    if (data.liveToken) dossierData.liveToken = String(data.liveToken);
    if (data.liveStreamUrl) dossierData.liveStreamUrl = String(data.liveStreamUrl);
    if (data.storagePath) dossierData.storagePath = String(data.storagePath);
    if (data.ownerUid) dossierData.ownerUid = String(data.ownerUid);
    return { publicData, dossierData };
  }

  function resolveDossierRef(ref) {
    if (ref && typeof ref.collection === 'function') {
      return ref.collection('private').doc('dossier');
    }
    return null;
  }

  window.MailClient = {
    buildMail,
    splitSubmissionPayload,
    async send(db, payload) {
      const mail = buildMail(payload);
      if (await window.FestivalApi.hasServer()) {
        return window.FestivalApi.json('/api/admin/send-email', { method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ to: mail.to.join(', '), ...mail.message }) });
      }
      if (!db) throw new Error('Firestore šiuo metu nepasiekiamas.');
      const ref = await db.collection('mail').add(mail);
      return { success: true, id: ref.id, queued: true,
        message: 'Laiškas įrašytas į siuntimo eilę. Pristatymo būseną galite matyti žemiau.' };
    },
    createSubmission(db, data) {
      const ref = db.collection('submissions').doc();
      const { publicData, dossierData } = splitSubmissionPayload(data, ref.id);
      return {
        ref,
        dossierRef: resolveDossierRef(ref),
        data: publicData,
        dossierData,
        fullData: data
      };
    },
    async submit(db, attempt) {
      const ref = attempt.ref;
      const fullData = attempt.fullData || attempt.data || {};
      const split = splitSubmissionPayload(fullData, ref.id);
      const publicData = attempt.dossierData ? attempt.data : split.publicData;
      const dossierData = attempt.dossierData || split.dossierData;
      const dossierRef = attempt.dossierRef || resolveDossierRef(ref);

      // Select transport before any writes. Never fall back after a mail POST.
      if (await window.FestivalApi.hasServer()) {
        if (!attempt.filmSaved) {
          const saveBatch = typeof db.batch === 'function' ? db.batch() : null;
          if (saveBatch && dossierRef) {
            saveBatch.set(ref, publicData);
            saveBatch.set(dossierRef, dossierData);
            await saveBatch.commit();
          } else {
            await ref.set(publicData);
            if (dossierRef) await dossierRef.set(dossierData);
          }
          attempt.filmSaved = true;
        }
        if (fullData.attendanceType === 'remote' && !attempt.viewerSaved) {
          await db.collection('live_viewers').doc(fullData.liveToken).set(viewer(fullData));
          attempt.viewerSaved = true;
        }
        return window.FestivalApi.json('/api/submissions/record', { method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: ref.id, ...fullData, submittedAt: new Date().toISOString() }) });
      }

      const lang = fullData.submissionLang === 'en' ? 'en' : 'lt';
      const template = fullData.attendanceType === 'remote' ? 'remoteLivePass' : 'submissionReceived';
      const emailData = { ...fullData, id: ref.id, ctaUrl: fullData.attendanceType === 'remote' ? fullData.liveStreamUrl : undefined };
      const attachments = await tryBuildPdfAttachment(emailData);
      const userText = typeof window.generateSubmissionPlainText === 'function'
        ? window.generateSubmissionPlainText(template, lang, emailData)
        : undefined;
      const adminText = typeof window.generateSubmissionPlainText === 'function'
        ? window.generateSubmissionPlainText('adminNotification', lang, emailData)
        : undefined;
      const batch = db.batch();
      batch.set(ref, publicData);
      if (dossierRef) batch.set(dossierRef, dossierData);
      batch.set(db.collection('mail').doc(`${ref.id}_receipt`), buildMail({ to: fullData.email,
        subject: window.getEmailSubject(template, lang, emailData), html: window.generateEmailHtml(template, lang, emailData),
        text: userText, attachments }));
      batch.set(db.collection('mail').doc(`${ref.id}_organizer`), buildMail({ to: sender, replyTo: fullData.email,
        subject: `${lang === 'en' ? 'New Submission' : 'Nauja paraiška'}: ${fullData.filmTitle}`,
        html: window.generateAdminNotificationHtml(lang, emailData),
        text: adminText, attachments }));
      if (fullData.attendanceType === 'remote') batch.set(db.collection('live_viewers').doc(fullData.liveToken), viewer(fullData));
      await batch.commit();
      return { success: true, queued: true, id: ref.id, pdfAttached: Boolean(attachments && attachments.length) };
    }
  };
})();
