# English Academy

A local Windows language-learning application with courses, voice lessons, a conversation trainer, a dictionary and a progress journal.

## Getting started

On Windows x64, choose **Code → Download ZIP** on GitHub. Extract the entire ZIP into a new writable folder. Keep `runtime-win-x64.zip` beside the launcher. The first launch verifies and unpacks Python into `app/runtime` automatically. No separate Python installation or administrator access is needed.

Launch `Запустить English Academy.cmd` and open [English Academy](http://127.0.0.1:18743). English is the default interface language. Use RU to switch to Russian. Choose the base and target languages from the lists. The default course teaches B1 English from Russian.

Open your profile and select **Add language**. Choose **Language for explanations** and **Language to study**, select your level and save. Each language has its own course and progress. Use **Edit** to change the explanation language for future materials in the current course.

A full lesson targets 60 minutes across six stages. After the warm-up, complete ten grammar and vocabulary exercises. Listening, role-play, reading and writing, and the final check each include two tasks. Each stage offers extra grammar or vocabulary exercises in batches of ten. The short demo uses five exercises.

Live writing supports written practice, and the questions journal keeps questions for review. The conversation trainer offers short dialogues and a review after three answers.

## Voice and sign-in

Sign in to ChatGPT in the app. Configure paid Live voice separately with an API key and check the spending limit on each PC. Allow microphone access for voice practice. Pause Live to stop the paid connection.

## Portable setup

Extract the entire portable ZIP into a new folder and run the launcher. The package includes Python. See `Transfer to another PC.txt` for setup and course transfer. Keys, sign-in sessions and progress are stored separately in the Windows profile.

## Run from source

For development with your own interpreter, install Python 3.12 x64 and run these commands in PowerShell before the first launch.

```powershell
py -3.12 -m venv .runtime
.\.runtime\Scripts\python.exe -m pip install -r app\requirements.txt
& '.\Запустить English Academy.cmd'
```

## Verification

Tests require Node.js. Browser checks also use Playwright and Microsoft Edge. External services are simulated.

```powershell
.\.runtime\Scripts\python.exe -B app\tests.py
node app/tests-web.js
node app/tests-call.js
node app/tests-live.js
```

For portable builds, use `build_portable.py` and `test_portable.py` with CPython 3.12 x64 and dependencies in the Python installation directory. Release ZIPs are excluded from Git.

To refresh the bundled runtime, run `python -B build_portable.py --runtime` in that environment. Update the SHA-256 in the CMD launcher to the printed value. Test with a fresh checkout using the launcher’s `--check` option. Existing installations keep their extracted runtime.

To test the source archive in isolation, run `git archive -o main-test.zip HEAD` followed by `python -B test_portable.py main-test.zip`.
