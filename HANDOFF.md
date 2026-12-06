# HANDOFF: where FNPH Raid is and what to do next

Read this first if you are an AI picking up this project (Antigravity, Codex, Claude, Copilot, Cursor). Then read `README.md` (architecture, deck format) and `AGENTS.md` (rules). Last updated 14 Nov 2026.

## Current state (14 Nov 2026)

FNPH Raid no longer contains OSCE station content, OSCE-specific gameplay, or the Nebula daily OSCE sync path. The single question-to-game tool accepts essay/general study packs only. Existing OSCE progress records in local/central saves were left untouched, but Raid does not load or expose them. Ordinary syllabus questions, 144 keyed WACP 2023 past MCQs, and 7 complete NPMCN 2024 past MCQs (with clearly labelled formulated keys) remain. Within relevant topics, the 2024 concepts appear before the 2023 concepts. Older notes below are historical; do not restore those removed features.

## 0. Ground rules

- **GitHub is the source of truth:** `https://github.com/Olemabu/fnph-raid` (private, branch `main`). Local copy: `C:\Users\USER\Downloads\fnph-raid-project\fnph-raid-project`. Run `git pull` before you start. Push after every finished step.
- **Build:** run `build.bat` on Windows (PowerShell port of the build script). Use `python build.py` where Python exists. Both write `dist/fnph-raid.html`. Commit the rebuilt `dist` file with the source.
- **Sync:** double-click `push.bat`. It pulls, commits everything and pushes. To set the commit message, write it to `.commitmsg` first. The result is written to `.last-push.txt`. This lets a tool without terminal access still push.
- **Test URL:** `file:///C:/Users/USER/Downloads/fnph-raid-project/fnph-raid-project/dist/fnph-raid.html`
- **Single self-contained HTML.** No frameworks, no server, no external scripts. Keep the Radius Raid MIT credit.
- **Controller:** left stick moves, right stick turns (axis 5 = X, axis 2 = Y). Do not change it.
- **Medical accuracy:** content must follow ICD-11, NICE and Maudsley. If you are unsure of a fact, add `[CHECK]` to the teaching note rather than inventing it.
- **Work in small steps:** one feature, then build, test, commit and push. The last session stalled because it tried to do too much at once (see section 4).

## 1. The goal

The player is a psychiatry resident at FNPH Barnawa preparing for the NPMCN Part I psychiatry exam. He wants to **master the syllabus by concept**, and in particular the **OSCEs**, by playing a game that does not get boring.

## 2. Done so far (all pushed)

| Commit | What it did |
|---|---|
| `389ef21` | Initial import (Radius Raid fork, 13 stations on the FNPH map, deck, recall mode, mastery, gamepad) |
| `ee499d4` | Graphics: interceptor ship, 2.5D map depth and lighting, neon plasma weapons, "cyber" answer gunships |
| `f2f52f8` | "Mecha" overhaul: mobile-frame ship, tactical coordinate grid, hazard stripes, bloom lighting |
| `e78fc00` | Deck expanded to 645 lines, 15 stations, about 93 `Q:` items. Adds the clinical arc **Schizophrenia → Clozapine initiation (OSCE) → Clozapine neutropenia emergency** and OSCE stations (history and risk, explaining treatment, examination, capacity and communication) |
| Aim + arsenal (after `a888cd6`) | **Task 1 done:** aim assist (plate hit area, snap, sticky lock, lead aim, smart rounds that skip non-target answers). **Task 3 done (first pass):** arsenal tiers Mk I to Mk V tied to total mastery, plus armoured gunships at higher tiers. Map slots for stations 14 and 15 added. Ramming the correct answer now scores (player request). Drill mode added and made the default: a missed question repeats immediately until right, then again 2 to 3 questions later (`reinforce()` and `respawn()` in `src/raid.js`). Tested headless with Playwright: in mouse aim tests on plate, near-ship and jittery cursor, the intended answer was hit every time. |

Current stations (in `src/deck.txt`): Main Gate, Car Park, Main Block, NE Wing, Pink Quad (schizophrenia), Clozapine Clinic (OSCE), Emergency Resus (OSCE/emergency), U-Block, Sports Field, West Courtyard, Long Red Ward, Round Huts, South Ward (OSCE), Courtyard Block (OSCE), SE Clinic (OSCE). All 15 now have map slots (`SLOTS` in `src/mapgeo.js`). Add a slot for every new station.

**Teaching design the player agreed to:** OSCEs are **embedded as the next stage** after the related syllabus station, then the route returns to the syllabus. Conditions chain into their complications (for example schizophrenia → clozapine → neutropenia).

## 3. The syllabus source

