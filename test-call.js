// Simulates what Twilio does on a call. Run with the server already started.
const base = process.env.BASE || 'http://127.0.0.1:8080';
const post = async (path, fields) =>
  (await fetch(base + path, { method: 'POST', body: new URLSearchParams(fields) })).text();

(async () => {
  console.log('Call answered:\n', await post('/voice', { From: '+15551234567' }), '\n');
  console.log('Pressed 3:\n', await post('/select', { Digits: '3' }), '\n');
  console.log('Browser check:\n', await (await fetch(base + '/scores')).text());
})();
