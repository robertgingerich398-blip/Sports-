# Scores Line

Get your teams' scores (Kentucky Wildcats basketball and the Golden State Warriors) two ways:

- Call the phone number. It reads both teams' scores aloud, then you can press 1 to hear them again, 2 for Kentucky only or 3 for the Warriors only.
- Email the app's address. A reply with the scores arrives within about a minute. Put "Kentucky" or "Warriors" in the subject to get just that team; anything else gets both.

If a game is on you get the live score and the time left; otherwise the last result and the next game, with times in Central time. Scores come from ESPN's public scoreboard data, so no sign-up is needed.

## What you need

- A Twilio account with a phone number: about $1.15/month plus about $0.0085 per minute. A call takes well under a minute.
- An always-on host for the app, about $5/month. These steps use Railway.
- For email: a new free Gmail account just for the app (not your personal one), with 2-Step Verification on and an app password.

## Setup

1. Put this folder in a GitHub repository (private is fine): https://github.com/new
2. On Railway, start a new project from that repository: https://railway.com/new
3. In the Railway service, open Variables and add:
   - `PIN`: a 4-digit access code for the phone line, e.g. `4321` (leave it out if you don't want a code)
   - `TIMEZONE`: `America/Chicago`
   - `EMAIL_USER`: the app's Gmail address
   - `EMAIL_PASSWORD`: that account's 16-character app password (not its normal password)
   - `ALLOWED_EMAILS`: your own email address(es), comma-separated. Only these get replies.
4. In Settings, then Networking, click Generate Domain. You get an address like `scores-line.up.railway.app`.
5. Check it: open `https://<your address>/scores` in a browser. You should see the current scores.
6. In Twilio, open your number (https://console.twilio.com/us1/develop/phone-numbers/manage/incoming), and under Voice Configuration set "A call comes in" to Webhook, URL `https://<your address>/voice`, HTTP POST. Save.
7. Call the number, or email the Gmail address from one of your allowed addresses.

## Gmail app password

1. Signed in to the app's Gmail account, turn on 2-Step Verification: https://myaccount.google.com/signinoptions/twosv
2. Create an app password (name it anything, e.g. "scores"): https://myaccount.google.com/apppasswords
3. Paste the 16 characters into `EMAIL_PASSWORD`.

Other email providers work too: set `IMAP_HOST` and `SMTP_HOST`, plus `IMAP_PORT` and `SMTP_PORT` if they aren't 993 and 465.

## Changing teams

Edit `teams.json`. Each team has a league path, an ESPN team id and the words that pick it in an email subject. The id is in the team's ESPN page address. For example, the Chicago Bulls page is espn.com/nba/team/_/name/chi, so the entry would be league `basketball/nba`, id `4`; Kentucky football would be league `football/college-football`, id `96`. The phone menu adds a digit for each team automatically.

## Testing locally

```
npm install
node scores.js           # prints the scores
node server.js           # in one terminal
node test-call.js        # in another: simulates a call
```