- Repository: `https://github.com/Olemabu/nebula-study` (local: `C:\Users\USER\Documents\nebula-study`). There is also a reader at `C:\Users\USER\Documents\nebula-study-reader`.
- Topics: `data/topics/*.js` (for example `mood.js`). OSCEs: `data/osce/stations.js`. Explanations: `data/why/*.js`.
- Each topic has a long **lecturer's note** and a **summary**. **Build the game from the summaries, not the long notes.** The player said the summaries are enough for long cases.
- **Teach by concept, not whole modules.** Each station covers a few related concepts.
- **Include all the MCQs** from nebula-study.
- Verify the medical content of everything you pull in (see the rules in section 0).

## 4. Earlier task list (history; see 4b for what is next)

Do one task at a time. After each: build, play-test, commit and push.

### Task 1: Fix aiming: DONE
See "Aiming and the arsenal" in README. If the player still reports misses, tune `SNAP`, `KEEP`, `PLATE_PAD` and `UNLOCK_MOVE` near `R.pickAt` in `src/raid.js`, and the gamepad cone (`bd=.34`, hysteresis `.5`) in `R.pollPad`.

### Task 2: Gated progression: ALREADY IN THE GAME
With the default death mode ("question goes back into the queue"), a wrong answer re-queues the item later in the station. The station only clears when every item has been answered correctly. A toast now explains this on respawn. Behaviour: `respawn()` and `nextQuestion()` in `src/raid.js`.

### Task 3: Upgrades: FIRST PASS DONE
Arsenal tiers (`ARSENAL` in `src/raid.js`, applied in `src/core.js`) and gunship armour. Still to do: **enemy (swarm) variety by tier**, for example shielded and splitting enemies, using the `vendor/radius-raid/definitions.js` enemy types through `$.setDifficulty`. Also visual flair for each gun tier (muzzle flash, bullet trail shape).

### Task 4: Varied stage modes (large, do each as its own step)
**Racing: DONE** (`src/mode-race.js`, the ambulance run on Emergency Resus, West Courtyard and Round Huts). Use it as the template for the next modes (see "Stage modes" in README). **First person: DONE** (`src/mode-fps.js`, the ward round on Clozapine Clinic, South Ward, Courtyard Block and SE Clinic). **Next: `stealth` (007).** Ideas: sneak past guard sight-cones to reach the right answer's door, or plant the device on the correct option before the patrol turns.

The player wants some stages played differently:
- a 3D first-person shooter
- a "007" spy or stealth stage
- a racing stage

The engine is a **2D top-down canvas** shooter. Build each mode as a separate self-contained mini-mode in its own file (for example `src/mode-race.js`), entered from specific stations (OSCE or emergency stages are a natural fit). Use the same deck item format (`Q:`, `L:`, `S:`). Use pseudo-3D (raycast or Mode-7 style) on canvas: no WebGL libraries from a CDN, because of the self-contained rule. Add each new file to the load order in **both** `build.py` and `build.ps1`.

### Recall upgrade: DONE (Oct 31)
Smart recall-first (default), hint ladder, spaced-repetition due dates (`SRS_DAYS`, `grade()`), the Daily review run (`reviewRoom()`), the route-order chip (`routeRooms()`, `PLAN_ORDER`) and full gamepad menu navigation (`padNav()` in `R.pollPad`). Graphics pass on both modes: race scenery, roll, headlights, boost streaks and bursts; ward-round floor and ceiling casting, beds, sparks and shards, vignette.

### Task 5: Finish syllabus ingestion: DONE (Oct 31)
The whole of nebula-study is in the game: 20 topic stations, 357 concepts, 2,888 items (1,783 curated MCQs plus 144 keyed WACP past questions, 59 OSCE scripts as 803 items, plus the bonus drills). See "Syllabus coverage" in README. Still to do: rename the 5 placeholder loci; optionally use nebula `why/` and `lectures/` for richer teaching notes; set the route order to the nebula 8-week plan.

(Original task text follows.)
Go through nebula-study topic by topic. Pull in the concepts from each summary plus all its MCQs, and add OSCE stations after the related syllabus station. Give the new stations map slots in `src/mapgeo.js`.

## 4b. BACKLOG FOR THE NEXT AI (Codex): start here. Agreed priorities, in order

The game is feature-complete for daily use (latest commit `38985a1`). Work these one at a time: build, test, commit and push after each.

