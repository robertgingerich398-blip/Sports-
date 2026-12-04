// Score lookups from ESPN's public JSON feeds (no key needed).
// For each team: the live game if one is on, else the last result and the next game.

const fs = require('fs');
const path = require('path');

const TEAMS = JSON.parse(
  fs.readFileSync(process.env.TEAMS_FILE || path.join(__dirname, 'teams.json'), 'utf8')
);
const TZ = process.env.TIMEZONE || 'America/Chicago';
const BASE = 'https://site.api.espn.com/apis/site/v2/sports';

const cache = new Map(); // url -> { at, data }
async function getJson(url, maxAgeMs = 30000) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < maxAgeMs) return hit.data;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`ESPN ${res.status} for ${url}`);
  const data = await res.json();
  cache.set(url, { at: Date.now(), data });
  return data;
}

const scoreOf = (c) => (c.score && typeof c.score === 'object' ? c.score.displayValue : c.score);
const nameOf = (c) => c.team.shortDisplayName || c.team.displayName;

function when(dateIso) {
  const d = new Date(dateIso);
  const day = d.toLocaleDateString('en-US', { timeZone: TZ, weekday: 'long', month: 'long', day: 'numeric' });
  const time = d.toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
  return `${day} at ${time}`;
}

function describeFinal(team, comp) {
  const us = comp.competitors.find((c) => c.id === team.id);
  const them = comp.competitors.find((c) => c.id !== team.id);
  const result = us.winner ? 'beat' : 'lost to';
  const extra = /OT/.test(comp.status.type.shortDetail || '') ? ' in overtime' : '';
  return `${team.name} ${result} ${nameOf(them)}, ${scoreOf(us)} to ${scoreOf(them)}${extra}.`;
}

function describeLive(team, comp) {
  const us = comp.competitors.find((c) => c.id === team.id);
  const them = comp.competitors.find((c) => c.id !== team.id);
  const a = Number(scoreOf(us)), b = Number(scoreOf(them));
  const lead = a > b ? 'leads' : a < b ? 'trails' : 'is tied with';
  const detail = comp.status.type.detail || comp.status.type.shortDetail || 'in progress';
  return `Live: ${team.name} ${lead} ${nameOf(them)}, ${scoreOf(us)} to ${scoreOf(them)}. ${detail}.`;
}

function describeNext(team, event) {
  const comp = event.competitions[0];
  const them = comp.competitors.find((c) => c.id !== team.id);
  const us = comp.competitors.find((c) => c.id === team.id);
  const where = us.homeAway === 'home' ? 'versus' : 'at';
  return `Next game: ${where} ${nameOf(them)}, ${when(event.date)}.`;
}

// Live scores: the team schedule feed can lag, so read today's scoreboard for an in-progress game.
async function liveComp(team, event) {
  const ymd = new Date(event.date).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }).replace(/-/g, '');
  const groups = team.league.includes('college') ? '&groups=50&limit=400' : '';
  const board = await getJson(`${BASE}/${team.league}/scoreboard?dates=${ymd}${groups}`, 20000);
  const ev = (board.events || []).find((e) => e.id === event.id);
  return ev ? ev.competitions[0] : event.competitions[0];
}

async function teamUpdate(team) {
  try {
    const sched = await getJson(`${BASE}/${team.league}/teams/${team.id}/schedule`, 60000);
    const events = (sched.events || []).sort((x, y) => new Date(x.date) - new Date(y.date));
    const state = (e) => e.competitions[0].status.type.state; // pre | in | post
    const live = events.find((e) => state(e) === 'in');
    const last = [...events].reverse().find((e) => state(e) === 'post');
    const next = events.find((e) => state(e) === 'pre');

    const parts = [];
    if (live) {
      parts.push(describeLive(team, await liveComp(team, live)));
    } else if (last) {
      parts.push(describeFinal(team, last.competitions[0]));
    }
    if (next) parts.push(describeNext(team, next));
    if (!parts.length) parts.push(`No ${team.name} games found right now.`);
    return parts.join(' ');
  } catch (err) {
    console.error('score lookup failed', team.name, err.message);
    return `Sorry, ${team.name} scores are not available right now.`;
  }
}

// Pick teams mentioned in free text; none mentioned means all teams.
function teamsFor(text) {
  const t = ` ${String(text || '').toLowerCase()} `;
  const hits = TEAMS.filter((tm) => tm.keywords.some((k) => new RegExp(`\\b${k}\\b`).test(t)));
  return hits.length ? hits : TEAMS;
}

async function scoresReport(text) {
  const lines = await Promise.all(teamsFor(text).map(teamUpdate));
  return lines;
}

module.exports = { scoresReport, teamUpdate, TEAMS };

if (require.main === module) {
  scoresReport(process.argv.slice(2).join(' ')).then((l) => console.log(l.join('\n')));
}
