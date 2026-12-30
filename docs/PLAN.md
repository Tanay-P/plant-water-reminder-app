# Plant watering reminder app

## Context

Different plants need water at different intervals (some every 2-3 days, some every 10-15), which is hard to track by memory. The app tells you which plants to check today, mainly through a home screen widget and a daily notification, and helps beginners avoid overwatering. It is for you and 1-2 friends, all on iPhone, and doubles as a resume project that recruiters can try from a link.

## Decisions

| Topic | Decision |
|---|---|
| Platform | iPhone first, React Native + Expo + TypeScript. Android possible later. |
| Install | Free Apple ID, sideloaded from Windows, renewed every 7 days |
| Schedule | One editable interval per plant, counted from the last actual watering |
| Reminder | One daily summary at one chosen time (default 8:00 AM), repeated until handled |
| Responses | **Watered** or **Still wet, remind me later** |
| Learning | App suggests a better interval; you approve it |
| Widget | Due and overdue plants, then upcoming ones, with a Watered button (iOS 17+) |
| Adding plants | Searchable dropdown plus your own photo. Photo identification is v1.1. |
| Care guides | About 100 built-in plants, AI drafts for others, marked as estimates |
| Problem helper | Built-in guide to 10-15 symptoms, plus "ask AI" |
| Data | Stored on the phone, works offline, no account required |
| Backup | Optional Google sign-in turns on automatic backup, including shrunken photos |
| Resume | Public GitHub repo, web demo with sample plants, short video |

### Defaults I chose (say if you disagree)
- "Still wet" asks again the next day.
- An interval change is suggested after 3 similar signals in a row (still wet, or watered late).
- Backup is one-way: phone to cloud, restored on a new phone. No live sync between devices.
- Supabase provides sign-in, backup and the AI server.
- AI limit of 10 requests per person per day, with a monthly spending cap you set (suggested $5). The model is chosen in Phase 4, starting with a low-cost one.
- The web demo has no sign-in, backup, widget or notifications.
- English only.

## Phase 0: Prove the risky parts first

Build a throwaway app with one widget and one button. **Do not start Phase 1 until this has been tested on your iPhone.**

1. Check which tools are on the PC (Node, Git) and that the project folder is empty.
2. Create the Expo app with `expo-widgets` and `expo-notifications`.
3. Build an unsigned app file on a GitHub Actions macOS runner. Check the current free allowance first; a public repo is expected to be the cheapest route.
4. Install it with AltStore or Sideloadly using a free Apple ID, with Developer Mode on.

Must pass:
- The app installs and the widget appears.
- The widget shows data from the app. This relies on App Groups, and re-signing may change the group identifier.
- Tapping the widget button while the app is closed is saved, and the app sees it.
- That tap can also update the pending notification.
- A scheduled notification arrives while the app is closed.
- Data survives a 7-day renewal.

If something fails:
- **Widget data fails with free signing:** you choose between paying $99/year and dropping the widget.
- **Only the button fails:** the widget becomes view-only and tapping it opens the app.
- **Only the notification update fails:** use neutral wording ("Time to check your plants"), so it is never wrong.

### Phase 0 results

Status: **in progress**. The test app compiles for iPhone on GitHub. It has not been installed yet.

| Test (on the iPhone) | Result | Notes |
|---|---|---|
| App installs and the widget appears | Not run | |
| Widget shows data from the app | Not run | Judge by the code shown on the widget itself |
| Widget tap while the app is closed is saved, and the app sees it | Not run | |
| That tap updates the pending notification | Not run | |
| Scheduled notification arrives while the app is closed | Not run | |
| Data survives a manual AltStore refresh | Not run | Early signal only, not the 7-day test |
| Data survives a real 7-day renewal | Not run | Needs 7 days after install |

Checked on the PC (2026-12-30): type check, `expo-doctor` (18/18), iOS JavaScript bundle, native patch applies to a clean copy of the package, widget layout and button logic run in the widget's JavaScript runtime.

### Phase 0 findings and decisions