1. **Why each wrong option is wrong.** Nebula MCQs have one `explain` per question, so the death card can't say why *your* pick was wrong. Add `:: reason` per wrong option in `src/deck.txt`. Do this in `tools/nebula2deck.js`, or in nebula itself and regenerate. Start with the topics where the player misses most (read `fnphraid.stats` misses). Never invent facts: mark anything unsure with `[CHECK]`.
2. **Exam simulation mode.** A home button. Timed, mixed questions from all 20 topics, in NPMCN Part I format; no teaching cards or recall gate during the run; a score breakdown by topic at the end, plus a review list. Reuse `R.start([room])` with a synthetic room like `reviewRoom()` and a flag that skips cards.
3. **Weak-spot dashboard.** A home panel listing the worst concepts by miss rate (`stats[id].wrong/seen`) and overdue reviews, with a "Drill these" button that builds a synthetic room from those items.
4. **Progress backup and sync.** Export and import `localStorage` keys starting with `fnphraid.` (stats, cdone, captured, settings) as a JSON file. Optional: save to a Gist or Drive. Progress currently lives only in one Chrome profile.
5. **OSCE out-loud mode.** For `### OSCE:` concepts: show the phase cue, the player says their line aloud and presses button 1, then the game reveals the model "say" and the examiner checklist, and the player ticks what they covered (gamepad: d-pad plus button 1). Nebula's `osce/stations.js` has `phases[].say/check`, `critical` and `viva`. Use nebula's `osceRubric` if helpful.
6. **Long-case station.** Nebula has `data/longcases-a.js`, `-b.js` and `-pocket.js`. FNPH style: clerk first, then follow the ICD-11 pathway and show whether each requirement is present or absent (for example, dependence in substance cases). Never force the diagnosis. A good fit is an `L:` sequence or a step-by-step present/absent drill.
7. **The 12 missing OSCE stations.** The syllabus plans 71 (`syllabus.js` osce groups), but nebula has 59. Draft them in nebula's station format for the player to review; mark them as drafts.
8. **007 stealth mode** (`src/mode-stealth.js`, `| stealth`). Sneak past guard sight-cones and enter the door showing the right answer; a wrong door is an alarm, which counts as a wrong pick through `R.carrierDown(fake)`. Copy the structure of `mode-race.js` and `mode-fps.js` (hook in `setupWave()`, `MODES` in `raid.js`, build lists in both `build.py` and `build.ps1`).
9. **Enemy variety by arsenal tier** (shielded and splitting swarm enemies) via `$.setDifficulty` and `vendor/radius-raid/definitions.js` types (override in `src/`, never edit vendor).
10. **Rename the 5 placeholder loci** (Admin Block, OPD Clinic, Pharmacy, Library, Records Office) in the `SLOTS` table of `tools/nebula2deck.js`. Ask the player for the real FNPH place names, since they are his memory palace.
11. **Phone play:** GitHub Pages, or another private hosting the player approves, for `dist/fnph-raid.html`.
12. **Nebula sync script:** one command that loads nebula-study, writes `nebula.json` and regenerates `src/deck.txt` (see the header of `tools/nebula2deck.js`).

### How the previous AI worked (useful for Codex)
- **Build:** `python build.py` (or `build.bat` on Windows). The output is `dist/fnph-raid.html`, about 1.6 MB, because the whole deck is embedded.
- **Headless testing with Playwright:**
  - Open `dist/fnph-raid.html` and click `button.attack` (index = station).
  - Teleport the hero to the station with `SLOTS[$.raid.rooms[$.raid.si].idx]` × 2 to trigger the briefing.
  - Then drive answers through `$.raid.wave.correct`. Ram by setting `$.hero.x/y` to a carrier, press keys 1 to 4, or simulate a gamepad by overriding `navigator.getGamepads`.
  - Check `$.raid.phase`, `correct` and `deaths`, and watch for `pageerror`.
- **Game state you will need:**
  - `$.raid` (alias `R`): `modeName()`, `concept`, `queue`, `wave`, `carrierDown(fake)`.
  - Stats in `localStorage['fnphraid.stats']`: `{box, right, wrong, seen, due}`.
- **Pushing without a terminal:** double-click `push.bat`; a message in `.commitmsg` is used and then deleted.
- **Player's controller:** a generic USB gamepad (vendor 0810, product 0001), with a profile in `R.pollPad`. Button 1 = confirm, 2 = back or partly, 3 = missed, 4 = hint; d-pad on axis 9.

## 5. Open checks

- The newest content (the clozapine and neutropenia arc, lithium, delirium and dementia, emergencies) was written by an AI. Before relying on it, check thresholds and numbers against Maudsley and NICE, for example ANC cut-offs and lithium levels.
- Python may not be installed on the player's PC, so `build.bat` is the reliable build there.

## 6. Handoff discipline

When you stop, update section 2 (what you finished, with commit hashes) and section 4 (what remains) in this file. Commit and push it, so the next AI can carry on.

## Gameplay update (31 Oct 2026)

