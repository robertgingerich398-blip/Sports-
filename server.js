// Scores line: call a Twilio number and hear your teams' scores read aloud,
// or email the app's address and get them back by email (see email.js).

const http = require('http');
const { scoresReport, TEAMS } = require('./scores');
const { startEmail } = require('./email');

const PORT = Number(process.env.PORT || 8080);
const PIN = (process.env.PIN || '').trim(); // optional access code

const log = (...a) => console.log(new Date().toISOString(), ...a);
const esc = (s) => String(s).replace(/[<>&"']/g, (c) =>
  ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));
const twiml = (body) => `<?xml version="1.0" encoding="UTF-8"?><Response>${body}</Response>`;

function readForm(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 1e5) req.destroy(); });
    req.on('end', () => resolve(Object.fromEntries(new URLSearchParams(data))));
  });
}

// Reads every team, then offers: 1 to repeat, or one digit per team (2, 3, ...).
async function scoresTwiml(text = '') {
  const lines = await scoresReport(text);
  const said = lines.map((l) => `<Say>${esc(l)}</Say><Pause length="1"/>`).join('');
  const options = ['Press 1 to hear all scores again.']
    .concat(TEAMS.map((t, i) => `Press ${i + 2} for ${esc(t.name)} only.`))
    .join(' ');
  return twiml(
    said +
    `<Gather action="/select" method="POST" numDigits="1" timeout="6"><Say>${options}</Say></Gather>` +
    `<Say>Goodbye.</Say><Hangup/>`
  );
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const send = (xml) => { res.writeHead(200, { 'Content-Type': 'text/xml' }); res.end(xml); };

  if (url.pathname === '/health') { res.writeHead(200); return res.end('ok'); }

  // Browser check: shows exactly what callers and emailers get.
  if (url.pathname === '/scores' && req.method === 'GET') {
    const lines = await scoresReport(url.searchParams.get('team') || '');
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end(lines.join('\n\n') + '\n');
  }

  if (req.method !== 'POST') { res.writeHead(404); return res.end(); }
  const form = await readForm(req);

  if (url.pathname === '/voice') {
    log('incoming call from', form.From || 'unknown');
    if (PIN) {
      return send(twiml(
        `<Gather action="/pin" method="POST" numDigits="${PIN.length}" timeout="10">` +
        `<Say>Please enter your access code.</Say></Gather><Hangup/>`
      ));
    }
    return send(await scoresTwiml());
  }

  if (url.pathname === '/pin') {
    if (form.Digits === PIN) return send(await scoresTwiml());
    return send(twiml('<Say>That code is not correct. Goodbye.</Say><Hangup/>'));
  }

  if (url.pathname === '/select') {
    const team = TEAMS[Number(form.Digits) - 2];
    return send(await scoresTwiml(team ? team.keywords[0] : ''));
  }

  res.writeHead(404); res.end();
});

server.listen(PORT, () => log(`scores line on :${PORT} for ${TEAMS.map((t) => t.name).join(', ')}`));
startEmail();
