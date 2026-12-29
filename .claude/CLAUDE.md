# English Academy

Local Windows language tutor for one user. Python 3.12 `http.server` on 127.0.0.1:18743, vanilla JS, SQLite in `%LOCALAPPDATA%\English Academy`. No build step, no framework.

## Run and test

`python` and `node` may be missing from PATH. Use `.runtime\Scripts\python.exe` or `app\runtime\python.exe`, always with `-B`.

- Python: `app\tests.py`, `app\tests-content\test_content.py`, `app\tests-content\test_audio.py`
- Node: `app/tests-answers.js`, `app/tests-letters.js`, `app/tests-basics.js`, `app/tests-web.js`, `app/tests-call.js`, `app/tests-live.js`, `app/tests-views.js` (the last three and `tests-basics.js` use Playwright and Edge)
- `app\tests-window.py` opens the real Edge window for some seconds: start, second start, closing. Run it after changes to `desktop.py`.
- Package: `app\tests-package\build_portable.py`, then `test_portable.py` there

Tests are offline. Do not call a model, use real keys or touch the user's running app on port 18743. For a second copy set `ACADEMY_HOME` and `ACADEMY_PORT`. Python changes need a restart of the app, web files and lesson rules do not.

## Map

- `app/academy.py`: server and routes. `tutor.py`: tutor prompts and reply checks. `live.py`: paid voice. `plan.py`: ChatGPT sign-in. `providers.py`: APIs. `writers.py`: the models that can write lessons, their tiers and the Claude key. `claude_code.py`: Claude through the learner's own subscription. `office.py`: Word and Excel export; `NAMES` holds the file names in both languages.
- `app/desktop.py`: the app as a program. `run` opens Edge in its own window (`--app`, profile in `ACADEMY_HOME\window`) and stops the server when the window is closed. `install` makes the icons. `academy.py --open` starts both, a second start only brings the window to the front.
- `app/content/`: lesson prompts and level requirements, see its `README.md`. `content_engine.py` builds requests and checks replies. `content_jobs.py` keeps drafts and publishes them lesson by lesson. `programmes.py` saves lessons as a Word workbook that carries the exact data inside and loads it again (also older JSON files). `Программа обучения.xlsx` in the learner's folder carries the same data (`programmes.Table`). `loadProgramme` takes language and level from the file, opens or adds that language for the learner and leaves out ready-made lessons that are there already.
- `recordings.py`, `speech.py`, `recording.ps1`: saved listening tracks. Gemini and OpenAI voices are in `speech.py`, acting notes in `content/tones.json` or `listening.tones` of a new lesson.
- `app/web/basics.js`: the course "From zero" (`C.basics`): plan of 50 sessions, the session led aloud by Sam (`leadStep`), speech check, the Live session (`L.coach`), topics. Ready phrases are in `web/lessons/basics-en.json`, `basics-fr.json` and `basics-ko.json` (first three topics). `basics.py` and `content/basics.txt` get the other topics from AI.
- `app/web/`: `main.js` screens, both page layouts and answer checking, `content.js` lesson materials and generation, `live.js` and `voice.js` speech, `seed.js` old sample lessons and migration of saved data, `lessons/*.json` built-in lessons.

## Rules

