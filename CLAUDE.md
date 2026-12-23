# English Academy

Local Windows language tutor for one user. Python 3.12 `http.server` on 127.0.0.1:18743, vanilla JS, SQLite in `%LOCALAPPDATA%\English Academy`. No build step, no framework.

## Run and test

`python` and `node` may be missing from PATH. Use `.runtime\Scripts\python.exe` or `app\runtime\python.exe`, always with `-B`.

- Python: `app\tests.py`, `app\tests-content\test_content.py`, `app\tests-content\test_audio.py`
- Node: `app/tests-answers.js`, `app/tests-letters.js`, `app/tests-web.js`, `app/tests-call.js`, `app/tests-live.js` (the last two use Playwright and Edge)
- Package: `build_portable.py`, then `test_portable.py`

Tests are offline. Do not call a model, use real keys or touch the user's running app on port 18743. For a second copy set `ACADEMY_HOME` and `ACADEMY_PORT`. Python changes need a restart of the app, web files and lesson rules do not.

## Map

- `app/academy.py`: server and routes. `tutor.py`: tutor prompts and reply checks. `live.py`: paid voice. `plan.py`: ChatGPT sign-in. `providers.py`: APIs. `writers.py`: the models that can write lessons, their tiers and the Claude key. `office.py`: Word and Excel export.
- `app/content/`: lesson prompts and level requirements, see its `README.md`. `content_engine.py` builds requests and checks replies. `content_jobs.py` keeps drafts and publishes them lesson by lesson. `programmes.py` saves and loads lessons as a file.
- `recordings.py`, `speech.py`, `recording.ps1`: saved listening tracks. Gemini and OpenAI voices are in `speech.py`, acting notes in `content/tones.json` or `listening.tones` of a new lesson.
- `app/web/`: `main.js` screens and answer checking, `content.js` lesson materials and generation, `live.js` and `voice.js` speech, `seed.js` old sample lessons and migration of saved data, `lessons/*.json` built-in lessons.

## Rules

- Keep the design. Reuse existing classes and components, and keep new interface elements to a minimum.
- Interface text is bilingual: `t('Русский','English')`. Escape all content with `h()`.
- To improve lessons, change the rule files, not single lessons. An edited built-in lesson must pass `content_engine.check_lesson`.
- Grammar charts are data in `plan.visual`: the AI fills them in (`content/grammar.txt`), `grammarChart` in `web/content.js` draws them. No generated images.
- Saved courses contain old lessons without `contentVersion`. They must keep working.
- A stage has several rounds, each stored as `followup` inside the one before (`rounds_of`, `stageRounds`). `listeningRounds` in `levels.json` sets the number of recordings: 3, from B2 4. Older lessons with two stay valid.
- Never replace a finished lesson. Ask before clearing answers. Keep the conversation history.
- The field `ru` holds the learner's explanation language, whatever it is.
- Typed answers ignore case, punctuation, accents and apostrophes. A free sentence is never marked wrong by comparison alone. Accents and special letters are trained only by choosing: `web/letters.js` makes these items up to A2 from the word list and holds the checked letter tables.
- A draft must always be resumable: store every section on arrival, publish each finished lesson. `buildLessons` in `web/content.js` runs the requests, `addLessons` merges results without replacing the open lesson.
- Paid services stay off until the user switches them on.
