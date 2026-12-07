# Ascend

A browser-local scheduling and focus MVP based on the supplied Ascend Figma dashboard.

## Run

Run the local backend (Node 20+):

```sh
PORT=4318 node server.mjs
```

Open http://localhost:4318. No build or package installation is required. A static-only server does not provide AI planning.

## Gemini setup

Create a key at https://aistudio.google.com/api-keys using a Free-tier project. Then run:

```sh
python3 scripts/setup-gemini.py
```

Paste the key at the hidden prompt. It is stored only in ignored `.env.local`, outside the served directory. Restart the server afterwards. Never share the key in chat or commit it. The default is Gemini 3.5 Flash-Lite; usage is subject to Google's free-tier limits. Google may use free-tier content to improve its products. Keep billing disabled on the Google project if you want free-only usage; the app cannot enforce provider-side billing settings.

Gemini's free models are often briefly overloaded (503). The server makes up to five short attempts within about 50 seconds, alternating the main model with a second Gemini model (`GEMINI_FALLBACK_MODEL`, default `gemini-3.1-flash-lite`), and says plainly when Gemini is busy. Rate-limit and key errors are never retried. No automatic provider fallback occurs. OpenAI can only be selected explicitly with `AI_PROVIDER=openai`. Loading, errors, and manual planning are supported. The model proposes tasks; the local scheduler fits available time and the user approves before saving.

## Deploy on Vercel

1. Import the GitHub repo in Vercel and set **Root Directory** to `ascend`. Everything else comes from `vercel.json`: no build step, `dist` is served as the site, and `api/` holds the AI routes.
2. In **Settings → Environment Variables**, add `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`). Never commit keys. Redeploy after adding them.
3. Open `/api/planning/status` on the deployed site; it should say `"available":true`.

`api/plan.mjs`, `api/replan.mjs` and `api/planning/status.mjs` are thin wrappers around `server/planning.mjs` via `server/vercel.mjs`, which only accepts AI requests from the site's own origin, refuses bodies over 30 KB, and allows six AI requests a minute per visitor. Those limits live in short-lived function instances, so they slow abuse rather than stop it: also set a quota on the Google Cloud project (APIs & Services → Generative Language API → Quotas) and keep billing disabled if you want free-only usage. Vercel's firewall can add a stricter rate limit on `/api/*`. Saved data stays in each visitor's browser.

### Reorganise with ⌘K

On the dashboard, press ⌘K (Ctrl+K on Windows and Linux) or click **Ask Ascend** and say what changed, for example “Dentist tomorrow 10 to 11” or “I’m sick, nothing before 2pm”. The next two weeks of tasks, your goals, your later list and your available hours are sent to `POST /api/replan`. The model returns a short list of changes (add a commitment or task, move, send to later, mark done); the server rejects any change that uses an unknown id or a bad date or time. `dist/replan.mjs` then applies them in the browser: done, started and in-focus tasks are never touched, durations are kept, commitments don't overlap, and any other task that now clashes moves to the next free time within your hours (or to later). You see a preview first; nothing is saved until you apply, and the toast offers Undo. A small reminder about the shortcut appears on the first three visits and after setup.

## Verification

```sh
node --check dist/app.js
node --test tests/*.test.mjs
```

## Included

- "Clear skies" landing page: the onboarding chat is the hero, set under a slow character-grid sky, followed by a scroll-driven "how it works" story. The promise to yourself closes onboarding as its last step. Reduced-motion support throughout. Effects live in `dist/landing-fx.js`, styles in `dist/landing.css`. The app shares the same look through `dist/app-theme.css` (loaded after `style.css`), with the sky reused at the top of the day, in the Soundspace art and behind the focus screen.
- One-question chat onboarding with quick replies, typing feedback, saved drafts and editable answers.
- Required weekly-routine choice, named commitments with individual weekdays, and a weekly summary before scheduling.
- Editable plan preview and paper commitment letter with drawn or typed signature.

- Manual goals and scheduled tasks/commitments, date navigation, and conflict validation.
- Current task preparation based on device time; start/pause/resume/finish and independent sessions.
- Clock-based countdown and session persistence across reloads. Only elapsed running time is logged.
- Goal completion over the last 7 days, charted from task completion times, separate from focus hours. An "All goals" view includes focus time logged without a goal.
- Locally generated rain, brown noise, and ocean ambience using Web Audio.
- Local browser persistence with backup export/restore and an optional labelled sample day.
- Responsive layout and keyboard-accessible dialogs and dropdowns.
- Calendar zoom with minute-based, checkable substeps.
- Full-screen blue focus view with button-origin reveal, live countdown ring, pause/resume, and Escape to return.
- Original motivational quotes rotate every three minutes; headline varies on page load.
- Weekly focus bars, compact white cards, and two-font typography.

## Limits

Data lives in localStorage on the current origin and browser; there is no account or device sync. Background browser execution may delay the visible end-of-session prompt; the stored deadline still determines elapsed time. Device clock changes affect scheduling. Optional Gemini/OpenAI planning requires a configured server key. Calendar integration, system notifications, and a native mobile application are not included. Full Goals and Planning workspaces are deferred; MVP creation uses dialogs. Fonts load from Google Fonts with system fallbacks.
