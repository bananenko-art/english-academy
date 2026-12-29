# Lesson rules

These files decide what the app asks the AI to write. Edit them in any text editor and save as UTF-8. A new draft uses the saved rules at once; there is no need to restart the app. A draft that has already been started keeps the rules it began with.

| To change | Edit |
|---|---|
| How topics, goals and scenarios are chosen | `outline.txt` |
| Check of the whole programme plan before the lessons are written | `plan.txt` |
| Permitted structures, vocabulary, text length, number of questions and words, support, independence, language of instructions, how the tutor speaks | `levels.json` |
| Word list and recall items | `words.txt` |
| Grammar chart and explanation, the 10 + 10 items | `grammar.txt` |
| Recordings and their questions | `listening.txt` |
| Acting notes for the built-in recordings | `tones.json` |
| Role plays, final tasks, homework | `speaking.txt` |
| Texts, questions and writing tasks | `reading.txt` |
| Rules shared by all sections | `common.txt` |
| Conventions of a particular language | `languages.json` |
| Second pass by an editor | `review.txt` |
| Extra exercises on request | `drills.txt` |
| Changing the difficulty of one task | `adapt.txt` |
| Everything that is different at C1 and C2 | `advanced.txt` |
| Phrases for the course "From zero" | `basics.txt` |
| Short lessons that bring a skill into use: listening, conversation | `activation.txt` |
| Words for a dictation on the learner's own topic | `dictation.txt` |
| One more recording for a lesson that has fewer than `listeningRounds` | `stories.txt` |

Each request consists of `common.txt`, one section file and a block called DATA with the learner's settings, the level requirements, the approved plan and the words taught so far. To read the complete request for a lesson, open the lesson and choose "Lesson generation prompts", or look at "Exact prompt" while a draft is being made.

## Numbers in levels.json

Pairs are minimum and maximum. `reading`, `listening` and `writing` are words per round; a section has two rounds. Listening has as many recordings as `listeningRounds` says: three up to B1, four at B2, two long ones at C1 and C2 (2 to 4 are possible). The third and fourth have situations of their own. The app accepts a text that is up to 15% shorter or 25% longer than the range. `stageMinutes` and `corePerSet` are not shown and change nothing for the learner. They stay because saved lessons and programme files contain them; `stageMinutes` must hold six numbers with a sum of 60 to 180. `A1-zero` applies to the four lessons for learners who start from nothing.

`advanced` switches on the rules in `advanced.txt`. `second` holds the sizes of the second text and the second recording, which are shorter than the first.

## Courses that build on each other

DATA tells the AI what the learner has already done: `earlier` and `earlierWords` (taught), `waiting` and `waitingWords` (in lessons not done yet, never repeated), `weak` (frequent mistakes) and `stage`: 1 foundation, 2 strengthening, 3 expansion. What each stage means is in `common.txt` under "STAGE OF THE LEVEL".

The ranges follow official Oxford University Press sample units (Headway 5th edition, English File 5th edition), measured in December 2026: texts of 120 to 270 words at A1, 155 to 190 at A2, 300 to 430 at B2 and 320 to 620 at C1; dialogues of about 150 words at A1 and 200 at B1; 25 to 50 controlled items for one grammar point.

## Short lessons

A full course gets a listening or conversation lesson after lessons 2, 6 and 10 and a dictation after lessons 3, 7 and 11, unless the learner switches them off. They teach no new grammar and have no number. The places are in `new_job` and `insert_practice` in `content_engine.py`. A dictation of taught words needs no AI. A dictation on a new topic gets its words from `dictation.txt` and a preparation lesson before it.

## What the app checks itself

The structure of the reply, the number of items, words and questions, text length, one gap per item, a base form in every "form" item, exactly one correct option, a recall item for every word, answers that belong to the word list, quotations that really occur in the text, and two different texts per section. If something is missing, the app sends the reply back with the exact fault. These checks are in `content_engine.py`.
