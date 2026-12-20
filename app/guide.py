"""Build the learner-facing Word guide from the actual Live opening prompt."""
from pathlib import Path
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.oxml.ns import qn
from lesson_start import OPENING

FILE=Path(__file__).resolve().parent.parent/'Getting started.docx'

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
    d.add_paragraph('English is the default interface language. Select RU to switch to Russian or EN to switch back. The starter course teaches B1 English with explanations in Russian.')
    d.add_heading('Choose your languages',1)
    d.add_paragraph('Open your profile and select Add language. Under Language for explanations, choose the language you want the tutor to use for help and translations. Under Language to study, choose the language you want to practise. Select your level and save. Each course keeps its own lessons and progress.')
    d.add_paragraph('To change the explanation language for the current course, select Edit. Existing materials and saved answers stay in their original language.')
    d.add_heading('Start a lesson',1)
    d.add_paragraph('Open a lesson and answer the tutor’s greeting. A full lesson targets 60 minutes. After the warm-up, work through ten grammar and vocabulary exercises. Listening, role-play, reading and writing, and the final check each have two tasks. Use Task 1 and Task 2 to move between them.')
    d.add_paragraph('For a short preview, select Demo lesson. The demo has five workbook exercises and leaves course progress unchanged. The Live badge indicates a paid voice session. Allow microphone access to speak. Select Pause to disconnect and stop the lesson timer.')
    d.add_heading('Practice and review',1)
    d.add_paragraph('Select Generate extra exercises at any stage of a full lesson. Choose grammar or vocabulary for ten more exercises based on the current lesson. Connect an AI tutor in Settings to use generation.')
    d.add_paragraph('During reading and writing, type your reply in the answer box even while Live is connected. Each task keeps its own draft. Select Ask the teacher to discuss the current task, then return to the exercise. Choose a progress folder to keep a Word record of your questions and answers.')
    d.add_paragraph('For a shorter speaking session, open the conversation trainer on the home page. After three answers, open the review, or finish the dialogue early.')
    d.add_heading('Voice settings',1)
    d.add_paragraph('Choose the speech speed, character and accent in the top bar. Speed changes on the next turn. If Apply appears, select it after choosing your settings. Live reconnects with a minimum charge of 15 seconds and resumes the current task.')
    d.add_page_break()
    d.add_heading('How the tutor starts a lesson',0)
    d.add_paragraph('The following instructions guide the tutor at the start of a Live lesson. The tutor adapts the greeting to the learner and the lesson plan.')
    for p in OPENING.split('\n\n'):d.add_paragraph(p)
    d.add_heading('Ordering at a café',1)
    for who,txt in [('Mia','Hi! Good to see you. What has been the best part of your day so far?'), ('Learner','I had coffee with a friend.'), ('Mia','Let us go back to that cafe! We will order using some and any. Do you have any tea? Could I have some tea?')]:
        p=d.add_paragraph()
        p.add_run(who+'.  ').bold=True
        p.add_run(txt)

    d.save(FILE)

if __name__=='__main__':build()
