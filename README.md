# DormLedger

**One dorm system for a whole university, where totals can be traced back to the records behind them.**

[Live demo in English](https://smart-dormitory-uz.web.app/?demo&lang=en) · switch **UZ | ENG** at the top · switch role with **Switch role** at the top right · no sign-up needed

![Admin home](docs/admin.png)

## The problem

My university has nine dormitories. A student with a broken tap has to find the right person, wait, and explain the same problem several times. Reports then travel up a chain of people, and the number on the last page has lost the records it came from.

## What it does

| Role | Main job in DormLedger |
|---|---|
| Student | Reports a problem, applies for leave, sees own attendance and payments |
| Worker (plumber, electrician, cleaner) | Accepts a job, starts it, asks for material, marks it done |
| Floor leader | Takes night attendance for one floor |
| Warden, building manager | Run one dorm: rooms, requests, attendance, inventory |
| Guard | Entry feed, guests, manual pass with a reason |
| Dean | Approves leave for students of one faculty |
| Supervisor → Admin → Vice-rector | Report chain: checked, corrected with a reason, then published |

## Three ideas that make it different

1. **No silent edits.** The database rules reject a staff change unless the same commit also writes an audit record with the exact old and new values. Nobody can edit or delete that record through the app, not even the super admin. (The rules are tested in the emulator and are not live yet. Whoever owns the Firebase project can always bypass rules from the console.)
2. **Totals open.** An admin taps "Overdue requests" and gets exactly those requests. The number and the list come from the same function, so they cannot disagree. The vice-rector sees approved reports only: a number there opens the reports it came from, not student names.
3. **"Unknown" is never "absent".** If a turnstile is offline, the student is shown as *unknown*, not as missing. A late guess is worse than an honest gap.

Also: conflicts between students are sensitive. Floor leaders and workers cannot see them, and the form says who will read the request *before* it is sent.

## Try it in two minutes

1. Open the [demo](https://smart-dormitory-uz.web.app/?demo&lang=en) → **Staff** → **Admin**. Tap any number in the table.
2. **Switch role** → a Dorm 1 student → **Send a request** → "Kitchen equipment".
3. **Switch role** → Dorm 1 electrician → **Accept** → **Start work** → **Done**.
4. **Switch role** → the student again → confirm the result.
5. As Admin open **All sections → Full history** to see every step with old and new values.

## What is real and what is simulated

- **Works now:** the full interface for 13 roles in the browser, on generated sample data. All names, phone numbers and records are made up.
- **Tested, not deployed:** Firestore security rules and the invitation server run in the official Firebase emulators.
- **Simulated:** turnstile events, student information system (HEMIS) login, email.
- **Not done yet:** the live database adapter (`public/js/data/fire.js`) still uses an older structure, so real accounts are closed.

This is a student project, not an official product of the university named in the sample data.

## How it is built

Vanilla JavaScript ES modules, no framework and no build step. Firebase Hosting, Firestore security rules, Firebase Auth. The invitation server is a Cloudflare-Worker-style module that uses only `fetch`.

| Path | What |
|---|---|
| `public/js/pages` | Screens |
| `public/js/data/model.js`, `logic.js`, `access.js` | Pure rules shared by the interface and the server |
| `public/js/data/demo.js`, `demo-seed.js` | In-browser database and sample data |
| `public/js/core/lang.js`, `i18n/en.js` | English layer over the Uzbek interface |
| `firestore.rules` | Who can read and write what |
| `worker/kirish.js` | Invitations, blocking, role changes |

## Run and test

```bash
python3 tools/serve.py 8771        # then open http://127.0.0.1:8771/?demo&lang=en
node tests/mantiq.mjs              # logic
node tests/til.mjs 1440            # UZ | ENG, all roles (needs Chrome)
bash tests/emulyator.sh            # security rules and server in Firebase emulators (needs Java 21)
```

Latest run: 62/62 security-rule checks and 36/36 server checks in the emulators, plus 700+ interface and logic checks and 160 screens at several widths. `bash tests/emulyator.sh buzish` breaks the rules on purpose in 14 places: the tests catch 12, and the other two are covered by a second rule.

## Who built it, and with what

I built DormLedger on my own, as a student. No company or professional developer worked on it.

**Tools:** Firebase (Hosting, Firestore emulator, Auth emulator), Google Fonts (Source Sans 3), icons based on Lucide (see [THIRD-PARTY-NOTICES](THIRD-PARTY-NOTICES.md)), Node.js, Python, Chrome.

**AI:** I set the requirements, made the decisions and reviewed the result. Claude Code (AI) wrote most of the code and tests under my direction. Commits written with it are marked `Co-Authored-By`.

**Demo video:** AI voice and music by ElevenLabs, AI-generated live-action shots (Seedance, Veo), and a 3D building made with three.js.

**Outside help:** university staff explained which roles exist and what each one does. They are not on the team and did not write code.

Work started on December 6, 2026. The Git history starts on December 22, when I put the project under version control. Commits signed `TTJ` are from the same computer, before I set my name in Git.
