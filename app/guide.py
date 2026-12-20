"""Build the learner-facing Word guide from the actual Live opening prompt."""
from pathlib import Path
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.oxml.ns import qn
from lesson_start import OPENING

FILE=Path(__file__).resolve().parent.parent/'Как начать урок.docx'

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
    d.core_properties.title='Как начать урок в English Academy'
    d.core_properties.author='English Academy'
    d.add_heading('Как начать урок в English Academy',0)
    d.add_paragraph('Нажмите «Тестовый урок» с отметкой Live и разрешите доступ к микрофону. Ответьте на приветствие. Демо расходует бюджет Live и не меняет прогресс курса. Чтобы отключить микрофон и остановить платную связь, нажмите «Пауза».')
    d.add_heading('Как настроить голос',1)
    d.add_paragraph('В верхней панели выберите темп речи, персонажа (Сэм или Мия) и акцент. Темп меняется со следующей реплики. Если появилась кнопка «Применить», нажмите её после выбора всех настроек. Live подключится заново с оплатой минимум за 15 секунд. Вы продолжите с текущего задания.')
    d.add_heading('Инструкция для преподавателя',1)
    for p in OPENING.split('\n\n'):d.add_paragraph(p)
    d.add_heading('Пример урока «Заказ в кафе»',1)
    for who,text in [('Мия','Hi! Good to see you. What’s been the best part of your day so far?'),
                     ('Ученик','I had coffee with a friend.'),
                     ('Мия','Let’s go back to that café! We’ll order using some and any. “Do you have any tea?” “Could I have some tea?”'),
                     ('Мия','We’ll chat, do five exercises and listen to a waiter. Then we’ll act out an order, reply to a message and try a new café. What did you order today?')]:
        p=d.add_paragraph()
        p.add_run(who+'.  ').bold=True
        p.add_run(text)
    d.save(FILE)

if __name__=='__main__':build()
