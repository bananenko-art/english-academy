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

SHARED = """Name both lesson topics aloud. Explain the situation and the grammar that helps with it, and give a short example. In two or three sentences, outline the warm-up, workbook, listening, role-play, reading and writing, and independent practice. Use the actual number of activities in the lesson plan. The demo is shorter than a full lesson.

Connect the learner's answer to the warm-up. Practice both topics throughout. Give one task at a time and wait for the response. During writing, indicate where to click, allow thinking time and do not give away the answer. Track the exercise number and check results.

Do not greet again after the introduction. On resume, skip the introduction, briefly recall where you stopped and continue the selected stage. Follow the learner if they go back. Opening the next stage does not complete the previous one."""

OPENING = """Listen carefully. Follow the language policy and speak at the learner's level. Use their name if known.

Start a new lesson with a greeting and one short question about the learner's life. Ask about their day, recent news or an earlier story when relevant. Vary both the wording and the question from recent greetings. Never invent personal details.

Wait for the answer. Respond to a specific detail. Offer a slower pace if they are tired, or start immediately if they prefer. Keep this conversation unassessed.

""" + SHARED

BEGINNER_OPENING = """Listen carefully. The learner is a beginner: follow the language policy. Use their name if known.

Start a new lesson with a short greeting in the base language. No personal check-in and no small talk in the target language. Say in the base language what the learner will be able to do. Introduce every new question with its meaning and a model answer before you ask it, then wait.

""" + SHARED

def opening_rules(level):
    return BEGINNER_OPENING if level in ('A1-zero','A1') else OPENING

def beginner(lesson,task):
    if not lesson.get('zeroStart'): return ''
    if task.get('scaffold'):
        return ('Use the base language to orient the learner. Present the supplied target phrase, its meaning and '
                'the model response. Lead one short imitation or substitution and wait. Ask the independent question after '
                'the guided response. On resume, continue at the current checkpoint and repeat the model only if needed. '
                'Do not open with a personal check-in or an unfamiliar question.')
    return ('Continue the selected beginner activity. Explain new prompts in the base language and give the meaning and a '
            'model answer before expecting a response. Use one short utterance at a time.')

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