User requested removal of unaided recall from gameplay. Removed reveal/rate gate and its controls across all three modes; successful gameplay choices now grade mastery directly. Existing saved recall preferences are ignored; progress is preserved. Seven mnemonic drills use `Term => description` labels, with current-letter cues and terms revealed after choosing. Includes CAGE, SAD PERSONS, ASEPTIC, SIG E CAPS, five Cs, SPIKES and the four As. Miss/reinforcement and scheduled practice remain automatic. This supersedes the recall-first descriptions above.

### Answer splash reward (31 Oct 2026)
Correct mnemonic description picks now show a central letter + term splash (for example D — DEPRESSION) for 1.1 seconds, with the existing correct-answer sound. World action slows during that reward; the resolution timer uses real gameplay time. No extra input is needed. The term remains in the completed chain. Wrong answers never trigger it; restart, next wave and exit clear it. Reduced-motion preference disables the impact scaling.

### OSCE process cues (31 Oct 2026)
Added new action-word memory routes to all 59 existing OSCEs (352 phases), using the imported phase order and source scripts. Source `nebula-study/data/osce/stations.js` explicitly credits OSCE_Practice_App_Source_Material.pdf, Dr Faty Baba FNPH Kaduna and Abdulhakeem OSCEs 2. Cues supplement the source; they are not attributed to those authors or claimed as validated mnemonics. All original question IDs, checklists, critical-fail notes and clinical sequences are retained. Process drills display short source action descriptions, accept only the next phase, reveal the phase with the automatic splash, and use same-station distractors. Briefings and Study show the route and cue-to-checklist mappings. Existing seven acronym sets remain. Generator preserves authored labels/cues only when original phase names/order match.

### Operation Nightingale (31 Oct 2026)
Added the linear fictional campaign, a cinematic vector hangar, narrative mission/debrief cards, partial-mission saves, five earned mecha silhouettes and four race environments. All 357 concepts / 2,884 items / 59 OSCEs remain in the campaign; there are 19 review transfers for a total of 358 missions. Frame milestones are completed chapters 3, 7, 12, 17; base frame is available immediately. Frame art changes are cosmetic and do not alter the measured controller mapping, hitbox or mastery arsenal. Campaign progress is independent of existing free-flight cdone/stats and uses `fnphraid.campaign.v1`. Process steps keep their existing order. Wrong choices still teach and drill; correct-answer cards are suppressed during the campaign for flow. All legacy tools live under the Free flight disclosure. Register any future modules in both build scripts. See README for checkpoint semantics and race-review selection.
Validation: headless Chromium exercised real page rendering and game logic on desktop and 390px mobile. Checked course-item coverage, wrong-answer death/teaching/retry, partial-mission reload, sequential advancement, frame thresholds, campaign completion, review transfer selection, city/underpass rendering, mobile overflow and simulated measured-controller axes. No page errors in those runs. A final focused run checked the mobile-art adjustment, direct in-chapter briefings, combat frame rendering and eight-question transfers with already-mastered source questions. Physical controller hardware was not available in the test environment.

### Four-answer mastery (1 Nov 2026)
Mastery threshold is now 4 consecutive correct answers. Weak-concept selection uses the shared predicate; mastery percentages and study dots use the same threshold. The fourth answer already skips the teaching card (previously only answers mastered before that attempt did). Wrong answers continue to reset box/streak to zero. Existing stats and SRS scheduling are retained.

### Command deck, syllabus war map and immediate refits (1 Nov 2026)
Supersedes the four-answer rule above: mastery is now THREE consecutive correct answers, then permanent retirement from all gameplay queues. Due lists, transfer pools, mission queues, restart and reinforcement paths exclude mastered items. Already-saved box>=3 qualifies; study is retained. The campaign skips concepts with no eligible items and never revives retired items to fill a transfer. The full syllabus war map is a pre-deployment screen with 20 exact topic labels, counts, progress and concept inspection. The command deck exposes the current combat ship, actual weapon stats and unlimited energy ammo. Frame unlocks are now correct-hit milestones 5/15/30/60 (old earned chapter upgrades preserved); the combat model changes immediately with a nonblocking refit banner. Prior stats.right totals seed cosmetic career credit. Highest-tier reactor colours continue cycling every 10 hits. Gamepad menus include the new map; measured movement/aim axes are unchanged.

Validation: real headless Chromium runs checked all 20 map sectors, topic inspection without skipping campaign order, map-before-deploy flow, actual correct-hit frame unlock at 5 and later thresholds, livery changes after 60, legacy box=3 retirement, third-hit card/reinforcement suppression, retirement exclusions in normal/daily/transfer paths, all-retired empty campaign handling, desktop/mobile overflow, loadout-canvas containment and simulated controller map launch/deploy. No page errors in the completed runs.

