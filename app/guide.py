"""Build the learner-facing Word guide from the actual Live opening prompt."""
from pathlib import Path
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.oxml.ns import qn
from lesson_start import OPENING, BEGINNER_OPENING, SHARED

FILE=Path(__file__).resolve().parent.parent/'Read me.docx'

def build():
    d=Document()
    section=d.sections[0]
    section.page_width=Inches(8.5)
    section.page_height=Inches(11)
    section.left_margin=section.right_margin=section.top_margin=section.bottom_margin=Inches(.75)
    for style,size in [('Normal',12),('Title',18),('Heading 1',15)]:
        s=d.styles[style]
        s.font.name='Times New Roman'
        s.font.size=Pt(size)
        s.font.color.rgb=RGBColor.from_string('000000')
        s.font.bold=style!='Normal'
        fonts=s.element.rPr.rFonts
        for key in list(fonts.attrib):
            if 'theme' in key.lower():del fonts.attrib[key]
        s.paragraph_format.line_spacing=1.1
        s.paragraph_format.space_before=Pt(10 if style=='Heading 1' else 0)
        s.paragraph_format.space_after=Pt(4)
        for b in s.element.xpath('./w:pPr/w:pBdr/w:bottom'):b.set(qn('w:val'),'nil')
    d.core_properties.title='Getting started with English Academy'
    d.core_properties.author='English Academy'
    d.add_heading('Getting started with English Academy',0)
    d.add_paragraph('Run Install English Academy once. It puts an English Academy icon with Sam on the desktop, in the Start menu and in this folder, and opens the app. From then on use the icon. The app opens in its own window. Closing the window saves your work and stops the app, nothing keeps running. If you click the icon while the app is open, its window comes to the front. To keep the icon on the taskbar, right-click it and choose Pin to taskbar. The first time you speak, allow the microphone.')
    d.add_paragraph('If you move this folder, run Install English Academy again to repair the icons. English is the default interface language. Select RU to switch to Russian or EN to switch back. The default course teaches B1 English with explanations in Russian.')
    d.add_heading('Choose a programme',1)
    d.add_paragraph('The Programme button shows the language and level you are studying. It is under the name of the app in Menu, and in the top right corner in Book. It is the one place to choose what to study. Select a language, then a level. The window lists your programmes for them, and a dot marks the levels that have one. Select Open, and the home page shows only that programme. Its level, goals, tutor instructions and correction strictness come with it, so opening an A2 programme takes you to A2. You can have several programmes at one level, and changing the programme loses nothing.')
    d.add_paragraph('To study another language, select Another language in the same window, and the language for explanations if the app asks for it. Each language keeps its own lessons, vocabulary and progress. Add language in your profile opens the same window.')
    d.add_paragraph('To change the goals, the tutor instructions or the strictness of the open programme, or the explanation language of its language, select Programme settings on the Course page, or on the Contents page of the book. Existing materials and saved answers stay in their original language.')
    d.add_paragraph('If you do not know the language at all, choose the level From zero in the programme window, or in the level list when you add a learner. It has 50 sessions of about 15 minutes with three new phrases each. Sam leads the session aloud. He says what a phrase means, says it, takes it apart and waits for you to repeat. If a part is missing, he says it again and you try once more. Hint gives you the beginning of the phrase. Transcription shows the sound in letters of your own language, and the real spelling appears after your first repetition. Without a microphone, choose No microphone and check yourself.')
    d.add_paragraph('Phrases come back after 1, 3, 7, 16 and 35 days, and a missed phrase returns the next day. The free session knows which words you said, but it cannot judge your accent. If GPT-Live is switched on, Start with Sam runs the same session as a paid live call, where he also hears your pronunciation. Three topics are always included and you choose six more. For English and French the first six are ready, with explanations in Russian, and for French also in English. For Korean the three fixed topics are ready, with explanations in Russian. AI writes the others, one request per topic. When you can say 80% of the 120 phrases yourself, you are ready to start A1 and the phrases move to your vocabulary.')
    d.add_paragraph('If you know a few words already, choose A1. For English and French with explanations in Russian, four ready-made starter lessons wait there as First steps. When you create an A1 programme in another language, you can select Start from zero. You always see a phrase, its meaning and a model answer before the tutor asks you to use it.')
    d.add_heading('Choose the model that writes your lessons',1)
    d.add_paragraph('When you build a course, select a model under Model that writes the lessons. The list shows what your connected services offer, and the strongest model of each service is marked as recommended. Your tutor stays the same. You can also change the model of an unfinished draft, for example when a limit is reached.')
    d.add_paragraph('To use Claude, open Settings and select Connect Claude. With a Claude subscription you need no key: the app works through Claude Code, a free program by Anthropic. The window shows how to install it and sign in, then select Use my Claude subscription. The app never sees your Claude account. Requests count towards the limits of your Claude plan, which are shared with the Claude website. On the Pro plan, write one lesson at a time. Instead of a subscription you can add a paid API key from the Claude Console.')
    d.add_heading('Choose the page layout',1)
    d.add_paragraph('The top right corner shows your tutor, GPT or Claude, and holds the language, the settings, the exit, your profile, the layout and the colour. It is the same on every page. In Book it also holds the Programme button. The switch there changes the layout at any time, also during a lesson. Menu shows the pages, lesson stages and tools at the side. Book shows the material on the left page and your work on the right page. The round button beside it offers seven colours for both layouts. The app remembers your choice, and your answers stay where they are.')
    d.add_heading('Start a lesson',1)
    d.add_paragraph('Each lesson begins with Words for this lesson. New and review words are marked. Read them, then recall each word from its meaning. Grammar has ten items to choose from, ten to form, and an independent task. Listening, role play, reading and writing, and the final task have two rounds. Listening has three recordings, and four from B2, each with its own story. Use Task 1, Task 2 and so on to switch between them. If a lesson was written with fewer recordings, Add a story in the listening stage lets your AI tutor write the missing ones.')
    d.add_paragraph('A lesson has no set length. The clock shows only the time you have spent on it. The starter lessons for complete beginners are shorter. You can pause at any point and continue later. Select the lesson name to see the goal, change the difficulty or read the conversation so far.')
    d.add_paragraph('Lessons 1 to 4 of the built-in English course have new, longer versions. The app replaces a lesson you have not started when you open it. If you have started it, the app asks first. If you decline, Update lesson materials brings the new version later. Finished lessons stay as they are. Lessons 5 to 32 and other older lessons still have the earlier, shorter format. Open one and select Update lesson materials, and your AI tutor writes the full version.')
    d.add_paragraph('The built-in English lessons are at B1. For another level, choose it in the programme window and create a programme. To make a single lesson easier or harder, select Difficulty in the lesson.')
    d.add_paragraph('For a short preview, click Sam, the fox on the home page. He offers an introduction to the app and a Demo lesson. The demo has five workbook exercises and leaves course progress unchanged. The Live badge indicates a paid voice session. Allow microphone access to speak. Select Pause to disconnect and stop the lesson timer.')
    d.add_heading('Practice and review',1)
    d.add_paragraph('Type your answers freely. Capital letters, punctuation, accents and apostrophes do not count as mistakes, and the app shows the correct spelling. Your AI tutor judges whole sentences and accepts other correct wording. Without a connection, compare your sentence with the model answer.')
    d.add_paragraph('Every written answer is checked once. You see your text with the corrections marked, a short reason for the main mistakes, and whether the answer is accepted. You never have to rewrite it: go on, or select Revise if you want to improve the text. Your mistakes are saved in Progress and come back in Flashcards after a lesson, until you have corrected each one three times.')
    d.add_paragraph('Select Extra exercises at any stage of a full lesson. Choose grammar or vocabulary for ten more exercises based on the current lesson. Connect an AI tutor in Settings to use generation.')
    d.add_paragraph('During reading and writing, type your reply in the answer box even while Live is connected. Each task keeps its own draft. Select Ask the teacher to discuss the current task, then return to the exercise. Choose a progress folder to keep a Word record of your questions and answers.')
    d.add_paragraph('Custom lesson also adds short lessons to a course you already have: a dictation, a listening lesson or a conversation. A dictation takes about 15 minutes. You hear words and phrases and type them, and a missed word comes back a few words later. Use the words from your finished lessons, or name a topic: your AI then chooses the words and a preparation lesson comes first. A new full course includes such short lessons unless you switch them off. They have no number and you can skip them.')
    d.add_paragraph('For a shorter speaking session, select Conversation practice in the menu, or on the Speaking page of the book. After three answers, open the review, or finish the dialogue early.')
    d.add_paragraph('Special letters such as é, ê, ç, ñ, ü and ß are trained by choosing the right spelling, in the warm-up of A1 and A2 lessons. For the first steps select Letters and sounds in the menu, or on the Vocabulary page of the book. When you type an answer yourself, a missing mark is not a mistake.')
    d.add_heading('Generate new lessons',1)
    d.add_paragraph('In the programme window, select a language and a level, then Create a programme, or One more programme. There are three kinds: a full course of 12 lessons, a level recap of 6, or a thematic course of 4 connected lessons on a topic you choose, mainly for vocabulary. Pick ready-made goals or write your own, and select Prepare. The AI plans all lessons together, then checks the plan as a whole before it writes the first lesson. You can read the exact request before anything is sent. Under How many lessons to write now, choose one, two or the whole course. A whole course will probably use up the 5-hour limit of a ChatGPT plan, and until it resets the tutor cannot check your answers. Select Generate to create the lessons section by section. For the next ones, select Write the next lessons on the home page or the Course page. The AI then knows the plan, the lessons you already have and your mistakes. The app checks each section and repeats only the parts that are incomplete. If you leave the second pass on, the AI also looks for mistakes in the finished lessons. The new programme appears with the titles of all its lessons. Each lesson opens as soon as it is finished, the first one after about ten minutes. Study while the others are being made. Keep the app open, you can minimise it. If something interrupts the work, select Continue on the Course page. Finished sections are kept.')
    d.add_paragraph('If ChatGPT reaches its limit during a lesson, the app tells you and keeps your answer. Continue with Claude puts Claude in the place of the tutor and checks the waiting answer. If the limit stops a course that is being written, open it and select Continue with Claude there. You can also go on through the Claude website with your own account, copying the texts yourself, or go on without a check. To return to ChatGPT, open Settings and change the Tutor model.')
    d.add_paragraph('The Course page shows the open programme: its date, level, number of lessons and progress. To go to another one, use the Programme button. The lessons that come with the app are a programme of their own.')
    d.add_paragraph('A new programme continues the earlier ones of the same language. The AI receives your earlier topics, words and mistakes and the lessons you have not started yet. Step of the level has three choices: Foundation covers the main points, Strengthening uses them in harder tasks, Expansion adds idioms and free speech. The app suggests one from your finished lessons. The home page and Progress show the hours you have studied and the rough number a level takes.')
    d.add_paragraph('Lessons at C1 and C2 are long. Split them over several days: the app keeps your place. In Grammar, you rewrite sentences with a given word. In Read & write, the second task improves your first text, and Start from my first draft copies it for you.')
    d.add_paragraph('Every programme you create is also a Word document of its own, in your folder for Word and Excel under English Academy, Programmes (Программы). If you have no folder yet, select Choose folder in the programme window. The document holds the lessons with their exercises and a key, the plan of the lessons not written yet, the language, the level, the goals, the tutor instructions and the strictness. You can read it, print it or send it to someone. It does not contain your answers or progress.')
    d.add_paragraph('Everything in that folder shows in the programme window. For a copy on a USB stick or anywhere else, select Save file beside any programme, the built-in lessons included, and choose the folder. To take a programme to another PC, copy its document there and select Add file, or put it into the same Programmes folder. It opens with its level and settings, and the lessons that are still missing can be written there. Loading the same file again adds only what is new. The course From zero is saved and loaded the same way: its document lists the topics with their phrases, how they sound and what they mean, and the sessions you have done stay on your PC. Programme documents made earlier and the Excel table Study programme.xlsx (Программа обучения.xlsx) can be loaded too.')
    d.add_paragraph('If you work through a browser chat, copy each request into the chat and paste the whole reply back.')
    d.add_paragraph('To change how lessons are written, select Open rules folder below the request. The README.md file there says which file controls topics, levels, text length and exercise types. New drafts use your changes.')
    d.add_paragraph('You can include matching open activities when preparing a draft. They are links to free outside materials with the author and terms of use.')
    d.add_heading('Voice settings',1)
    d.add_paragraph('During a conversation, choose the speech speed, character and accent above it. Speed changes on the next turn. If Apply appears, select it after choosing your settings. Live reconnects with a minimum charge of 15 seconds and resumes the current task.')
    d.add_paragraph('The round button in a listening task plays and pauses the track. Select the waveform to move to another place, go back 10 seconds, or change the speed. The transcript stays closed until you open it. After you answer a question, Hear this part plays the place with the answer. The app uses the natural voices of Microsoft Edge, which need an internet connection. A mechanical Windows voice is used only if there is no better one.')
    d.add_paragraph('To hear the scene acted instead of read, select Voices under the player and choose Google Gemini. It records the whole conversation at once and follows an acting note for every line. You need your own Gemini key. Google offers a free allowance, after that a minute costs about 2 cents. OpenAI voices are the other choice, about 8 cents a minute. Each track is recorded once and saved. All voices are generated by AI.')
    d.add_heading('Finish, close and delete',1)
    d.add_paragraph('Finish in a lesson saves your work and leaves it, or marks the lesson as completed. Closing the window or the power button saves everything and closes the app. If lessons are being written, the app asks first. To delete a learner, open the profile menu and select the bin next to the course. Files in your Word and Excel folder stay.')
    d.add_heading('Move to another PC',1)
    d.add_paragraph('Copy the English Academy ZIP to the new PC, extract all of it into a new folder and run Install English Academy. Nothing else is needed. The ZIP holds no lessons, keys or sign-in of yours.')
    d.add_paragraph('To bring a course with all answers and progress, choose a folder for Word and Excel on the old PC and copy the learner profile (Learner profile.docx or Профиль ученика.docx). On the new PC restore the course from it. Sign in to ChatGPT there, and add your own keys if you use paid voices.')
    d.add_paragraph('A course restored from its Word profile keeps the scripts and makes the recordings again on the new PC. The history of generation requests stays on the old PC.')
    d.add_page_break()
    d.add_heading('How the tutor starts a lesson',0)
    d.add_paragraph('The following instructions guide the tutor at the start of a Live lesson. The tutor adapts the greeting to the learner and the lesson plan.')
    for p in OPENING.split('\n\n'):d.add_paragraph(p)
    d.add_heading('For beginners',1)
    d.add_paragraph('At A1 the lesson opens differently.')
    for p in BEGINNER_OPENING.replace(SHARED,'').strip().split('\n\n'):d.add_paragraph(p)
    d.add_heading('Ordering at a café',1)
    for who,txt in [('Mia','Hi! Good to see you. What has been the best part of your day so far?'), ('Learner','I had coffee with a friend.'), ('Mia','Let us go back to that cafe! We will order using some and any. Do you have any tea? Could I have some tea?')]:
        p=d.add_paragraph()
        p.add_run(who+'.  ').bold=True
        p.add_run(txt)

    d.save(FILE)

if __name__=='__main__':build()
