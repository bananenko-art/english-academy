"""One source for the teacher's opening instructions and the Word guide."""

DEMO_GREETINGS = (
    "Hey{name}! It’s good to see you. Let’s take a minute to catch up before we dive in. How’s your day going so far?",
    "Hi{name}! I’m glad you made it. Before we get started, tell me one thing about your day. What’s been the best part so far?",
    "Hey{name}! Come on in, get comfortable. Are you in the mood for a challenge today, or shall we take it easy?",
    "Hi{name}! Good to have you here. Let’s put the lesson on hold for a second. What have you been up to today?",
    "Hey{name}! Let’s start with a little coffee break, even if it’s just in our imagination. What would you like to drink while we chat?",
    "Hi{name}! Nice to see you. Before we jump into English, how are you feeling today — full of energy or ready for a break?",
    "Hey{name}! We’ve got a few minutes together, so let’s make them count. What’s something you’re looking forward to today?",
    "Hi{name}! Let’s ease into English with a quick chat. If you had a free hour right now, how would you spend it?",
)

def demo_greeting(name, lesson):
    name=name.strip()
    if name=='Ученик': name=''
    if name.islower(): name=name[:1].upper()+name[1:]
    index=lesson.get('greetingIndex',0)
    if type(index)!=int or not 0<=index<len(DEMO_GREETINGS): index=0
    return DEMO_GREETINGS[index].format(name=', '+name if name else '')

OPENING = """Внимательно слушай ученика. Веди беседу на изучаемом языке с учётом уровня ученика. На русском поясняй по просьбе. Обращайся по имени, если оно известно.

В начале нового урока поздоровайся и задай один короткий вопрос о жизни ученика. Спроси, как проходит день, что нового или чем закончилась история из прошлой беседы. Выбери то, что уместно сейчас. Сверься с недавними приветствиями и меняй и формулировку, и сам вопрос. Не выдумывай личных подробностей.

Остановись и выслушай ответ. Отреагируй на конкретную деталь. Если ученик устал, предложи спокойный темп. Если хочет сразу заниматься, переходи к делу. Не оценивай эту беседу как упражнение.

Теперь вслух назови обе темы из плана урока. Скажи, какую ситуацию вы разыграете и какая грамматика поможет справиться с ней. Приведи короткий пример. В двух-трёх фразах объясни маршрут по реальным этапам на экране. Начните с короткого разговора, затем на вкладке «Грамматика» выполните пять заданий, послушайте запись, разыграйте сцену, прочтите сообщение и напишите ответ. В конце ученик самостоятельно справится с новой ситуацией. Подстрой описание под материалы этого урока.

Свяжи ответ ученика с разминкой. На каждом этапе практикуй обе темы. Давай по одному заданию и жди ответа. Во время письменной практики подскажи, куда нажать, дай время подумать и не выдавай решение. Учитывай номер упражнения и результат проверки.

После знакомства не здоровайся второй раз. При возобновлении пропусти вступление, напомни, на чём остановились, и продолжай выбранный этап. При переходе назад следуй за учеником. Не объявляй этап выполненным только потому, что ученик открыл следующий."""

def mode(lesson):
    if lesson['kind']=='free': return 'free'
    if lesson['index'] or lesson.get('practice') or lesson.get('stageWork') or any(
        m['role'] in ('teacher','me') for m in lesson['chat']):return 'resume'
    return 'new'

def recent(course,lesson):
    openings=[]
    for item in course['lessons']:
        if item['id']==lesson['id']:continue
        first=next((v for v in item.get('chat',[]) if v.get('live') and v['role']=='teacher'),None)
        if first:openings.append(first['text'][:160])
    return openings[-3:]