### Startup and direct deployment fix (1 Nov 2026)
Reproduced stalled external-font startup using the deployed HTML. Removed Google Fonts network dependencies, changed engine boot to DOMContentLoaded and made init idempotent with a defensive start guard. War-map Deploy now starts combat directly, removing the chained cinema/briefing/start confirmations. An optional in-game Briefing button retains the existing narrative and concept notes. This is a playability fix; the current Canvas graphics are still 2D and must not be described as HALO-quality 3D modelling.

### Real 3D mech model (1 Nov 2026)
User clarified HALO meant 3D mechanical detail, not colours. Added original dependency-free WebGL mesh rendering for the mecha in `src/mecha3d.js`: bevelled hard-surface armour, joint housings, weapon barrels, frame-specific hardware, lighting, emissive elements and pointer-controlled hangar viewpoint. It renders in hangar/loadout/combat through the shared drawFrame interface. The battlefield remains 2D. Do not call this HALO-equivalent or a full 3D engine. Fallback retains Canvas playability if WebGL is absent/lost. Source build registration added to both Python and PowerShell paths. Returned command UI highlights to existing project gold instead of the imposed military-green accent.
Validated real WebGL availability/rendering, hangar viewpoint change, direct combat deployment, correct-answer progression and optional briefing resume in Chromium with external requests blocked.

### Ship shape reverted (1 Nov 2026)
At the user’s request, restored the previous vector ship/mecha renderer by removing the 3D override from both build paths. Startup fixes, direct deployment, war map, early refits and mastery retirement are unchanged. The unselected 3D prototype remains in source history/files but is not loaded.

### Original interceptor restored (1 Nov 2026)
The previous revert only disabled WebGL; the vector mecha override still replaced the original ship. Combat and both previews now share the original interceptor artwork from hero.js. Original flight effects, railguns and damage shield remain. Earned refits add wing extensions. Campaign, mastery and controls are unchanged.

### Special operations and 3D stage rebuild (1 Nov 2026)
Added visible operation cards and syllabus/concept selectors on the home screen: Night Dispatch (race), Ward Breach (first person), Blacksite (007-style stealth). Any eligible concept can run in a chosen operation; original item IDs/mastery are shared and retired items stay excluded. Race has four selectable route environments. Direct deployment bypasses travel/briefing.
New dependency-free src/stage3d.js renders lit WebGL geometry for the road, vehicles, buildings/underpass, ward, beds, target drones and weapon. It uses fog, emissive strips, contact shadows, material grain and restrained bloom; existing Canvas environments remain as fallbacks if WebGL is unavailable. Special stages render at ~30 fps to bound GPU work. These are original stylised 3D scenes, not AAA/photoreal assets.
New src/mode-stealth.js implements patrol movement, visible sight cones, occlusion by cover, detection meter, crouching, click-to-move, answer-terminal routing, proximity and hold-to-hack. WASD/left stick move; 1–4 plots a safe-corridor route, Shift crouches, E/Space/trigger hacks. Touch buttons support crouch/hack, FPS fire and race boost/brake; Menu is accessible on phones. Blacksite is selectable directly, not inserted into the linear campaign automatically. Both build paths include all new modules.
Validation: real browser input completed correct racing (lane/boost), shooter (lock/fire/three hits) and stealth (route/crouch/hack) answers. Desktop/mobile screenshots reviewed, all modes launched with WebGL disabled, measured controller axes 0/1 and 5/2 verified by simulation. Physical controller testing was unavailable. Wrong answers, teaching cards and respawn also passed in all three modes. Desktop and 390px phone layouts were reviewed; the phone controls and map framing were corrected.

### Selectable syllabus and random free runs (1 Nov 2026)
Supersedes the earlier locked/linear war-map description. Select any topic and any eligible concept, then Deploy selected mission. Topic runs continue through unfinished concepts in that topic. The map reads saved item stats: slate untouched, blue started, amber halfway (34–66%), mint nearly mastered (67–99%), green fully mastered. Percentage includes box/3 streak credit, capped at 99 until all items are mastered; any prior attempt marks started even at zero streak credit. Full mastery remains permanent retirement.
Added Random free run with selectable race/007/FPS, all-topic or single-topic sampling, 10/20/40 items or continuous rounds. Original IDs and ordered sequences are preserved; retired items are filtered at sampling and when queues advance. Continuous rounds resample only eligible items and stop if the pool is empty.
Added src/loadouts.js for explicit operation-only equipment. Race vehicles have distinct models/colours, speed and manual handling. FPS weapon profiles change burst damage/fire rate and model details. 007 has functional stun dart/EMP tools with range, duration and recharge, invoked with F or touch; the hack interaction remains E/Space/trigger. Campaign and legacy starts clear operation loadouts. Both build scripts register the new module.
Validation: browser checked arbitrary-topic/concept deployment; persisted map states at untouched/33/50/67/100%; mixed-topic sampling without mastered items; continuous refill; selected coupe/SUV; rail damage and real answer firing; real EMP deployment; campaign loadout reset; phone selection/layout and non-WebGL vehicle fallback. Continuous runs also passed three queue/grade rounds and stopped once all remaining items retired; exhausted pools disable deployment. Random free runs suppress correct-answer cards for flow while retaining wrong-answer teaching. Controller axes passed simulation; physical controller remains untested.

