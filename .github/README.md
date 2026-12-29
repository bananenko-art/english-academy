# English Academy

A local Windows language-learning application with courses, voice lessons, a conversation trainer, a dictionary and a progress journal.

## Getting started

On Windows x64, choose **Code → Download ZIP** on GitHub and extract the entire ZIP into a new writable folder. Then run **Install English Academy** once. It unpacks Python into `app/runtime`, puts an **English Academy** icon on the desktop, in the Start menu and in the folder, and opens the app. No separate Python installation or administrator access is needed.

From then on, use the icon. The app opens in its own window, which is Microsoft Edge without tabs. Closing the window saves your work and stops the app. If it is already open, the icon brings its window to the front. After moving the folder, run the installer again to repair the icons.

English is the default interface language. Use RU to switch to Russian. Choose the base and target languages from the lists. The default course teaches B1 English from Russian.

Open your profile and select **Add language**. Choose **Language for explanations** and **Language to study**, select your level and save. Each language has its own course and progress. Use **Edit** to change the explanation language for future materials in the current course, or the bin to delete a course.

The power button also saves everything and closes the application.

## What a lesson contains

The top right corner is the same on every page: tutor in use (GPT or Claude), language, settings, exit, learner, layout and colour. The layout switch offers two views: **Menu** keeps pages, stages and tools at the side, **Book** shows the material on the left page and the work on the right. Both have the same functions.

A full lesson has six stages: words and warm-up, grammar, listening, role play, reading and writing, and a final task. It starts with the list of words, marked new or review. Grammar opens with a chart: the idea in one sentence, a timeline or steps, a table of forms, a comparison and a typical mistake. The full explanation opens on request. It has ten items to choose from, ten to form, and an independent task. Listening, role play, reading and writing, and the final task have two rounds with different texts or situations.

A lesson has no set length. The clock shows only the time you have spent on it. Listening has three recordings, and four from B2, each with its own story. The starter lessons for complete beginners are shorter. Each stage also offers ten extra grammar or vocabulary exercises on request. The short demo uses five exercises. Click Sam, the fox on the home page, to open the introduction or the demo.

Every written answer is checked once. The app shows your text with the corrections marked, a short reason for the main mistakes and whether the answer is accepted. Nobody has to rewrite anything: the lesson goes on either way. The mistakes are kept and come back in the flashcards after a lesson, until you have corrected each one three times.

**Custom lesson** also adds short lessons to a course you already have: a dictation, a listening lesson or a conversation. A dictation takes about 15 minutes. You hear words and phrases and type them, and a missed word comes back a few words later. Use the words from your finished lessons, or name a topic: your AI then chooses the words and a preparation lesson comes first. A new full course includes such short lessons unless you switch them off. They have no number and you can skip them.

The app includes 32 English lessons at B1 and four starter lessons each for English and French from zero. English lessons 1 to 4 and the starter lessons have the full format. Lessons 5 to 32 still have the earlier, shorter format. Open one and choose **Update lesson materials** to have your AI write it in the full format. In a course at another level, lessons 1 to 4 offer to write the same topic for that level. **New course** asks your AI for a full course (12 lessons), a level recap (6) or a thematic course (4, mainly vocabulary), one section at a time, and checks every reply before it is saved. Each finished lesson joins the course at once, and an interrupted programme can be continued from the Course page. **New course → Save or load** keeps lessons in a file without your answers.

**From zero** is a course for a language you do not know at all: 50 spoken sessions of about 15 minutes, 120 phrases, three fixed topics and six of your choice. Sam leads each session aloud: he says a phrase and what it means, takes it apart, listens, points to the part he did not hear and gives hints. This works free with the voices and speech recognition of Microsoft Edge. If you have switched on GPT-Live, you can also have the session as a paid live call. Phrases for English (explained in Russian) and French (explained in Russian or English) are included for nine topics, and for Korean (explained in Russian) for the first three. Your AI writes other topics and languages.