- The throwaway app is in `spike/phase0` (Expo SDK 58), built by `.github/workflows/phase0-ios.yml`.
- **App Groups need a patch.** AltStore adds the Apple team ID to the App Group name when it re-signs, and `expo-widgets` keeps looking for the original name. `spike/phase0/patches` fixes this. Phase 2 needs the same patch.
- SDK 58 uses precompiled Expo modules, which ignore patches, so `expo-widgets` is set to build from source.
- An unsigned build carries no App Group entitlement, so the workflow adds one for AltStore to read, and fails if it is missing.
- The widget is built without Xcode's separate debug files (`ENABLE_DEBUG_DYLIB=NO`), so sideloading tools have less to sign.
- `expo-widgets` only reports taps to a running app. The app must read saved taps from the widget when it opens, **before** writing to the widget, or it will overwrite them.
- `expo-widgets` cannot change notifications from a tap. The patch adds this, and the test shows whether iOS allows it.
- Test phone: iOS 27.2.1. The GitHub repo is public.
- **Sideloading risk (2026-12-30):** AltStore sign-in has failed with error -20970 since about 25 December, on Windows too, after a change on Apple's side ([issue 1924](https://github.com/altstoreio/AltStore/issues/1924)). iloader released a fix on 26 December. Sideloadly's status is unknown. The tool gets chosen once the build is ready. The 7-day renewal depends on these tools, so an outage like this can stop the app from opening until it is fixed.
- GitHub macOS builds: free on a public repo. On a private repo the free $12 per month covers about 190 minutes.
- "Defaults I chose" above are still unconfirmed. None of them affect Phase 0.

## Phase 1: Core app

- Screens: Today, My Plants, Plant detail (photo, interval, history, guide), Add plant, Settings.
- Local SQLite tables: `plants`, `watering_events` (watered / still wet), `settings`. Photos are stored as files.
- Scheduling is pure, tested functions, separate from the UI: next check date, due list, interval suggestion.
- Dates use the phone's local calendar day, so time zones and daylight saving don't shift them.

## Phase 2: Notifications and widget

- iOS notification text is fixed when scheduled. The app schedules several weeks of summaries ahead (iOS allows 64 pending) and recalculates them after every change or app open. Days with nothing due are skipped.
- Tapping the notification opens Today.
- The widget gets a timeline of upcoming days, so it stays correct without opening the app.
- Every change goes through one function that saves, reschedules notifications and refreshes the widget.

## Phase 3: Beginner help

- `plants.json`: common and scientific names, starting interval, light, soil, short tips. Written from reputable gardening sources, with a source noted per entry, and reviewed by you.
- `problems.json`: symptoms, likely causes, fixes. Causes are ordered using the plant's watering history.
- Interval suggestion card with Accept and Dismiss.

## Phase 4: Sign-in, backup and AI

- Google sign-in through Supabase. Row-level security so each person can reach only their own data and photos.
- Backup runs after changes when online. Restore is offered after sign-in on an empty install. Include "delete my cloud data".
- One server function handles AI guides and problem questions. It holds the key, checks the daily limit, validates the response format and caches guides by plant.
- Web demo users have no account, so they get a stricter limit by IP address plus a shared daily limit.
- Supabase pauses free projects after about a week of low activity. A small daily scheduled request reduces this but isn't guaranteed to prevent it. If the server is down, the app and demo keep working and say AI is unavailable.

## Phase 5: Resume release

- Web build with sample plants stored in the browser, on free static hosting.
- README with screenshots, architecture, decisions and demo link, plus a short video of the widget and notifications.
- Confirm no keys or personal data are in the repo or its history.

## Later (v1.1+)

Photo identification (Pl@ntNet, 500 free per day), Android, seasonal adjustment.

## Main files (new project)

- `app/`: screens
- `src/domain/schedule.ts`: scheduling rules
- `src/db/`: local storage
- `src/services/`: notifications, widget, backup, AI
- `src/widgets/`: widget layout
- `src/data/plants.json`, `src/data/problems.json`
- `supabase/`: database rules and AI function
- `.github/workflows/ios.yml`: iPhone build

## Verification

- **Automated:** tests for due dates, late watering, still wet, suggestions, month ends and daylight saving. Type check and tests run on every push.
- **On your iPhone:** add a plant with a 1-day interval, get the summary while the app is closed, mark it watered in the widget, and confirm the app, widget and next notification all agree.
- **Offline:** everything except AI and backup works in airplane mode.
- **Backup:** delete the app, reinstall, sign in, and confirm plants, history and photos return. Confirm a second account cannot see them.
- **AI:** the limit blocks extra requests, and a stopped server shows a clear message.
- **Demo:** opens in a private browser window with no setup.
- **Real use:** use it for two weeks, including at least one renewal, before giving it to friends.