### Startup download guard (1 Nov 2026)
Reproduced the user's dead Deploy button in an existing Chrome tab: the page contained the static menu and only a partial embedded syllabus script; all subsequent game scripts/handlers were absent. The menu previously looked ready during slow or interrupted HTML downloads. Added src/startup.js before the large syllabus payload in both build paths. Launch starts disabled, a visible download-status banner is present, and pre-ready button clicks are intercepted. Controls enable only after DOMContentLoaded, engine initialisation and required handlers are present. Slow/interrupted/error states expose Retry download with a fresh URL parameter; localStorage is not reset. Normal complete startup removes the banner.
Validation: streamed a delayed HTML response, checked loading state/disabled Deploy, completed the same response and launched real combat. Simulated a truncated HTML response, used Retry, and verified ready state and preserved campaign progress. This fixes the misleading dead-control startup state; a complete download still requires a working connection.

Startup payload follow-up: both build paths now gzip/base64 the executable bundle and embedded syllabus into the same HTML. src/unpack.js uses the browser's DecompressionStream to unpack locally, then executes the original module sequence and finish check. No runtime downloads or external libraries. Built file reduced from 1,852,120 bytes to about 661 KB. Tested Python and PowerShell builds, delayed and truncated compressed responses, retry with progress retained, and real combat with correct/wrong answers. Requires a browser with DecompressionStream support; unsupported browsers receive an explicit message.

### FPS visibility, audio and pause controls (1 Nov 2026)
User critique: option labels were missing from moving targets, the weapon was not visibly carried, there was no audible background, and the ward was too dark. Moved full answer labels onto the approaching target faces, with contrast plates and phone bounds. Brightened ward floor/walls/ceiling and reduced fog/vignette. Replaced the world-space weapon with a transparent independent view-model pass above the answer controls: modular receiver/stock, barrel/brake, vents, rails, bolt/ejection port, magazine, trigger guard, holographic/iron sights, capacitor details, gloves and forearms. Breathing/turn sway and recoil update only during gameplay. The Vanguard XR-7 loadout option is available; existing weapon damage profiles remain.
Added layered synthetic rifle reports (attack/body/bolt/room echoes) and a continuous ward ambience bed on the existing user-controlled audio buses. Ambient audio follows gameplay/pause; existing Sound/Music settings are respected. Enable audio appears if the context is suspended or audio is disabled. Audio startup and shot scheduling were checked in Chromium; speaker output was not independently heard.
Esc now toggles pause/menu and resume; Start (button 9) is reserved for pause/resume and starting a configured operation; Select (button 8) confirms menu choices, never pauses/fires. Saved layouts cannot make button 8 a second pause button. Pause-menu stick/D-pad navigation is enabled. Pausing while reading preserves the existing teaching card and its remaining delay. Added accessible gameplay Pause/Main menu controls. Main menu closes stale overlays safely. Movement/aim axes remain unchanged.
Validation: Esc freeze/resume, Start/Select via simulated measured pad, Select confirmation, Main menu, actual firing/correct hit, wrong-answer teaching/pause/restore/retry, running audio/ambience state and shot scheduling, desktop/phone rendering and WebGL fallback. Physical controller testing remains unavailable.

### Spaceship-only game (1 Nov 2026)
Removed racing, 007 infiltration and first-person ward modes at the user's request. Removed their modules and loadouts from both build paths. Every legacy deck mode, OSCE, emergency topic and campaign transfer now runs the original interceptor shooter. Medical content, item IDs, saved mastery, selectable syllabus map and earned ship upgrades remain intact. Replaced special-operation cards with spaceship random free runs (topic/mixed, 10/20/40/continuous). Visible Pause/Main menu and Esc/Start/Select controls retained.
Validation: Chromium checked absent side-mode APIs/cards, random spaceship combat, correct answer progression, wrong-answer teaching content, syllabus-map deployment and Esc. Simulated controller Start toggles pause and Select confirms Main menu. Physical controller untested. Supersedes all special-operation instructions above. Future development should focus on the spaceship shooter.