- The top folder holds only `Install English Academy.cmd`, `Read me.docx`, the icon and `app`. The page for GitHub is `.github/README.md`, `app/guide.py` builds `Read me.docx`.
- The app window has a browser profile without sign-ins. Links to other sites go through `openSite`, which opens the usual browser.
- Two page layouts, chosen by the switch in `#look`: `S.view` is `side` (menu at the side) or `book` (`spread(left, right)`). Both take the seven accents in `S.accent`. `#look` holds the tutor in use (`tutorButton`), language, settings, exit, learner, switch and colour in the same top right corner of both layouts, and stays there while the page scrolls. `measureLook` gives the headings beside it their room (`--look`, `--clear`). Every function must be reachable in both. `tests-views.js` checks this, the fit at five window sizes and the contrast.
- Low windows on sharp screens (the user's own is about 1354×630) show the page at `zoom:.8`. Inside it count window heights with `calc(N*var(--vh))`, not `vh`.
- `courses()` in `main.js` groups the lessons of a language into courses: each `programme.id`, the ready-made lessons (`ready`), starter lessons, older ones without a programme, and drafts still being written. `C.programme` is the chosen one. The home page, lesson numbers and `actLesson` relate only to it, while `num()` and repetition count all lessons. Starting a lesson chooses its course, a new draft does not. `courseBoard` is the choice in both layouts. Select (`pickDialog`, next to New course) lists every language of the learner with its courses and goes to any of them in one click.
- `courseMenu` (New course) is the one place for the three kinds of course, "From zero" and saving or loading. The lesson name opens `aboutLesson` with difficulty and history.
- Sam and his speech bubble (`samCard`) open Warm-up and Challenge in both layouts. On the home page he is a button (`samButton`) that opens the introduction and the demo lesson, and nothing else leads there. Letters and sounds stands next to the vocabulary.
- The tutor's picture is `S.mascotKind`: `fox`, `owl`, `capybara`, `raccoon` or `hedgehog` (`web/<kind>.svg`), `S.mascot` hides it. Every picture has `head`, `eyes` and `jaw` for the animation and the fox's viewBox. CSS takes it as `var(--art)`.
- Keep the design. Reuse existing classes and components, and keep new interface elements to a minimum. Colours come from the variables at the top of `style.css`; an accent sets only those.
- Interface text is bilingual: `t('Русский','English')`. Remarks on an answer follow the language of explanations: `inBase`. Escape all content with `h()`.
- Word and Excel files are in English only when neither the interface nor the explanations are in Russian (`in_russian`, `fileName`). A change of language renames them (`rename`). One document that fails never stops the others, and `backup.files` names it.
- OpenAI voices are made line by line. `recordings.Parts` keeps finished lines, so another attempt asks only for the missing ones. A browser voice cannot be saved.
- A recording with questions has no answer field until the tutor asks something (`onlyQuestions`). Translation and hint stand under the task (`helpNotes`).
- "From zero": while `basicsOn()` the course has `level` A1 and shows `levelName()`. Sam leads: meaning, sound, parts, listening, correction, hint. Sound comes before spelling, the written phrase appears only after the first repetition. First phrases are short, with `parts` and `tip` that explain them. `leadStep` checks its `basicFlow` token after every wait, so leaving or pausing stops voice and microphone. The Live session is offered only when `readyLive()`, and `endCoach` counts what was said. Speech recognition tells which words were heard, never claim it judges the accent. Leaving the level keeps the progress (`basics.done`).
- To improve lessons, change the rule files, not single lessons. An edited built-in lesson must pass `content_engine.check_lesson`.
- Grammar charts are data in `plan.visual`: the AI fills them in (`content/grammar.txt`), `grammarChart` in `web/content.js` draws them. No generated images.
- Saved courses contain old lessons without `contentVersion`. They must keep working.
- A lesson has no planned length. The timer, the home page and the tutor (`PACE`) know only the time already spent, and only the learner moves on to the next step. `stageMinutes` and `corePerSet` stay in the data for saved lessons and files.
- Hours and steps: `levelHours` and `lessonHours` in `main.js` give the size of a level and of a course. `courseStage` counts the finished lessons of the course's level (from 6 step 2, from 18 step 3). The step goes to the AI as `stage`, its rules are in `common.txt`, `outline.txt` and `plan.txt`.
- A new course builds on the one chosen in its dialog (`base`), by default the open one. `history_data` sends everything taught, `met()` separates it from lessons that still wait, `weak_points` adds mistakes. Submitting for another course switches to it.
- C1 and C2 are marked `advanced` in `levels.json`. Their rules are in `advanced.txt`: longer texts with a second size (`second`), `rewrite` items instead of base forms, `nuance` for words, a first and a second draft (`firstDraft`). Their route is the whole lesson.
- A programme is written in parts: `resume` takes `lessons` (1, 2 or 0 for all) and sets `job.upto`, `view` counts only up to there and says `resting` when that part is done. `engine.refresh` updates taught lessons, weak points and mistakes before each part. Drafts without `upto` go on as before. Corrections after the review send only `changes` with `path` and `value`.
- The tutor sees only the talk of the open step (`stage_chat`, `log` notes the stage). Grammar has two tutor questions, `grammarAnswers` counts them.
- Inside plan mode Claude can take the place of ChatGPT: `S.tutor` is `ClaudePlan` (subscription, model in `S.tutorModel`) or `Claude` (paid key). `limitDialog` offers the change when a limit is reached, in both directions.
- The Claude subscription works only through the unmodified program Claude Code that the learner has installed and signed in to. Never read, store or pass on its credentials and never build an own sign-in: Anthropic forbids it. `complete` removes `ANTHROPIC_*` from the environment, so a paid key is never used by accident. It stays off until the learner switches it on in `showClaude`. Drafts written this way have `mode` `claude`.
- A stage has several rounds, each stored as `followup` inside the one before (`rounds_of`, `stageRounds`). `listeningRounds` in `levels.json` sets the number of recordings: 3, at B2 4, at C1 and C2 2 long ones. Older lessons with two stay valid.
- Never replace a finished lesson. Ask before clearing answers. Keep the conversation history.
- The field `ru` holds the learner's explanation language, whatever it is.
- Typed answers ignore case, punctuation, accents and apostrophes. A free sentence is never marked wrong by comparison alone. Accents and special letters are trained only by choosing: `web/letters.js` makes these items up to A2 from the word list and holds the checked letter tables.
- A draft must always be resumable: store every section on arrival, publish each finished lesson. `buildLessons` in `web/content.js` runs the requests, `addLessons` merges results without replacing the open lesson.
- Written answers are corrected once and never hold a step up: no request to rewrite, at no strictness. `WRITTEN` in `tutor.py` sets how much is explained (five mistakes at most), `CORRECTIONS` with its repeats is only for voice. The reply brings `corrected` (whole text), `success` and the mistakes, `checkedText` shows them. In exercises a wrong typed answer shows the model (`done`), `answered` counts it.
- Typed answers that need the tutor go through `checkNow` in `web/checks.js`. Until the verdict arrives the answer carries `wait` in the saved lesson, and `recheck` works through all marked answers of all courses by itself (pauses of 5 s to 2 min, 10 min after a limit). Requests carry `stage`, `round` and `drill`, because the learner may have moved on (`at_step` in `tutor.py`). A verdict for a step that is not open gets `late` and stands in the list behind the button in the footer. After three unusable replies the answer stays without a verdict.
- Within a subscription the server repeats a request once after a short fault (`twice`). `faults.log` in the data folder keeps time, code and technical cause of failed requests, never any text.
- `logErrors` is the only way into `C.errors`. Mistakes have `due` and `hits` like words and come back in the flashcards (`dueErrors`, `fixCard`), three right answers finish them.
- Paid services stay off until the user switches them on.