**My courses** on the Course page lists every course with its date, level, number of lessons and progress. The home page shows only the lessons of the one you select. A course that is still being written is listed from the start, and each lesson opens when it is ready. **Select**, next to **New course**, lists every language you study with its courses and goes to any of them in one click.

You choose how many lessons to write at a time: one, two or the whole course. A whole course can use up the 5-hour limit of a ChatGPT plan, which the tutor also needs. The next lessons take the finished ones and your mistakes into account. If the limit is reached during a lesson, **Continue with Claude** lets Claude check your answers, and an unfinished course can go on with Claude as well.

**New course** builds on what you have already done. The app knows your earlier topics, words and mistakes and passes them to the AI, together with lessons that are still waiting. If you have several courses, choose the one to build on; the open one is preselected. Three steps lead through a level: **Foundation**, **Strengthening** and **Expansion**. The app suggests the step from your finished lessons. The home page and **Progress** show your hours against the rough size of the level.

At C1 and C2 lessons are longer and different: long articles with an answer that disagrees, talks and fast private conversations, sentences to rewrite with a given word, and a text you revise in a second draft. The tutor also comments on correct language that is below your level.

Live writing supports written practice, and the questions journal keeps questions for review. The conversation trainer offers short dialogues and a review after three answers.

A1 and A2 courses in English, French, Spanish, German, Italian and Portuguese have **Letters and sounds** in the menu (in the book on the **Vocabulary** page), a page with letters, sounds and two short exercises. Lessons at these levels also train special letters by choosing the right spelling. In typed answers a missing accent is never a mistake.

## Changing the lesson rules

The prompts, level requirements and lengths are plain text files in `app/content`. See `app/content/README.md` for which file to edit. New drafts use the saved rules without a restart. An app update replaces these files and keeps your previous versions in the backup folder it names.

## Voice and sign-in

Sign in to ChatGPT in the app. Claude can check your answers and write lessons too: select **Connect Claude** in Settings. It works with your own Claude subscription through [Claude Code](https://code.claude.com/docs/en/setup), Anthropic’s program, which you install and sign in to on the same PC. The app never sees your account, and the requests count towards the limits of your Claude plan. A paid API key from the Claude Console works as well. When you build a course, choose the model that writes it; the strongest one is marked as recommended. Configure paid Live voice separately with an API key and check the spending limit on each PC. Allow microphone access for voice practice. Pause Live to stop the paid connection.

Listening tasks have a player with pause, rewind, speed and transcript. By default they use the free natural voices of Microsoft Edge, which need an internet connection. Windows voices are the fallback. **Voices** under the player offers Google Gemini, which acts out the whole conversation, or OpenAI. Both need your own key, are off by default and record each track once. All voices are AI-generated.

## Portable setup

Extract the entire portable ZIP into a new folder and run **Install English Academy**. The package includes Python. `Read me.docx` explains how to move a course to another PC. Keys, sign-in sessions and progress are stored separately in the Windows profile.

## Run from source

Install Python 3.12 x64, then run these commands from the project root in PowerShell.

```powershell
py -3.12 -m venv .runtime
.\.runtime\Scripts\python.exe -m pip install -r app\requirements.txt
& '.\Install English Academy.cmd'
```

## Verification

Tests require Node.js. Browser checks also use Playwright and Microsoft Edge. External services are simulated.

```powershell
.\.runtime\Scripts\python.exe -B app\tests.py
.\.runtime\Scripts\python.exe -B app\tests-content\test_content.py
.\.runtime\Scripts\python.exe -B app\tests-content\test_audio.py
node app/tests-answers.js
node app/tests-web.js
node app/tests-call.js
node app/tests-live.js
node app/tests-views.js
node app/tests-practice.js
.\.runtime\Scripts\python.exe -B app\tests-window.py
```

The last one opens the app window for some seconds.

For portable builds, use `build_portable.py` and `test_portable.py` in `app/tests-package` with CPython 3.12 x64 and dependencies in the Python installation directory. Release ZIPs are excluded from Git.