### MCQ once, missed questions repeated three times (1 Nov 2026)
MCQs now retire after a correct first attempt. A miss sets three outstanding repeats, inserted randomly among remaining questions with separation where possible. Another miss resets the outstanding count to three without stacking duplicates. Correct repeats decrement saved debt; only the last completes the MCQ. Outstanding repeats survive reload and are restored when the concept starts again. Campaign partial saves no longer hide unfinished MCQs. Existing first-time correct MCQs retire under the new rule; old mastered items remain retired. Lists/procedures retain their existing three-run rule. Supersedes the universal three-correct MCQ rule above.
Validation: real Chromium gameplay checked first-time retirement, a wrong answer and teaching/respawn, exactly three queued repeats, completion after those three and persisted retirement after reload. No page errors.

### Back / Retry and Guessed it (1 Nov 2026)
Added visible gameplay buttons for the last correctly answered MCQ. Back reverses that answer's saved mastery and score/correct credit, reshuffles its targets and reopens it; the interrupted next question is preserved, including list-step progress. Guessed it reverses the credit and schedules three random repeats while leaving the current question in play. Both actions are one-shot until another correct MCQ. Campaign partial completion and cosmetic hit credit are reversed too. A final-question confirmation keeps both actions available before station/campaign completion; actions are disabled before the first correct MCQ and while paused. Delayed mastery notices check that the question remains mastered.
Validation: Chromium checked actual button clicks, credit reversal, next-question restoration, three repeats without duplicate clicks, final-question retry/guess, Esc and 390px layout. Existing MCQ retirement/repeat and simulated controller tests rerun. No physical controller available.

### Kestrel Studio light theme (1 Nov 2026)
User prefers the generated ship concept's ivory, navy and champagne palette and rejects a simplified vector recreation of that concept. Added visible Appearance selector at the top of home: Kestrel Studio Light (default) and Original Dark, persisted in fnphraid.theme. Both build paths load theme bootstrap before compressed runtime. Light palette covers home/hangar, syllabus-map progress nodes, settings, gameplay HUD/questions, answer plates, pause/teaching cards and daylight canvas map. Actual canvas palette changes; no sprite inversion. Theme switching rebuilds cached map/answer labels without restarting combat or clearing progress. Original ship art is unchanged: the generated concept is NOT integrated or vectorised. Any future ship integration must preserve detailed rendered appearance.
Validation: Chromium light default, dark persistence/reload, return to light, map and combat launch, runtime theme switching, Esc, phone width, and Back/Guessed regression. No page errors.

### Readable light-theme feedback and meaningful delusion rationales (1 Nov 2026)
Fixed explicit descendant colours in wrong-option rows: dark navy explanatory text and dark red option labels on pale surfaces; dark mode retained. Replaced the empty generic feedback and unrelated-question lookup with an honest indication when no option-specific rationale has been authored. Added four explicit distractor rationales and a clearer teaching note to the systematised-delusions MCQ shown by the user. Prompt, answer labels and ID retained. Distinguishes organisation, origin, content and mood relationship, noting overlap; checked against existing deck definitions, Understanding delusions (PMC3016695) and Cambridge Seminars in General Adult Psychiatry excerpt (9781904671442). This is not a claim that all question rationales have been authored.
Validation: Chromium actual wrong answer rendered all four authored rationales, navy explanation computed colour, dark-theme original contrast, screenshot reviewed; simulated Start/Select retained.

### Detailed Kestrel artwork integrated (1 Nov 2026)
Replaced the old geometric interceptor and vector wing extensions with original rendered raster artwork matching the approved ivory/navy/gold concept. src/assets/kestrel-hangar.webp is the three-quarter hangar render; kestrel-flight.webp is the top-down combat/loadout sprite. Actual transparent alpha, not a rectangular background. No SVG/vector recreation. src/mecha.js now draws those images and supplements them with animated twin thruster plumes, muzzle flashes and damage shield. Gameplay heading, movement physics, collision radius, weapon stats, mastery, controller mappings and earned frame labels remain; frame tiers share the detailed Kestrel hull rather than reverting to geometric silhouettes. Both builds embed image data into the single-file compressed bundle. Startup enables launch only after both images decode. Build is about 1 MB (previously 617 KB).
Validation: real Chromium confirmed assets ready before gameReady, renders in hangar/loadout/combat, actual keyboard movement and firing, pause, light/dark appearance, phone layout, zero external asset requests and page errors. MCQ once/three missed repeats/reload and simulated Start/Select passed. Both Python and PowerShell builds rendered successfully. Screenshot reviews on desktop and phone. Physical pad unavailable.

