// Email scores: checks a mailbox every minute; any new message from an allowed
// sender gets a reply with the scores. Mention a team in the subject to
// get just that team; otherwise you get all of them.
//
// Uses IMAP to read and SMTP to reply. Defaults suit a Gmail account with an
// app password; any provider works by changing the host settings.

const { ImapFlow } = require('imapflow');
const nodemailer = require('nodemailer');
const { scoresReport } = require('./scores');

const log = (...a) => console.log(new Date().toISOString(), '[email]', ...a);

function startEmail() {
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASSWORD;
  if (!user || !pass) { log('EMAIL_USER / EMAIL_PASSWORD not set; email replies are off'); return; }

  const allowed = (process.env.ALLOWED_EMAILS || '')
    .split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (!allowed.length) log('warning: ALLOWED_EMAILS is empty, so anyone who emails this address gets a reply');

  const imapHost = process.env.IMAP_HOST || 'imap.gmail.com';
  const smtpHost = process.env.SMTP_HOST || 'smtp.gmail.com';
  const smtp = nodemailer.createTransport({
    host: smtpHost, port: Number(process.env.SMTP_PORT || 465), secure: true, auth: { user, pass },
  });

  let running = false;
  async function check() {
    if (running) return;
    running = true;
    const client = new ImapFlow({
      host: imapHost, port: Number(process.env.IMAP_PORT || 993), secure: true,
      auth: { user, pass }, logger: false,
    });
    try {
      await client.connect();
      const lock = await client.getMailboxLock('INBOX');
      try {
        const uids = await client.search({ seen: false }, { uid: true });
        for (const uid of uids || []) {
          const msg = await client.fetchOne(uid, { envelope: true }, { uid: true });
          await client.messageFlagsAdd(uid, ['\\Seen'], { uid: true });
          const from = msg.envelope.from && msg.envelope.from[0];
          const addr = from ? String(from.address).toLowerCase() : '';
          if (!addr || (allowed.length && !allowed.includes(addr))) { log('ignored mail from', addr || 'unknown'); continue; }
          if (/mailer-daemon|no-?reply/.test(addr) || addr === user.toLowerCase()) continue;

          const subject = msg.envelope.subject || '';
          // Team choice comes from the subject only: raw bodies carry MIME
          // headers and signatures that could match a team word by accident.
          const lines = await scoresReport(subject);
          await smtp.sendMail({
            from: user,
            to: addr,
            subject: subject ? (/^re:/i.test(subject) ? subject : `Re: ${subject}`) : 'Scores',
            inReplyTo: msg.envelope.messageId,
            references: msg.envelope.messageId,
            text: lines.join('\n\n'),
          });
          log('replied to', addr);
        }
      } finally { lock.release(); }
      await client.logout();
    } catch (err) {
      log('mail check failed:', err.message);
      try { client.close(); } catch {}
    } finally { running = false; }
  }

  const everyMs = Number(process.env.EMAIL_CHECK_SECONDS || 60) * 1000;
  log(`checking ${user} every ${everyMs / 1000}s`);
  check();
  setInterval(check, everyMs);
}

module.exports = { startEmail };