### Mobile/offline app and desktop legibility (1 Nov 2026)
Added src/mobile.js for independent pointer-captured move/aim sticks and hold-to-fire, real multi-touch, released/cancelled/background/orientation reset and auto-pause. Touch input is separate from measured controller axes. Tapping an answer aims without auto-firing. Portrait and landscape responsive HUDs reserve control space; mobile answer plates use stable readable layouts with tethers, minimap/keyboard hints hidden. Desktop command-deck body copy is 17px and metadata mostly 14px; chapter counts 13px. Both themes retained.
Added src/app.js: install guidance/prompt where supported, explicit Ready offline status, retry, HTML download, scoped JSON progress export/import with validation/rollback, waiting-update action available from home. Browser-cache versioning is separate from saved progress. src/pwa contains install manifest/head tags, rendered-ship icons and worker template. Both builds output dist HTML plus worker/metadata/icons. Gameplay HTML remains self-contained and playable from file://; optional worker caches canonical game and metadata, ignores navigation query variants, validates full HTML before staging, and leaves updates waiting until explicit activation. Cache revision includes HTML, worker and assets; partial updates cannot replace the working offline copy. Deployment now publishes all dist files.
Validation: Chromium cold page close/reopen offline, real answer and saved mastery across offline reload, raw-theme progress backup round trip, explicit waiting update, rejection of truncated update with previous cache/progress intact. Real multi-touch browser events exercised three simultaneous fingers for movement/aim/fire at 844x390 and 390x844 after offline reload, plus release and pause. File:// HTML launch/ship passed. Chromium manifest parsed with no errors; only incognito prevents install prompt in headless tests. Simulated controller Start/Select, Back/Guessed, MCQ retirement/three-repeat tests passed. Both Python and PowerShell builds passed. Real Android/iPhone installation/hardware not available; do not claim physical-device validation. User-facing offline guide and HTML copy in workspace outputs.

### Startup and offline packaging hardened (1 Nov 2026)
User reported long asset loading and an in-app local URL named outputs/fnph-raid.html; the supplied artifact previously used fnph-raid-offline.html. Both artifact aliases are now supplied consistently. Both builders now generate a compressed web HTML, a direct-start offline HTML (no DecompressionStream dependency) and FNPH-Raid-Offline.zip containing FNPH-Raid/fnph-raid.html and READ-ME.txt. Ship images retain their existing WebP detail/alpha and load as embedded image elements, parallel to runtime startup, rather than sitting inside a decompressed JavaScript string. Image readiness uses complete/onload/onerror with an 8-second timeout rather than an unbounded Image.decode promise. Startup is in the first bytes, ahead of the stylesheet and payload, with distinct preparation stages, elapsed time, explicit errors and retry. Main CSS is compressed with the runtime on web and applied directly in the offline edition; gameplay remains hidden until ready. Local/direct edition does not register a service worker or fetch metadata. Web ZIP download added to home. Same medical content, progress IDs and controls.
Validation: Python and PowerShell packages; direct edition ready ~0.47–0.49 seconds locally even with DecompressionStream absent and Image.decode deliberately never resolving. Slow-stream test saw loader before style/assets arrived, then completed. Corrupt embedded image showed Loading stopped. PWA offline reopen, explicit update, rejected truncated update and backup round trip passed. Portrait/landscape offline touch, Back/Guessed and Start/Select regressions passed. The app's browser policy blocked inspection of a file:// preview; did not bypass it. Verified the newly built editions over supported local HTTP instead. Ship appearance unchanged; no vector fallback introduced.

### Orb Assault mode (1 Nov 2026)
Added src/mode-orbs.js alongside Standard spaceship, selectable in Random free run → Flight mode. MCQ-only topic/mixed pools, shared IDs/stats/retirement/three missed repeats and continuous free-run refill. Up to three unique parent questions reserve queue entries without grading them. Parent shells descend, take six base damage to crack and release four smaller answer orbs. Cracked parents display their question and remain alive until the correct child is destroyed. Continuous fire and in-flight bullets remain active on cracking. While any parent is exposed, other unopened parents take 1/5 damage (visible armour ring); opening additional parents remains possible. Children require five damage, drift downward and carry question IDs/colour/tethers. Focused question is readable at top; full answer/lock controls in a desktop dock or expandable mobile dock. Other parents keep moving while answering; pause freezes all.
Shared answer handler grades only the selected child’s parent. Correct clears that family; wrong shows teaching and requeues exactly three attempts. Open-family breach is an overrun/miss; unopened shell breach loses a life without grading that unseen MCQ. Back/Guessed reverses answer credit using the existing handler, parks/restores remaining families and schedules shared repeats. Normal campaign, procedures and standard shooting remain unchanged. Both build paths register mode; all offline packages rebuilt.
Validation: real bullet firing cracked shells without any fire-release gate; correct child killed via lock button plus actual Space firing. Checked fivefold armour, multiple exposed advancing parents, parent/children clear, wrong teaching/respawn/three repeats, Back, Guessed and ungraded unopened breaches. Offline browser tests at 1440x1000, 844x390 and 390x844, pause freeze and no page errors. Standard Back/Guessed and simulated Start/Select regressions passed. Python/PowerShell package startup passed. Physical phones/pad not available.
