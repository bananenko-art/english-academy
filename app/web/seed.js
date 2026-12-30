const id=()=>crypto.randomUUID(), levels=['A1','A2','B1','B2','C1','C2']
const seed=[
['Making small talk','Научитесь начинать разговор, задавать встречные вопросы и уверенно рассказывать о себе.','Start a conversation, ask follow-up questions and talk about yourself with confidence.',
'You meet a friend of a friend at a café. “Hey, nice to meet you! How do you know Alex?” Introduce yourself and keep the conversation going.',
'Вы знакомитесь с другом друга в кафе. Вас спрашивают, откуда вы знаете Алекса. Представьтесь и поддержите беседу.',
'We met at… How about you?',
'“I’ve known Alex for two years.” Use for with a duration and since with a starting point. Tell me about a friend using both.',
'Расскажите о друге. Используйте for для длительности и since для момента начала.',
'Oh, Alex and I used to work together at a bookshop. We still meet up every other Sunday for coffee. Actually, we’re getting a group together for a walk by the river this Saturday. We’re meeting at the little bridge at ten, if you’d like to come.',
'Where did they work and what is the plan for Saturday?',
'Где они работали и что запланировали на субботу?',
'I’ve just moved here and I don’t know the area yet. Where would you take me for a day out? Ask what I like first.',
'Я здесь недавно. Узнайте, чем я интересуюсь, и предложите план на день.',
'Sam texts, “Great to meet you! I can’t make it at ten. Would a bit later work?” Reply with a time and place.',
'Сэм просит встретиться позже десяти. Напишите время и место.',
'You are waiting for a cooking class to start. Introduce yourself to a stranger and find something you have in common.',
'На кулинарном занятии познакомьтесь с незнакомцем и найдите общий интерес.',
'Record or write a one-minute introduction. Include two questions for your listener.',
[['meet up','встречаться','We meet up for coffee on Sundays.'],['How about you?','А ты?','I work from home. How about you?'],['have in common','иметь общее','We have a lot in common.']]],
['A change of plans','Предложите встречу и договоритесь о переносе, если планы изменились.','Make plans and agree on an alternative when something changes.',
'Invite a friend out this weekend. Offer two options.','Позовите друга куда-нибудь на выходных. Предложите два варианта.','Would you like to…?',
'“I’m meeting Jo at six.” Use the present continuous to describe two arrangements for tomorrow.','Используйте Present Continuous для двух договорённостей на завтра.',
'Hi, it’s Jo. The show still starts at seven, but the restaurant is fully booked. Let’s grab something afterwards instead. I’ll meet you outside the theatre, next to the ticket office at a quarter to seven. Can you bring the tickets?',
'What changed? When and where should you meet Jo?','Что изменилось? Когда и где вы встретитесь?',
'I’m Jo. My train is running late. What should we do about the tickets?','Я Джо, мой поезд опаздывает. Решите вопрос с билетами.',
'“I’ll be there at seven fifteen. Please go in without me.” Write a reassuring reply with a new plan.','Ответьте на сообщение об опоздании и предложите новый план.',
'Your outdoor picnic is cancelled because of rain. Leave a voice message proposing a new plan.','Пикник отменён из-за дождя. Предложите новый план.',
'Write a short exchange about moving a meeting to another day.',
[['make it','успеть, прийти','I can’t make it tonight.'],['fully booked','мест нет','The hotel is fully booked.'],['run late','опаздывать','I’m running late.']]],
['Telling a good story','Расскажите о неожиданном событии, сохраняя последовательность действий.','Tell a story about a surprise and put events in order.',
'What made you smile last week? Set the scene.','Что заставило вас улыбнуться на прошлой неделе? Опишите обстановку.','I was on my way to…',
'“I was walking home when it started to snow.” Describe an action in progress and an interruption.','Опишите процесс в прошлом и прервавшее его событие.',
'On Friday I was on my way to work when I spotted a little dog on the bus. It was wearing a blue scarf but nobody seemed to know whose dog it was. At the next stop the driver opened the door and a very relieved man ran up to us.',
'Describe the dog. What happened at the next stop?','Опишите собаку. Что случилось на следующей остановке?',
'I’m a reporter. You were on that bus. What did you see and how did you feel?','Я репортёр. Вы ехали в том автобусе. Что вы видели и чувствовали?',
'“I heard something funny happened on your way to work.” Reply in three sentences with an ending.','Ответьте тремя предложениями с развязкой.',
'Tell a short story about finding something you thought you had lost.','Расскажите, как нашли потерянную вещь.',
'Retell the bus story from the driver’s point of view.',
[['spot','заметить','I spotted a dog.'],['on my way','по дороге','I’m on my way home.'],['relieved','испытывающий облегчение','I felt relieved.']]],
['A weekend away','Проверьте себя в новой ситуации. Познакомьтесь, расскажите историю и измените планы.','Review your skills in a new setting. Meet someone, tell a story and change plans.',
'You meet a fellow traveller on a train. Break the ice and ask about their trip.','Познакомьтесь с попутчиком в поезде и спросите о его поездке.','Is this your first time…?',
'Tell your new friend about a trip that went wrong. Contrast the background and the surprise.','Расскажите о неудачной поездке, сопоставив фон и неожиданное событие.',
'Welcome to the walking tour. The castle is closed for repairs today so we’ll start at the old market instead. Please meet under the clock at half past nine. Bring a jacket. We should be back by lunch, just in time for the food festival.',
'What has changed and what do you need to bring?','Что изменилось и что нужно взять с собой?',
'I’m your travel partner. I don’t want to walk in the rain. Persuade me or find a compromise.','Я ваш попутчик и не хочу гулять под дождём. Найдите компромисс.',
'“I’ve lost my ticket. Can you wait for me?” Send your friend clear instructions.','Друг потерял билет. Напишите ему чёткие инструкции.',
'Leave your host a message describing an unexpected delay, your new arrival time and one question.','Сообщите хозяину о задержке, новом времени приезда и задайте вопрос.',
'Write a travel diary entry using three phrases from earlier lessons.',
[['break the ice','начать непринуждённый разговор','A joke can break the ice.'],['instead','вместо этого','Let’s walk instead.'],['just in time','как раз вовремя','We arrived just in time.']]]
]
function lesson(x,kind='course'){
 return {...x,id:id(),kind,index:0,seconds:0,done:false,chat:[],question:x.tasks[0].ask,draft:'',hint:false}
}
// How long a new programme is, and topics to start from.
const programmeLengths=[
 ['full','Полный курс · 12 уроков','Full course · 12 lessons'],
 ['recap','Краткий обзор уровня · 6 уроков','Level recap · 6 lessons'],
 ['topic','Тематический курс · 4 урока','Thematic course · 4 lessons']]
const topicExamples=[
 ['Путешествия — аэропорт, отель, непредвиденные ситуации','Travel — airports, hotels and unexpected problems'],
 ['Собеседование и первые недели на новой работе','A job interview and the first weeks in a new job'],
 ['Аренда жилья и общение с соседями','Renting a home and talking to neighbours'],
 ['Деловые письма и встречи','Business emails and meetings'],
 ['У врача и в аптеке','At the doctor’s and the pharmacy']]
function starterLessons(){
 return seed.map(a=>lesson({title:a[0],goal:a[1],goalEN:a[2],sample:true,homework:a[17],
  words:a[18].map(([term,meaning,example])=>({term,meaning,example})),
  tasks:[3,6,9,11,13,15].map((n,i)=>({ask:a[n],ru:a[n+1],hint:[a[5],a[18][0][2],'Listen for places, times and changes.',a[18][1][2],'Start with a friendly greeting.','Try it on your own.'][i],audio:i===2?a[8]:''}))}))
}
const defaultGoals='Everyday communication, grammar, listening comprehension, confident speaking and expressing ideas'
// Ready-made course goals: the name on the button, then the line it adds. All of them together fit the field.
const goalIdeas=[
 ['Общение','Conversation','Свободно говорить на повседневные темы и поддерживать разговор','Talk freely about everyday topics and keep a conversation going'],
 ['Путешествия','Travel','Справляться в поездках: аэропорт, отель, кафе, непредвиденные ситуации','Manage on trips: airports, hotels, cafés, unexpected problems'],
 ['Работа','Work','Общаться по работе: встречи, звонки, письма, обсуждение задач','Communicate at work: meetings, calls, emails, discussing tasks'],
 ['Собеседование','Job interview','Подготовиться к собеседованию: рассказать об опыте и ответить на вопросы','Prepare for an interview: describe my experience and answer questions'],
 ['Жизнь за границей','Living abroad','Устроиться в другой стране: жильё, документы, врач, соседи','Settle in another country: housing, paperwork, doctors, neighbours'],
 ['Экзамен','Exam','Подготовиться к языковому экзамену: чтение, аудирование, письмо, речь','Prepare for a language exam: reading, listening, writing, speaking'],
 ['Фильмы и подкасты','Films and podcasts','Понимать живую речь в фильмах, сериалах и подкастах','Understand natural speech in films, series and podcasts'],
 ['Грамматика','Grammar','Разобраться в грамматике и избавиться от частых ошибок','Get the grammar clear and stop making frequent mistakes']]
// Built-in B1 lessons have Russian explanations and are meant for English at B1 and B2.
function offersB1(c){
 return c.language==='English'&&(c.baseLanguage||'Russian')==='Russian'&&['B1','B2'].includes(c.level)
}
function course(name='Ученик',language='English',locale='en-US',level='B1',prompt='',baseLanguage='Russian'){
 return {id:id(),learnerId:id(),syllabusVersion:1,schema:1,name,language,locale,level,baseLanguage,prompt:prompt||'Teach me '+language+'. Prioritise natural conversation, listening and confident speech. Explain grammar through examples.',goals:defaultGoals,lessons:offersB1({language,baseLanguage,level})?samples():[],words:[],errors:[],scores:[],activity:{}}
}
function fresh(){
 const c=course()
 return {cid:c.id,courses:[c],ui:'en',provider:'OpenAI',mode:'plan',mascot:true,voice:'turn'}
}
const modulesB1=[
 ['Знакомства и общение','Meeting people'],
 ['Повседневная жизнь','Everyday life'],
 ['Город и путешествия','Getting around'],
 ['Решение проблем','Solving problems'],
 ['Истории и эмоции','Stories and feelings'],
 ['Совместная работа','Working together'],
 ['Мнения и аргументы','Opinions and arguments'],
 ['Уверенная речь','Speaking with confidence']
]
// One block per lesson. Each task line contains the question, translation and cue.
const practiceB1=`A different morning|Сравните обычный день с временными изменениями в расписании.|Contrast your routine with a temporary change.
Tell a new neighbour about the first hour of your day. What do you do without thinking?|Расскажите соседу о первом часе своего дня. Что вы делаете на автомате?|The first thing I do is…
“I usually drive, but this week I’m cycling.” Contrast two habits with what’s happening this week.|Сравните две привычки с тем, что происходит на этой неделе, используя Present Simple и Continuous.|I normally… but at the moment…
I normally leave at eight and take the bus. This week the bridge is closed, so I’m walking to the station and getting the early train. It leaves at twenty past seven. I don’t mind the walk, but I miss having breakfast with my daughter.
Why is the speaker leaving earlier? What do they miss?|Почему приходится выходить раньше? Чего не хватает?|Listen for the reason and the personal cost.
I’m your new flatmate. We both need the bathroom at seven. Ask about my routine and agree on a schedule.|Мы соседи по квартире, и нам обоим нужна ванная в семь. Расспросите меня и договоритесь.|What time do you normally…?
“Coffee before work tomorrow? Same time as usual?” Reply with a change of routine and suggest a place.|Ответьте на приглашение выпить кофе до работы. Объясните, что изменилось, и предложите место.|This week I’m…
Your sports club is moving for a month. Explain what usually happens and what members should do this month.|Клуб на месяц переезжает. Объясните обычный порядок и временные изменения.|Try without a model.
Describe an ordinary weekday and a week on holiday in six contrasting sentences.
get ready|собираться|I get ready in ten minutes.
at the moment|в данный момент|I’m working from home at the moment.
on my way to|по пути в|I buy bread on my way to work.

Dinner for six|Обсудите продукты, количество и предпочтения гостей.|Plan a meal around quantities and preferences.
What could you cook right now with what you have at home?|Что вы можете приготовить прямо сейчас из того, что есть дома?|There’s some… in the fridge.
“We have a little rice and a few carrots.” Ask how much or how many we need of three things.|Спросите о количестве трёх продуктов, различая исчисляемые и неисчисляемые существительные.|How much rice? How many carrots?
I’ve got enough pasta for six and two jars of sauce, so leave those off the list. Could you get a loaf of bread and a few tomatoes? By the way, Ellie doesn’t eat cheese, so let’s serve it on the side.
What should you buy? How should you serve the cheese, and why?|Что купить? Как подать сыр и почему?|Separate what is already there from what is missing.
I’m a guest who doesn’t eat meat. Ask about my preferences and offer two dishes. I’ll reject one.|Я гость, который не ест мясо. Выясните мои предпочтения и предложите два блюда. От одного я откажусь.|Would you prefer… or…?
“Two more friends are coming. Is there enough food?” Reply with a short shopping list and quantities.|Друзей будет на двоих больше. Ответьте, хватит ли еды, и составьте короткий список покупок.|We have plenty of… but…
Organise breakfast for a group of hikers with one small pan. Explain what you need and divide the jobs.|Организуйте завтрак для туристов с одной маленькой сковородой. Перечислите необходимое и распределите обязанности.|Use your own words.
Write a recipe for two people, then adjust it for five.
run out of|остаться без чего-либо|We’ve run out of milk.
on the side|отдельно от блюда|Could I have the sauce on the side?
plenty of|более чем достаточно|There’s plenty of bread.

Finding time|Объясните приоритеты, обязанности и то, от чего можно отказаться.|Explain priorities, obligations and choices.
What takes up more time than you would like? Give an example from yesterday.|Что занимает больше времени, чем хотелось бы? Приведите вчерашний пример.|I spend too much time…
“You don’t have to come, but you mustn’t be late if you do.” Explain an obligation, an optional task and a rule.|Различите обязанность, необязательное действие и запрет. Приведите свои примеры.|I have to… I don’t have to… I mustn’t…
The community garden opens at nine. You don’t have to bring any tools, but you do need gloves. Please finish by noon because there’s a class after us. If you can only stay an hour, help us plant the herbs first.
What is required, what is optional and which job comes first?|Что обязательно, что необязательно и с чего начать?|Listen for do need and don’t have to.
I’d like you to help me move on Friday. You only have an hour. Set a boundary and offer useful help.|Я прошу помочь с переездом в пятницу. У вас только час. Обозначьте границы и предложите помощь.|I can help with… as long as…
“Do I need to stay for the whole event?” Explain a required task and two optional activities.|Уточните, нужно ли оставаться до конца мероприятия. Назовите одно обязательное и два необязательных дела.|You’re welcome to… but…
You’re training a volunteer at a festival. Explain what they have to do and what they must never do.|Вы инструктируете волонтёра на фестивале. Объясните его обязанности и запреты.|Give your own instructions.
Make a realistic list of tomorrow’s priorities and explain one thing you can put off.
take up|занимать время|The journey takes up half my day.
put off|отложить|Can we put it off until Friday?
fit in|найти время|I can fit in a short walk.

Hosting a visitor|Согласуйте распорядок, покупки и обязанности для приезда гостя.|Agree on routines, shopping and responsibilities for a guest.
A friend is staying for three days. What changes in your daily routine?|Друг остаётся на три дня. Что изменится в вашем распорядке?|Think about mornings and evenings.
“We normally eat out, but we’re cooking tonight.” Add a reason, two quantities and something the guest needn’t do.|Добавьте к плану причину, количество двух продуктов и то, что гостю делать не нужно.|Combine routines, quantities and obligations.
My flight lands at six, but don’t wait at the airport. I’m taking the express bus into town. I should get to your place around eight. I’ve got breakfast covered for tomorrow. Could you just make sure there’s some tea in the house?
How will your guest arrive? What should you have ready and what is already organised?|Как доберётся гость? Что приготовить и что уже организовано?|Notice the change from the airport to the house.
I’m your guest. I now need to leave before seven tomorrow. Agree on breakfast, keys and a quiet place to work tonight.|Завтра мне нужно уйти до семи. Договоритесь о завтраке, ключах и тихом месте для работы.|Explore what is essential first.
“The spare room won’t be ready until nine.” Message the guest with a temporary solution and a new plan.|Комната будет готова только к девяти. Напишите гостю о временном решении и новом плане.|Make the timing clear.
A group of students is staying at a farm. Brief them on tomorrow’s schedule, food supplies and two rules without notes.|Без записей проведите инструктаж для студентов на ферме. Обсудите распорядок, продукты и два правила.|No prompts.
Write a welcome note that solves one practical problem before your visitor arrives.
make yourself at home|чувствуйте себя как дома|Come in and make yourself at home.
have something covered|взять что-то на себя|I’ve got breakfast covered.
spare room|гостевая комната|You can use the spare room.

Getting around town|Уточняйте маршрут и объясняйте дорогу по ориентирам.|Clarify a route and give directions using landmarks.
What is within walking distance of your home? Describe the route to one place.|Куда можно дойти пешком от вашего дома? Опишите один маршрут.|It’s just past…
“Walk past the bank and turn left at the lights.” Give three directions with past, across and through.|Дайте три указания со словами past, across и through.|Go through the park.
When you come out of the station, cross the square and look for a clock tower. The main entrance to the museum is closed today. Walk round to the back and use the green door opposite the bakery. I’ll wait just inside.
Which entrance should you use? What will you see across from it?|Каким входом воспользоваться? Что напротив него?|Listen for the colour and landmark.
I’m lost outside the library. Ask what I can see, then guide me to a café. I can’t use the stairs.|Я заблудился у библиотеки. Выясните, что я вижу, и проведите меня в кафе без лестниц.|Can you see… from there?
“Your map sent me to the wrong side of the river.” Apologise and send a new route in three steps.|Карта привела человека на другой берег. Извинитесь и опишите новый путь в три шага.|First… Then… Finally…
Explain how to find your seat in a crowded stadium. Check that the listener has understood.|Объясните, как найти ваше место на заполненном стадионе. Проверьте, что вас поняли.|Choose your own landmarks.
Give directions from your front door to a nearby shop, then describe the return route.
within walking distance|в пешей доступности|The beach is within walking distance.
go past|пройти мимо|Go past the pharmacy.
on your right|справа от вас|You’ll see a gate on your right.

Which ticket works best?|Сравните маршруты и выберите подходящий билет.|Compare travel options and pick a ticket.
When do you choose speed over price? Tell me about your last trip.|Когда скорость для вас важнее цены? Расскажите о последней поездке.|I’d rather save…
“The coach is cheaper but less convenient.” Compare a bus, a train and a taxi using a comparative and a superlative.|Сравните автобус, поезд и такси, используя сравнительную и превосходную степени.|The fastest option is…
The direct train costs forty pounds and gets in at eleven. There’s a cheaper one for twenty-six, but you have to change at York. That one arrives just after midday. Both fares include a seat reservation, but neither ticket can be refunded.
How much would you save by changing trains? What restriction applies to both tickets?|Сколько вы сэкономите с пересадкой? Какое ограничение у обоих билетов?|Compare the two fares.
I’m the ticket clerk. You need to arrive before noon with a bicycle. Ask about two options and choose one.|Я кассир. Вы едете с велосипедом и должны прибыть до полудня. Сравните два варианта.|Is there a charge for…?
“The direct service is sold out.” Send your travel partner an alternative and explain the trade-off.|Прямых билетов нет. Опишите попутчику альтернативу и её недостаток.|It takes longer, but…
Choose between two airport transfers for a family with luggage. Explain your choice and ask one follow-up question.|Выберите трансфер для семьи с багажом из двух вариантов. Обоснуйте решение и задайте уточняющий вопрос.|Give a clear recommendation.
Compare two ways to get to a nearby city in a one-minute voice note.
change trains|сделать пересадку|We change trains at York.
get in|прибыть|What time does the bus get in?
sold out|распродано|The morning service is sold out.

Checking in|Вежливо уточните условия бронирования и попросите другую комнату.|Check a reservation and politely request a room change.
What makes a place comfortable for you? Rank three things.|Что для вас важно в жилье? Расставьте три условия по важности.|The first thing I check is…
“Could you tell me where the lift is?” Turn two direct questions into polite indirect questions.|Переделайте два прямых вопроса в вежливые косвенные, сохранив прямой порядок слов.|Do you know what time breakfast starts?
Welcome to Bay House. Breakfast is downstairs from seven thirty until ten. Your room is on the second floor, facing the street. If you’d prefer somewhere quieter, we can offer a garden room tomorrow. Just leave your bags at reception before eleven.
When can you move, and what do you need to do first?|Когда можно переехать и что сделать заранее?|Distinguish the meal time from the deadline.
I’m at reception. Your booking says one guest, but there are two of you. Clarify the details and ask about extra charges.|В брони указан один человек, а вас двое. Уточните детали и доплату у администратора.|Could you check whether…?
“Please confirm your arrival time and any special requests.” Write a brief reply with one indirect question.|Подтвердите время прибытия, добавьте пожелание и один косвенный вопрос.|Would you mind telling me…?
You arrive at a language school and the timetable is different. Ask three polite questions and arrange a change.|В языковой школе изменили расписание. Задайте три вежливых вопроса и договоритесь об изменении.|Speak without notes.
Write a short review mentioning a problem and how the staff dealt with it.
check in|зарегистрироваться при заселении|Can we check in early?
face the street|выходить на улицу|Our windows face the street.
extra charge|доплата|Is there an extra charge for parking?

A missed connection|Решите проблему с пересадкой, сравните варианты и объясните новый маршрут.|Handle a missed connection and explain a revised route.
You missed the last bus. Tell a stranger what happened and ask for help.|Вы пропустили последний автобус. Объясните ситуацию и попросите помощи.|Start with what went wrong.
“Could you tell me which route is faster?” Compare two alternatives and ask about the nearest stop.|Сравните два варианта и вежливо спросите о ближайшей остановке.|Blend a comparison with an indirect question.
Passengers for Bristol, your connecting train has already left. A replacement coach will depart from the east car park in twenty minutes. Alternatively, your ticket is valid on the next train at ten past six. That service leaves from platform four and takes an extra half hour.
What are the two options? Give the departure point for each.|Назовите оба варианта и места отправления.|Match each service to its departure point.
I’m your travelling companion. I want the train, but our hotel reception closes at eight. Decide what to do and who to call.|Я предпочитаю поезд, но стойка регистрации закроется в восемь. Примите решение и решите, кому звонить.|Check the arrival time before choosing.
“After eight, collect your key at the café next door.” Write back to check directions and opening hours.|После восьми ключ будет в соседнем кафе. Уточните дорогу и часы работы.|Confirm both details.
A ferry has been cancelled. Give your group a new route, justify it and arrange a late arrival at your destination.|Паром отменён. Предложите группе новый маршрут, обоснуйте его и договоритесь о позднем прибытии.|No prompts.
Retell the delay from the point of view of the person meeting you.
miss a connection|опоздать на пересадку|I missed my connection in Leeds.
valid on|действительный для|The pass is valid on all buses.
pick up|забрать|Pick up the key at the café.

The wrong order|Объясните, что не так с заказом, и согласуйте возврат.|Explain a mix-up and agree on a return.
What was the last thing you ordered online? Did it meet your expectations?|Что вы недавно заказали онлайн? Покупка оправдала ожидания?|I expected… but…
“I ordered it on Monday. It hasn’t arrived yet.” Give a dated fact and explain its present result.|Назовите событие с датой в Past Simple и его нынешний результат в Present Perfect.|I paid… but I haven’t received…
Thanks for calling. We’ve found the blue jacket in your size, but we can’t send it until Friday. If you return the green one today, we’ll cover the postage. Keep the receipt and send us a photo of it so we can pay you back.
What can be shipped on Friday? How do you get the postage back?|Что отправят в пятницу? Как вернуть деньги за пересылку?|Listen for a condition and the proof required.
I’m the seller. You need the jacket by Thursday. Explain the problem and negotiate another solution.|Куртка нужна к четвергу. Объясните проблему продавцу и договоритесь о другом решении.|Is there any way to…?
“Please describe the fault and state your preferred solution.” Write a three-sentence reply about a broken zip.|В трёх предложениях опишите сломанную молнию и желаемое решение.|I’d like a replacement.
An online class charged you twice. Leave a clear message giving dates, evidence and the action you expect.|За онлайн-курс списали оплату дважды. Оставьте сообщение с датами, доказательствами и просьбой.|Speak independently.
Write two versions of a complaint, one very direct and one more diplomatic.
send back|отправить обратно|I sent the shoes back.
cover the cost|покрыть расходы|We’ll cover the cost of delivery.
proof of purchase|подтверждение покупки|Do you have proof of purchase?

Talking through a problem|Опишите неполадку и объясните последовательность действий.|Describe a fault and talk someone through a solution.
When did you last help someone with a device? What was difficult to explain?|Когда вы помогали кому-то с техникой? Что было сложно объяснить?|The tricky part was…
“If the light flashes, press this button.” Give two instructions using if and one using unless.|Дайте две инструкции с if и одну с unless в значении «если не».|Don’t restart it unless…
Before you try the projector again, switch it off for a minute. Then connect the cable marked B, not the short grey one. If you still see a blank screen, use the small monitor for today’s talk. I’ll bring a replacement cable tomorrow.
Which cable should you use? What is the backup plan?|Какой кабель использовать? Каков запасной план?|Follow the sequence.
I’m trying to join your video call. I can see you but can’t hear you. Guide me one step at a time.|Я вас вижу, но не слышу. Помогите подключить звук по шагам.|What do you see when…?
“Still no sound. I’ve tried a different headset.” Summarise the problem for support without repeating failed advice.|Клиент уже сменил гарнитуру. Опишите неполадку поддержке без повторения бесполезного совета.|So far we’ve tried…
A visitor cannot use the self-service ticket machine. Explain the process and offer a fallback if it fails.|Объясните гостю покупку билета в автомате и предложите запасной вариант.|Use clear steps.
Explain how to use an everyday object without naming it.
talk someone through|объяснить по шагам|I’ll talk you through the setup.
blank screen|пустой экран|All I see is a blank screen.
work around|обойти проблему|We can work around the problem.

Arranging a repair|Опишите, что нужно починить, и договоритесь о визите мастера.|Describe a repair and arrange a visit.
What would you fix yourself and what would you ask someone else to do?|Что вы почините сами, а что поручите мастеру?|It depends on…
“The lock was replaced last week.” Use the passive to describe two completed repairs when the person is unimportant.|С помощью пассивного залога опишите два выполненных ремонта без указания исполнителя.|The window was repaired…
This is Mia from City Repairs. Your washing machine part has arrived. We can come on Wednesday between two and four, or Friday before noon. The part is covered by the guarantee, but there’s a separate call-out fee of twenty pounds. Please confirm by six today.
Which visits are available? What will you pay for?|Когда возможен визит? За что придётся заплатить?|Distinguish the part from the visit.
I’m the repair coordinator. Neither appointment works for you. Suggest a time and check what the price includes.|Оба варианта вам не подходят. Назначьте другое время и уточните стоимость.|Would it be possible to…?
“Access needed while you’re away.” Write to your neighbour to arrange a handover and set a time limit.|Во время вашего отсутствия нужен доступ. Договоритесь с соседом о передаче ключа и времени.|Could you be there from…?
A bike you rented has a broken light. Explain what was checked yesterday and negotiate a replacement today.|У прокатного велосипеда сломан фонарь. Объясните, что проверяли вчера, и договоритесь о замене.|Start from the facts.
Describe three changes made to your home or neighbourhood using the passive.
under guarantee|на гарантии|The machine is still under guarantee.
call-out fee|плата за выезд|The call-out fee is included.
time slot|временное окно|Do you have a later time slot?

Saving the event|Согласуйте решение, когда техника подвела перед мероприятием.|Negotiate a solution when equipment fails before an event.
An hour before your party, the hired speakers stop working. Tell me what you’ve tried.|За час до вечеринки колонки перестали работать. Что вы уже пробовали?|Separate past actions and current results.
“The microphone was tested, but it has stopped working.” Add a condition and a backup plan.|Объедините пассивный залог, результат и условие запасного плана.|If we can’t… we’ll…
The hire shop can replace one speaker straight away, but you’d need to collect it yourself. Delivery would take ninety minutes. They’ve offered to refund half the fee if we keep the smaller set. The venue has a spare microphone but no cables.
What are the trade-offs? What can the venue provide?|Каковы плюсы и минусы вариантов? Что есть на площадке?|Listen for time, money and missing items.
I’m the manager. I can offer a refund but no delivery. Negotiate a workable plan before the guests arrive.|Я могу вернуть деньги, но доставки нет. Договоритесь о решении до прихода гостей.|State your priority.
“Should I delay the start?” Reply to the host with a decision and two instructions.|Ведущий спрашивает, отложить ли начало. Дайте ответ и две инструкции.|Keep it brief.
A rented kitchen has no working oven before a cooking workshop. Explain the issue, negotiate compensation and revise the activity.|Перед мастер-классом сломана духовка. Объясните проблему, обсудите компенсацию и измените занятие.|No prompts.
Write a short incident report and one change that would prevent a repeat.
straight away|сразу же|I’ll call them straight away.
hire|взять напрокат|Can we hire a speaker?
sort out|уладить|We sorted it out before lunch.

A first time for everything|Расскажите об опыте и уточните обстоятельства события.|Share an experience and follow up with specific details.
Tell me about something you tried for the first time this year.|Что вы впервые попробовали в этом году?|I’d always wanted to…
“Have you ever performed on stage? When did you do it?” Ask about an experience and follow up with two past questions.|Спросите об опыте в Present Perfect и уточните детали в Past Simple.|Have you ever…? Where did…?
I’ve never been keen on singing, but last month a friend took me to an open mic night. We were supposed to watch. Then the final act cancelled and my friend signed us up. I forgot the words halfway through, but the audience sang along.
Why did the speaker perform? How did the audience help?|Почему рассказчик выступил? Как помогла публика?|Notice what changed halfway through.
I’m the friend who signed you up. Tell me how you felt and whether you’d do it again.|Я записал вас на выступление. Расскажите о чувствах и решите, повторили бы вы опыт.|At first I felt…
“We need a short story for our newsletter.” Write about a surprising first experience in 60 words.|Напишите для рассылки около 60 слов о неожиданном первом опыте.|Build up to a turning point.
Interview a stranger about a new skill and summarise the story in your own words.|Расспросите незнакомца о новом навыке и перескажите его историю.|Ask before summarising.
List three things you have never done and explain which you would try first.
sign up for|записаться на|I signed up for a class.
halfway through|на середине|We stopped halfway through the film.
sing along|подпевать|Everyone sang along.

How did that feel?|Различайте эмоции и их причины, проявляйте сочувствие.|Describe emotions and respond with empathy.
When did you last feel both nervous and excited?|Когда вы одновременно волновались и радовались?|I remember feeling…
“The delay was frustrating. I felt frustrated.” Describe two events and reactions using -ing and -ed adjectives.|Опишите два события и реакцию на них с прилагательными на -ing и -ed.|It was surprising. I was surprised.
I spent weeks preparing for the race. When the organisers called it off because of the wind, I was really disappointed. Later I found out my brother had planned to surprise me at the finish line. We went for a walk instead, and that cheered me up.
What caused the disappointment? What improved the speaker’s mood?|Что вызвало разочарование? От чего поднялось настроение?|Follow the change in emotion.
I’m a friend who didn’t get a place on a course. Listen, acknowledge how I feel and ask before giving advice.|Я не попал на курс. Выслушайте меня, проявите сочувствие и спросите, нужен ли совет.|That sounds… Would you like…?
“I’m embarrassed about what happened yesterday.” Write a supportive reply that invites your friend to talk.|Друг смущён вчерашним событием. Ответьте с поддержкой и предложите поговорить.|Avoid telling them how to feel.
Someone is excited about a move but worried about leaving friends. Respond naturally to both emotions.|Человек рад переезду, но переживает из-за друзей. Отреагируйте на обе эмоции.|Find your own words.
Describe a film using three pairs of adjectives ending in -ed and -ing.
call off|отменить|They called off the match.
cheer up|подбодрить|Your message cheered me up.
look forward to|ждать с нетерпением|I’m looking forward to seeing you.

Advice without pressure|Дайте тактичный совет и предложите альтернативу.|Give tactful advice and offer an alternative.
What useful advice have you received? Did you follow it?|Какой полезный совет вы получили? Последовали ему?|Someone once suggested…
“You could try a shorter course.” Compare should, could and might want to when offering advice.|Предложите три совета разной степени настойчивости с should, could и might want to.|You might want to ask first.
I’ve been offered a place on a photography course. I love taking pictures, but it runs on Saturdays, when I usually visit my grandparents. There’s an evening group too, although it costs a bit more. I need to decide by tomorrow morning.
What makes the choice difficult? What is the drawback of the evening group?|Что мешает принять решение? Какой недостаток у вечерней группы?|Think about time and cost.
I want to make friends in a new city, but I hate large groups. Find out what I enjoy before suggesting anything.|Я хочу найти друзей в новом городе, но не люблю большие компании. Сначала выясните мои интересы.|What kind of… do you enjoy?
“I appreciate the idea, but it won’t work for me.” Write a reply accepting the refusal and offering another option.|Человек отказался от вашей идеи. Примите отказ и предложите альтернативу.|That makes sense. How about…?
A friend wants to practise English but feels shy speaking. Ask two questions, then suggest a manageable first step.|Друг стесняется говорить по-английски. Задайте два вопроса и предложите посильный первый шаг.|Let them make the decision.
Write a short advice column with one suggestion you deliberately soften.
give it a go|попробовать|Why not give it a go?
be up to someone|зависеть от чьего-то решения|It’s up to you.
worth a try|стоит попробовать|That sounds worth a try.

An unexpected reunion|Поддержите сложный разговор, сочетая рассказ, эмоции и совет.|Combine storytelling, empathy and advice in a delicate conversation.
You meet an old friend after five years. Ask what has changed and share some news.|Встречаете друга спустя пять лет. Спросите, что изменилось, и поделитесь новостями.|Open with a natural greeting.
“I’ve changed jobs twice since we met.” Add a specific event, how you felt and one lesson you learned.|Добавьте конкретное событие, свои эмоции и вывод.|Connect a recent experience with a past detail.
I nearly skipped the reunion. I’d lost touch with most people, and I was worried nobody would remember me. Then I bumped into our old music teacher at the entrance. She remembered a song I wrote at fifteen and asked if I still played.
Why was the speaker worried? What detail made the meeting special?|Почему рассказчик волновался? Какая деталь сделала встречу особенной?|Focus on the specific memory.
I’m that old friend. I’ve stopped playing music and I miss it. Find out why, tell a related story and offer gentle advice.|Я бросил музыку и скучаю по ней. Узнайте причину, расскажите похожую историю и дайте мягкий совет.|Respond to my feelings first.
“It was lovely to catch up. Let’s not wait another five years.” Suggest a specific low-pressure activity.|Предложите конкретную необременительную встречу после долгого перерыва.|Give me an easy way to say yes.
Welcome a nervous newcomer to a hobby club. Share a personal experience and respond to their concern without taking over.|Встретьте робкого новичка в клубе. Поделитесь опытом и ответьте на его опасения, оставив ему слово.|No prompts.
Write a message to someone you haven’t seen in years and explain why you thought of them.
lose touch|потерять связь|We lost touch after school.
bump into|случайно встретить|I bumped into an old friend.
catch up|обменяться новостями|Let’s catch up over lunch.

Asking for a favour|Попросите о помощи, обозначив срок и оставив возможность отказаться.|Ask for help with a clear deadline and room to decline.
When was the last time you asked a colleague for help?|Когда вы в последний раз просили коллегу о помощи?|I needed a hand with…
“Would you mind checking this?” Make one request with mind + -ing and another with could + verb.|Сформулируйте просьбы с mind и герундием, затем с could и глаголом.|Could you take a look?
I can check your slides after lunch, but I won’t have time to read the whole report. If you send the figures by one, I’ll make sure the totals match. Could you ask Dan to look at the introduction instead?
Which part will the speaker check? What needs to happen by one?|Какую часть проверит собеседник? Что нужно сделать к часу?|Identify the task and condition.
I’m busy but might have ten minutes. Ask for a specific favour and adjust your request when I hesitate.|У меня есть десять минут. Попросите о конкретной помощи и измените просьбу, если я сомневаюсь.|Even a quick look would help.
“Can you cover my shift tonight?” Decline politely, explain briefly and offer another time.|Вежливо откажитесь подменить коллегу вечером. Кратко объясните и предложите другое время.|I’m afraid I can’t…
Ask a neighbour to collect a parcel before closing time. Provide a backup if they are unavailable.|Попросите соседа забрать посылку до закрытия и предложите запасной вариант.|Make it easy to decline.
Rewrite three commands as friendly requests.
give someone a hand|помочь|Could you give me a hand?
take a look|взглянуть|I’ll take a look after lunch.
cover a shift|подменить на смене|Can you cover my shift?

A clear update|Кратко сообщите, что готово, что задерживается и что дальше.|Give a concise update on progress, delays and next steps.
Summarise something you’re working on in two sentences.|Опишите в двух предложениях дело, которым сейчас заняты.|I’m working on…
“We’ve already booked the room, but we haven’t printed the tickets yet.” Report progress using already, just and yet.|Расскажите о ходе работы, используя already, just и yet.|We’ve just finished…
The posters have just arrived and the invitations went out last week. We’re still waiting for the final list of guests. Until we have it, we can’t order lunch. Could someone call the organiser this afternoon so we can confirm the numbers tomorrow?
What is finished, what is blocked and what action is needed today?|Что готово, что мешает продолжить и что сделать сегодня?|Group the facts into three parts.
I’m leading a short meeting. Give me a thirty-second update. I’ll interrupt to ask what you need from me.|Дайте отчёт за тридцать секунд. Я прерву вас и спрошу, чем помочь.|The only thing holding us up is…
“Any news? We need a date.” Write three lines with progress, a risk and your next update time.|Напишите три строки о ходе работы, риске и времени следующего сообщения.|I’ll confirm by…
Report on a charity concert when the venue is ready but one performer has dropped out. Propose a next step.|Сообщите о подготовке концерта, если площадка готова, но один артист отказался. Предложите решение.|Keep it under a minute.
Record a thirty-second update, then shorten it to fifteen seconds.
hold up|задерживать|What’s holding us up?
go ahead|состояться|The event will go ahead.
wait for|ждать|We’re waiting for approval.

Agreeing on conditions|Согласуйте сроки и условия, сохранив доброжелательный тон.|Negotiate deadlines and conditions in a friendly tone.
Describe a time when someone asked for more than you could deliver.|Расскажите, когда вас просили сделать больше, чем вы могли.|They asked me to…
“If we start today, we’ll finish on Friday.” Make two realistic offers with if + present and will + verb.|Сформулируйте два реальных предложения в первом условном наклонении.|If you confirm today, I’ll…
We can deliver the tables on Thursday if you confirm the order before four today. The chairs won’t be ready until Friday morning. If you’d rather receive everything together, we can arrange a single delivery on Friday at no extra cost.
What must you do for Thursday delivery? When can everything arrive together?|Что нужно для доставки в четверг? Когда можно получить всё сразу?|Listen for two different options.
I’m your client. I assumed an extra review was included. You can finish by Thursday only if I approve the extra fee today. Reply warmly.|Клиент считает проверку включённой. Ответьте доброжелательно, сохранив условие доплаты сегодня для готовности к четвергу.|We can meet that deadline if…
“Can we have the first draft tomorrow?” Offer a shorter version tomorrow or the full version on Friday.|Предложите краткий вариант завтра или полный в пятницу.|We can either… or…
A friend wants your car all weekend. Negotiate an arrangement that gets it back before your Sunday appointment.|Друг просит машину на выходные. Договоритесь о возврате до вашей воскресной встречи.|Protect your condition.
Explain the same condition in a client email and a casual message to a colleague.
meet a deadline|успеть в срок|We can meet the deadline.
at no extra cost|без доплаты|Delivery is available at no extra cost.
as long as|при условии что|It works as long as you confirm today.

Running a small project|Проведите встречу и закрепите решения письменно.|Lead a short meeting and confirm decisions in writing.
You’re organising a workshop. Give a quick update and ask a teammate for help.|Вы организуете семинар. Дайте краткий отчёт и попросите помощи.|Mention one completed task and one obstacle.
“We haven’t booked the hall yet.” Add a polite request and a condition for meeting the deadline.|Добавьте вежливую просьбу и условие соблюдения срока.|Combine a request with a conditional.
We have twenty people signed up, but the small room only seats sixteen. The larger room is free on Tuesday morning. If we move the session, we’ll have to tell everyone by five today. Alternatively, four people could attend online at the original time.
What is the problem? Compare the two solutions and identify the deadline.|В чём проблема? Сравните решения и назовите крайний срок.|Pay attention to capacity.
I’m the trainer and Tuesday is difficult for me. Chair a meeting, compare options and assign responsibilities.|Я ведущий, вторник мне неудобен. Проведите встречу, сравните варианты и распределите обязанности.|Ask for my constraints first.
“What did we decide?” Send the team a recap with who does what and by when.|Отправьте команде итоги встречи с ответственными и сроками.|Use specific names and dates.
A community class has twice as many sign-ups as expected. Lead a quick discussion and confirm the final plan aloud.|В кружок записалось вдвое больше людей. Проведите обсуждение и устно подведите итог.|No prompts.
Write meeting notes that someone who missed the meeting can act on.
be in charge of|отвечать за|Who is in charge of bookings?
follow up|вернуться к вопросу|I’ll follow up tomorrow.
sum up|подвести итог|Let me sum up our decision.

What makes it worth it?|Аргументируйте предпочтение и приведите убедительный пример.|Support a preference with a convincing example.
Would you spend a free afternoon at a museum or outdoors? Why?|Куда вы отправитесь в свободный день и почему?|What matters most to me is…
“I prefer walking to driving, but I’d rather drive today.” Compare a general preference with a one-off choice.|Сравните обычное предпочтение и выбор сегодня с prefer и would rather.|I’d rather stay in tonight.
I used to buy a cinema ticket every Friday. These days I prefer watching films at home because I can pause them. Still, for a film with a great soundtrack, I’d rather go to the cinema. The sound makes all the difference.
What changed? Which films are an exception and why?|Что изменилось? Для каких фильмов рассказчик делает исключение и почему?|Notice the shift after still.
I think paying for live music is a waste of money. Find out why and persuade me to try one event.|Я считаю концерты пустой тратой денег. Узнайте причину и убедите меня попробовать.|What if we chose…?
“Is the new exhibition worth the price?” Recommend it to one type of visitor and explain who might dislike it.|Кому стоит пойти на выставку, а кому она может не понравиться? Напишите ответ.|It’s worth it if…
Recommend a way to learn a new skill. Give a reason, an example and a limitation.|Посоветуйте способ освоить новый навык. Приведите довод, пример и ограничение.|Organise your argument.
Compare a free activity with a paid one and explain when you would choose each.
be worth it|стоить того|The queue was long but it was worth it.
make a difference|иметь значение|A good seat makes a difference.
it depends on|это зависит от|It depends on your budget.

What did they actually say?|Отделяйте факты от предположений и пересказывайте услышанное.|Separate facts from guesses and report what someone said.
Where do you usually hear local news? How do you check it?|Откуда вы узнаёте местные новости? Как их проверяете?|Before I share anything…
“I am busy” becomes “She said she was busy.” Report two things someone told you yesterday.|Передайте две вчерашние реплики косвенной речью, изменив время и местоимения.|He told me he was…
The library confirmed that it will close for two weeks in May to replace the windows. A neighbour told me the café might close for good, but the manager hasn’t said anything about that. Books can be returned at the town hall during the work.
What is confirmed, what is uncertain and where can books be returned?|Что подтверждено, что неизвестно и куда возвращать книги?|Separate the library’s announcement from the rumour.
I heard the library is closing forever. Correct my misunderstanding politely and explain your source.|Я слышал, библиотека закрывается навсегда. Вежливо поправьте меня и укажите источник.|What I heard was slightly different.
“Everyone says the pool is closing.” Write a careful reply distinguishing a rumour from an official notice.|В ответ на слух о закрытии бассейна отделите неподтверждённое от официального сообщения.|As far as I know…
You have two different accounts of a cancelled class. Ask the teacher for clarification and report the answer to a friend.|Вы услышали две версии отмены урока. Уточните у преподавателя и передайте ответ другу.|Check before reporting.
Summarise a short news item and label one point you still need to verify.
as far as I know|насколько я знаю|As far as I know, it’s open.
for good|навсегда|Has the shop closed for good?
find out|выяснить|I’ll find out tomorrow.

Disagreeing politely|Выразите несогласие и предложите компромисс.|Disagree respectfully and propose a compromise.
What everyday rule would you change? Explain why.|Какое повседневное правило вы бы изменили? Почему?|I’d change the rule about…
“Although it’s cheaper, it takes longer.” Contrast two ideas with although and then with however.|Противопоставьте две идеи с although, затем переформулируйте с however.|It’s cheaper. However, …
I understand why people want a quiet café, but banning laptops all day seems unfair. Lots of students come here to study in the morning when it’s almost empty. Why not keep half the tables laptop-free during the lunch rush instead?
Which rule does the speaker oppose? What compromise is suggested?|Против какого правила выступает говорящий? Какой компромисс предлагает?|Identify when and where the alternative applies.
I want to ban phones at all family meals. Acknowledge my point, explain a concern and suggest an exception.|Я предлагаю запретить телефоны за столом. Признайте мою точку зрения, назовите сомнение и предложите исключение.|I see your point, but…
“No pets in the shared garden. Thoughts?” Write a reply that disagrees without sounding aggressive.|Ответьте без резкости на запрет животных в общем саду.|Could we agree on…?
A club wants to spend its entire budget on one event. Present a counterargument and negotiate a smaller trial.|Клуб хочет потратить весь бюджет на одно мероприятие. Представьте возражение и договоритесь о пробном варианте.|Aim for agreement.
Write a blunt disagreement and then soften it without changing your position.
see your point|понимать вашу позицию|I see your point about noise.
meet halfway|пойти на взаимные уступки|Can we meet halfway?
rule out|исключить вариант|Let’s not rule it out yet.

The neighbourhood debate|Обсудите спорную идею, проверьте факты и защитите позицию.|Check facts and defend a view in a group discussion.
Your town can build a playground or a garden. Which would you choose and why?|Что вы выберете для города — площадку или сад? Почему?|Consider who will benefit.
“Residents said they wanted more trees.” Add a contrasting opinion and a personal preference.|Добавьте к косвенной речи противоположное мнение и собственное предпочтение.|Use a linking phrase.
The council has agreed to fund new benches and trees in the square. Some shop owners say the Saturday market will have to move, but that hasn’t been decided. Residents can comment until Thursday. The final design will be shown next month.
What is funded? What is still uncertain? When can residents respond?|Что профинансировано, что под вопросом и до какого дня принимают отзывы?|Distinguish a decision from a concern.
I own a market stall and fear losing customers. Ask me a question, recognise my concern and defend your proposal.|Я боюсь потерять клиентов на рынке. Задайте вопрос, признайте моё опасение и защитите предложение.|Look for common ground.
“Please submit a public comment.” State your position in four sentences, including one concession.|Напишите общественный отзыв в четырёх предложениях, признав один довод другой стороны.|Make the concession specific.
Debate a plan to turn a car park into a sports court. Summarise both sides fairly and recommend a next step.|Обсудите замену парковки спортплощадкой. Объективно изложите позиции и предложите следующий шаг.|No prompts.
Record a one-minute argument, then argue for the opposite view.
raise a concern|высказать опасение|Residents raised a concern about parking.
common ground|точки соприкосновения|We found some common ground.
have a say|иметь право голоса|Everyone should have a say.

Decisions under uncertainty|Обсудите вероятные сценарии и составьте запасной план.|Weigh likely outcomes and make a backup plan.
What decision are you putting off? Describe two possible outcomes.|Какое решение вы откладываете? Опишите два возможных исхода.|I haven’t decided whether…
“It might rain. If it does, we’ll move inside.” Use may, might and will to show different degrees of certainty.|Опишите разные степени уверенности с may, might и will.|We might need to…
The forecast for our open-air film night is still uncertain. We’ll decide by three whether to move indoors. If it’s windy but dry, we’ll stay outside and use the smaller screen. If it rains, only the first fifty ticket holders will fit in the hall.
What happens in each weather scenario? When will the decision be made?|Что произойдёт при разной погоде? Когда примут решение?|Separate wind from rain.
I want to sell more tickets now. Explain the risk and agree on a fair way to manage limited space.|Я хочу продать больше билетов. Объясните риск и договоритесь, как распределить места.|What happens if…?
“Is tonight definitely going ahead?” Give an honest update without making a promise you cannot keep.|Сообщите, состоится ли вечер, не давая невыполнимых обещаний.|We’ll know for sure by…
Your volunteer team may be short of people tomorrow. Explain the risk, a trigger for action and your backup plan.|Завтра может не хватить волонтёров. Объясните риск, момент принятия решения и запасной план.|Give a clear sequence.
Write three possible outcomes for a weekend plan and one action for each.
backup plan|запасной план|We need a backup plan.
for sure|наверняка|We’ll know for sure tomorrow.
in case|на случай если|Bring a jacket in case it gets cold.

What if you could start again?|Обсудите гипотетический выбор и его последствия.|Explore a hypothetical choice and its consequences.
If you had a completely free afternoon, what would you do first?|Если бы у вас был свободный день, с чего бы вы начали?|I’d probably…
“If I lived closer, I’d walk to work.” Use if + past and would to imagine two changes to your routine.|С помощью второго условного наклонения представьте два изменения распорядка.|If I had more time, I would…
If I could take a year off, I wouldn’t spend the whole time travelling. I’d rent a small place by the sea and learn how to build boats. I’d miss my friends, though, so I’d invite them to stay whenever they could.
What would the speaker learn? How would they deal with the downside?|Чему хотел бы научиться рассказчик? Как справился бы с недостатком такого выбора?|Listen for the contrast after though.
We have an imaginary budget to improve our street. I want a mural. Ask why and suggest another use for the money.|У нас воображаемый бюджет на улицу. Я хочу роспись стены. Узнайте почему и предложите другой вариант.|If we spent it on… we could…
“Would you move abroad for a year?” Reply with a condition, a benefit and a concern.|Ответьте на предложение переехать на год, указав условие, преимущество и опасение.|I’d consider it if…
You could change one rule at your school or workplace. Explain three consequences, including an unexpected one.|Вы можете изменить одно правило на учёбе или работе. Опишите три последствия, включая неожиданное.|Think beyond the obvious.
Describe two possible lives in different cities and say which you would choose.
take time off|взять отпуск или отгул|I’d take a month off.
the downside|обратная сторона|The downside is the long journey.
make the most of|использовать по максимуму|I’d make the most of the opportunity.

Speaking without a script|Подготовьте короткое выступление и ответьте на неожиданный вопрос.|Give a short talk and handle an unexpected question.
Explain a hobby to someone who has never tried it. You have thirty seconds.|За тридцать секунд объясните своё увлечение новичку.|Start with why you like it.
“It’s a tool that helps me focus.” Describe a person, a place and an object with who, where and that.|Опишите человека, место и предмет с придаточными на who, where и that.|It’s a place where…
When I joined the speaking club, I wrote down every word. The first time someone interrupted me, I lost my place. Now I only write three key ideas on a card. It helps me look at the audience and respond to questions without panicking.
What went wrong in the first talk? Why does the new method help?|Что пошло не так в первый раз? Чем помогает новый метод?|Notice the change in preparation.
Give me a one-minute talk on a useful habit. I’ll interrupt and ask for an example. Return to your main point smoothly.|Расскажите за минуту о полезной привычке. Я попрошу пример. Плавно вернитесь к главной мысли.|To get back to my point…
“Could you send a summary for people who missed the talk?” Write a headline and three key points.|Напишите заголовок и три ключевых тезиса для тех, кто пропустил выступление.|Keep one idea per line.
Explain a familiar process without using its usual name. Answer two follow-up questions without reading.|Без привычного названия объясните знакомый процесс и без чтения ответьте на два вопроса.|Use your own examples.
Record the same talk twice. Replace a vague expression with a concrete example in the second version.
lose my place|сбиться при чтении или выступлении|I lost my place when the door opened.
in other words|другими словами|In other words, we need more time.
get back to the point|вернуться к сути|Let’s get back to the point.

Your idea, your voice|Итоговая практика. Защитите идею, учтите неожиданное условие и подведите итог.|Present an idea, handle a surprise and summarise the outcome.
Pitch a small project that would improve your daily life. Explain who it would help and why.|Представьте проект для улучшения повседневной жизни. Кому он поможет и почему?|Choose a project you care about.
Contrast a realistic plan with a dream version. Use a first and a second conditional, then give an example from your past.|Сравните реальный и идеальный планы в первом и втором условных наклонениях. Приведите пример из прошлого.|Think about real versus imaginary resources.
We like the idea of a weekly language exchange. We can offer a room twice a month at no cost, but only on weekday evenings. We’ll need a volunteer to open up, and after six weeks we’ll review attendance before making a longer commitment.
Which parts of the proposal changed? What will determine whether the project continues?|Что изменилось в предложении? От чего зависит продолжение проекта?|Listen for limits, responsibilities and the review date.
I’m a sceptical organiser. Present your revised plan and respond to two objections. Halfway through, I’ll cut the available time in half.|Я скептически настроен. Представьте план и ответьте на два возражения. Внезапно время сократится вдвое.|Keep the main goal in mind.
“What exactly did we agree on?” Write a clear recap including a condition, two actions and a date for review.|Письменно зафиксируйте условие, два действия и дату проверки.|Summarise in your own words.
Without notes, tell a two-minute story about a challenge, defend a decision and explain what you would do differently. Answer an unexpected question.|Без записей расскажите за две минуты о трудности, защитите решение и объясните, что изменили бы. Ответьте на неожиданный вопрос.|No prompts.
Compare this recording with your first introduction. Choose two goals and a way to demonstrate each next month.
make a commitment|взять обязательство|We’re ready to make a commitment.
take into account|учесть|We took the feedback into account.
look back on|вспоминать, оглядываться на|Looking back on the year, I’m proud of my progress.`.split('\n\n').map(block=>{
 const rows=block.split('\n').map(row=>row.split('|'))
 const [title,goal,goalEN]=rows[0]
 const tasks=[1,2,4,5,6,7].map(row=>{
  const [ask,ru,hint]=rows[row]
  return {ask,ru,hint,audio:row===4?rows[3][0]:''}
 })
 const words=rows.slice(9).map(([term,meaning,example])=>({term,meaning,example}))
 return {title,goal,goalEN,homework:rows[8][0],tasks,words,sample:true}
})
const courseSize=seed.length+practiceB1.length
// Indexed by the original B1 unit number. Each row pairs a rule and example with a local practice question.
const grammarB1=`Present Perfect · for / since|Если знакомство продолжается, используйте have known. For отвечает на вопрос «как долго?», since — «с какого момента?».|For a friendship that continues today, use have known. For tells us how long. Since tells us when it began.|I’ve known Mia for two years. I’ve known Ben since May.|I’ve lived here ___ 2020.|for|since|1
Present Continuous|Для конкретной договорённости на будущее используйте am, is или are и глагол с окончанием -ing.|Use am, is or are and a verb ending in -ing for a future arrangement.|I’m having lunch with Sam tomorrow.|We ___ meeting at six.|are|have|0
Past Continuous / Past Simple|Фон передайте через was или were + глагол с -ing. Для события, которое прервало действие, используйте Past Simple.|Use was or were + a verb ending in -ing for the background. Use Past Simple for the interruption.|I was reading when the phone rang.|I ___ walking when I heard a noise.|did|was|1
Past Continuous / Past Simple|Начните с того, что происходило в тот момент. Затем добавьте неожиданное событие в Past Simple.|Set the scene with an action in progress. Add the unexpected event in Past Simple.|We were driving home when a tyre burst.|We were waiting when the bus ___.|arrived|arrives|0
Present Simple / Continuous|Обычное действие описывайте в Present Simple, временное изменение — в Present Continuous.|Use Present Simple for routines and Present Continuous for temporary changes.|I usually walk, but this week I’m driving.|She usually ___ at home.|eats|is eating|0
How much / How many|How much употребляйте с неисчисляемыми существительными. How many — с тем, что можно посчитать поштучно.|Use how much with uncountable nouns and how many with things you can count.|How much milk? How many eggs?|How ___ flour do we need?|many|much|1
Have to / Mustn’t|Have to выражает обязанность. Don’t have to оставляет выбор. Mustn’t означает запрет.|Have to means something is necessary. Don’t have to means it’s optional. Mustn’t means it’s forbidden.|You don’t have to stay. You mustn’t smoke here.|Entry is free. You ___ pay.|don’t have to|mustn’t|0
A little / A few|A little означает немного вещества, a few — несколько отдельных предметов.|Use a little for a small amount and a few for a small number of things.|We have a little bread and a few eggs.|Please bring a ___ apples.|little|few|1
Past / Across / Through|Past означает «мимо», across — «через, на другую сторону», through — «сквозь, через внутреннее пространство».|Go past a landmark, across a road or through an enclosed space.|Walk past the café and through the gate.|Walk ___ the tunnel to the exit inside it.|through|across|0
Comparatives / Superlatives|Для сравнения двух вариантов используйте -er или more и than. Для выделения одного из группы — the и -est или most.|Compare two options with -er or more and than. Pick one from a group with the and -est or most.|The train is faster than the bus. The plane is the fastest.|A taxi is ___ than a bus.|more expensive|most expensive|0
Indirect questions|Внутри вежливого вопроса ставьте подлежащее перед глаголом, как в утверждении.|Inside a polite question, put the subject before the verb, as in a statement.|Where is the lift? → Could you tell me where the lift is?|Do you know where ___?|is the station|the station is|1
Indirect questions|После Could you tell me сохраните прямой порядок слов. Для сравнения добавьте nearer или faster.|Keep statement word order after Could you tell me. Use nearer or faster to compare options.|Could you tell me which bus is faster?|Do you know how far ___?|it is|is it|0
Past Simple / Present Perfect|При точной дате в прошлом используйте Past Simple. Для важного сейчас результата — have или has и третью форму глагола.|Use Past Simple for a finished past time. Use have or has and the past participle for a current result.|I ordered it yesterday. It hasn’t arrived yet.|I ___ the parcel last Tuesday.|have sent|sent|1
If / Unless|If задаёт условие, unless означает «если не». После условия можно дать прямую инструкцию.|If introduces a condition. Unless means if not. Follow the condition with an instruction.|Unless the light is green, wait.|Don’t open the door ___ the train has stopped.|unless|if|0
Past Simple Passive|Когда важен результат работы, начните с предмета. Добавьте was или were и третью форму глагола.|Start with the thing affected. Add was or were and the past participle.|The door was fixed yesterday.|Both windows ___ replaced last week.|was|were|1
Passive / Present Perfect|Для завершённого ремонта используйте was или were с третьей формой. Текущую проблему передайте через has или have и третью форму.|Use the past passive for the repair. Describe the current problem with has or have and the past participle.|It was repaired, but it has stopped working again.|The cable ___ replaced yesterday.|was|has|0
Have you ever…?|Спросите об опыте через Have you ever и третью форму глагола. Для деталей конкретного случая переходите к Past Simple.|Ask about experience with Have you ever and the past participle. Ask about a specific occasion in Past Simple.|Have you ever flown? When did you fly?|Have you ever ___ on stage?|sang|sung|1
Adjectives · -ed / -ing|Окончание -ing описывает то, что вызывает эмоцию. Окончание -ed описывает чувство.|Use -ing for what causes a feeling and -ed for how someone feels.|The film was boring. We felt bored.|The news surprised me. I felt ___.|surprised|surprising|0
Should / Could|Should даёт прямой совет. Could и might want to мягко предлагают вариант. Дальше ставьте глагол в начальной форме.|Should gives direct advice. Could and might want to suggest an option more gently. Follow them with the base verb.|You could ask a friend. You might want to call first.|You should ___ a break.|to take|take|1
Present Perfect · since|После since укажите начало периода. Если это событие в прошлом, передайте его в Past Simple.|After since, name the starting point. Use Past Simple if that point is a past event.|I’ve moved twice since I left school.|We’ve been friends since we ___.|met|meet|0
Would you mind…?|После Would you mind используйте глагол с окончанием -ing. После Could you — начальную форму.|Use a verb ending in -ing after Would you mind. Use the base form after Could you.|Would you mind waiting? Could you wait?|Would you mind ___ the door?|close|closing|1
Already / Just / Yet|Already означает «уже», just — «только что». Ставьте их после have или has. Yet обычно стоит в конце вопроса или отрицания.|Put already or just after have or has. Put yet at the end of a question or negative statement.|I’ve just arrived. Have you started yet?|We haven’t sent the tickets ___.|yet|just|0
First Conditional|Для реального условия в будущем используйте if и Present Simple. В результате поставьте will и начальную форму глагола.|For a real future possibility, use if and Present Simple. Give the result with will and the base verb.|If you call today, I’ll book the room.|If she ___ soon, we’ll start on time.|will arrive|arrives|1
Requests / First Conditional|Сформулируйте просьбу через Could you. Для возможного результата используйте if с Present Simple и will.|Make a request with Could you. Give a possible result with if, Present Simple and will.|Could you reply today? If you do, we’ll finish on time.|If you confirm now, I ___ reserve the hall.|will|would|0
Prefer / Would rather|Общую привычку передайте через prefer doing X to doing Y. Для выбора сейчас используйте would rather и глагол без to.|Use prefer doing X to doing Y for a general preference. Use would rather with the base verb for a choice now.|I prefer walking to driving. Today I’d rather drive.|I’d rather ___ at home tonight.|staying|stay|1
Reported speech|Передавая прошлую реплику после said, измените местоимение и при необходимости сдвиньте время в прошлое.|When reporting past speech after said, change the pronoun and shift the tense back when needed.|“I’m tired.” → He said he was tired.|“I was busy.” → She said she ___ been busy.|had|has|0
Although / However|Although вводит часть сложного предложения. С however можно начать новое предложение и поставить запятую.|Although introduces a dependent clause. However can introduce a new sentence followed by a comma.|Although it was late, we stayed. It was late. However, we stayed.|___ it was raining, we went out.|However|Although|1
Opinions / Contrast|Передайте чужое мнение через said и добавьте другой взгляд с помощью but или however.|Report another view with said. Add a contrasting opinion with but or however.|They said they wanted a park, but I’d prefer a library.|They ___ me they wanted a park.|told|said|0
May / Might / Will|May и might выражают возможность. Will часто передаёт уверенный прогноз или принятое решение.|May and might express possibility. Will often expresses a confident prediction or decision.|It might rain. If it does, we’ll stay inside.|It might ___ later.|rains|rain|1
Second Conditional|Для воображаемой ситуации используйте if и Past Simple. В результате поставьте would и начальную форму глагола.|For an imagined situation, use if and Past Simple. Give the result with would and the base verb.|If I had more time, I’d learn to cook.|If I lived closer, I ___ cycle to work.|would|will|0
Who / Where / That|Who относится к человеку, where вводит описание места, that может описывать предмет.|Use who for a person, where to describe a place and that to identify a thing.|She’s the person who helped me. This is where we met.|It’s a place ___ we can relax.|who|where|1
First / Second Conditional|Реальный план передавайте через if + настоящее время и will. Для воображаемой ситуации используйте if + прошедшее время и would.|Use if with present tense and will for a real plan. Use if with past tense and would for an imagined situation.|If I save enough, I’ll travel. If I were rich, I’d travel more.|If I had a million dollars, I ___ travel the world.|would|will|0`.split('\n').map(row=>row.split('|'))
// Vocabulary theme, grammar gap, collocation gap, word order, translation and model answer.
const practiceRows=`Знакомства и дружба|We’ve been friends [for] six months.|We’ve had a lot in [common] since we met.|I have known Sam since school.|Мы знакомы уже три года.|We have known each other for three years.
Встречи и перенос планов|I [am] meeting Jo at six tomorrow.|I’m running [late] for our meeting.|We are moving the meeting to Friday.|Мы встречаемся завтра.|We are meeting tomorrow.
Неожиданные истории|We [were] walking when we spotted a dog.|I was on my [way] home when I saw Sam.|I was cycling when the rain started.|Я читал, когда позвонила Анна.|I was reading when Anna called.
Поездка на выходные|I [was] buying tickets when the train left.|We were boarding when Jo arrived just in [time].|We were travelling when the storm started.|Мы ждали, когда приехал автобус.|We were waiting when the bus arrived.
Распорядок дня|I usually [walk] to work. (walk)|I’m getting [ready] for work at the moment.|She usually takes the bus to work.|На этой неделе я работаю дома.|I am working from home this week.
Продукты и порции|How [many] eggs are left?|How much milk is left? We’re running [out] of it.|How much rice do we need?|Сколько морковок нам нужно?|How many carrots do we need?
Обязанности и планы|You [have] to book a time slot.|We mustn’t put [off] the meeting again.|You do not have to stay late.|Нам нужно перенести встречу.|We have to move the meeting.
Гости за столом|We have a [few] spare chairs.|A few guests can sleep in the spare [room].|We have a little coffee left.|У нас есть несколько яблок.|We have a few apples.
Маршруты по городу|Walk [through] the tunnel to reach the park.|Go past the bank. The café is on your [right].|Walk across the bridge and turn left.|Пройдите мимо банка.|Walk past the bank.
Транспорт и билеты|The train is [faster] than the bus. (fast)|It’s cheaper if you change [trains] in York.|This is the cheapest ticket available.|Автобус дешевле поезда.|The bus is cheaper than the train.
Заселение в отель|Do you know where the lift [is]?|Could you tell me if there is an extra [charge]?|Could you tell me when breakfast starts?|Вы знаете, где мой номер?|Do you know where my room is?
Пересадки и задержки|Do you know when the next bus [leaves]? (leave)|Can you tell me if this ticket is valid [on] the next train?|Do you know which train is faster?|Вы знаете, где остановка?|Do you know where the stop is?
Заказы и возвраты|My order [has] not arrived yet.|I sent it [back] yesterday. I haven’t had a refund yet.|I ordered it yesterday but it has not arrived.|Я ещё не получил заказ.|I have not received my order yet.
Помощь с техникой|Don’t restart it [unless] I say so.|If the screen goes [blank], press a key.|If the light flashes press this button.|Если экран погаснет, позвоните мне.|If the screen goes blank call me.
Заявка на ремонт|The lock [was] fixed on Friday.|The screen was replaced under [guarantee].|The windows were replaced last week.|Дверь починили вчера.|The door was repaired yesterday.
Технические проблемы на мероприятии|The speakers [were] tested this morning.|The problem was sorted [out] straight away.|The microphone was repaired but it has failed again.|Кабель заменили вчера.|The cable was replaced yesterday.
Первый опыт и увлечения|Have you ever [sung] on stage? (sing)|Have you ever signed [up] for a dance class?|When did you join the choir?|Вы когда-нибудь выступали на сцене?|Have you ever performed on stage?
Чувства и реакции|I felt [excited] about the trip. (excite)|I was disappointed when they called [off] the concert.|The delay was frustrating for everyone.|Я был удивлён.|I was surprised.
Советы и поддержка|You could [try] a new hobby. (try)|You should give it a [go].|You might want to ask a friend.|Тебе стоит сделать перерыв.|You should take a break.
Встреча старых друзей|We’ve been friends [since] we met at school.|We’ve lost [touch] since she moved.|I have changed jobs twice since we met.|Я не видел его с мая.|I have not seen him since May.
Вежливые просьбы|Would you mind [checking] the report? (check)|Could you give me a [hand] with this box?|Would you mind covering my shift?|Не могли бы вы взглянуть?|Could you take a look?
Ход совместной работы|We haven’t finished [yet].|We’ve just decided to go [ahead] with the plan.|We have already booked the meeting room.|Мы ещё не отправили билеты.|We have not sent the tickets yet.
Сроки и условия|If she [calls] today, we’ll agree a date. (call)|If we start now, we’ll meet the [deadline].|If you confirm today we will start tomorrow.|Если мы начнём сегодня, мы закончим в пятницу.|If we start today we will finish on Friday.
Работа над проектом|Could you [send] the notes today? (send)|If you share the notes, I’ll sum [up] the key points.|Could you follow up with the client?|Если ты позвонишь, я забронирую зал.|If you call I will book the hall.
Предпочтения и выбор|I’d rather [stay] at home tonight. (stay)|I prefer walking. It makes a [difference] to my mood.|I prefer cycling to driving.|Сегодня я бы предпочёл поехать на машине.|I would rather drive today.
Передача чужих слов|She told me she [was] busy that day. (be)|He said he had moved away for [good].|She said she wanted to find out more.|Он сказал, что устал.|He said he was tired.
Вежливое несогласие|[Although] the plan is cheap, I disagree.|Although I see your [point], I have a concern.|It is expensive but we can meet halfway.|Хотя было поздно, мы остались.|Although it was late we stayed.
Обсуждение жизни района|They [told] me they wanted a park. (tell)|Residents said they wanted to have a [say].|They said they had found common ground.|Она сказала, что хочет больше деревьев.|She said she wanted more trees.
Вероятность и запасной план|It might [rain] this afternoon. (rain)|Keep a backup [plan] in case it rains.|I will bring an umbrella just in case.|Нам может понадобиться помощь.|We might need help.
Мечты и возможности|If I [had] time, I would travel. (have)|If I could, I’d take time [off] work.|If I lived closer I would walk to work.|Если бы у меня было время, я бы путешествовал.|If I had time I would travel.
Выступление без подготовки|This is the place [where] I practise.|It’s a trick that helps me get back to the [point].|She is the person who helped me prepare.|Это место, где мы встретились.|This is the place where we met.
Идеи и планы на будущее|If I had more money, I [would] start a company.|If we make a [commitment], we’ll finish the project.|If I were free I would join your team.|Если у меня будет время, я помогу.|If I have time I will help.`.split('\n').map(r=>r.split('|'))
function studyBlock(grammarRow,row,lexisEN){
 const [grammar,rule,ruleEN,example,question,a,b,key]=grammarRow
 const [lexis,gap,lex,order,translation,answer]=row
 const fill=(kind,text)=>({kind,prompt:text.replace(/\[.*?\]/,'___'),answers:[text.match(/\[(.*?)\]/)[1]]})
 return {plan:{grammar,lexis,lexisEN,rule,ruleEN,example},exercises:[
  {kind:'choice',prompt:question,options:[a,b],answers:[[a,b][Number(key)]]},
  fill('gap',gap),fill('lex',lex),
  {kind:'order',prompt:order.replace(/[.!?]$/,'').split(' ').reverse().join(' / '),answers:[order]},
  {kind:'translate',prompt:translation,answers:[answer]}
 ]}
}
function prepareB1(l){
 if(!l.sample||!grammarB1[l.unit-1]||l.plan)return false
 Object.assign(l,studyBlock(grammarB1[l.unit-1],practiceRows[l.unit-1],l.title))
 return true
}
function samples(){
 return [...starterLessons(),...practiceB1.map(x=>lesson(structuredClone(x)))].map((l,i)=>{
  l.unit=i+1;prepareB1(l);expandPractice(l,i+1);moveLexical(l);return l
 })
}
function demoLesson(){
 const plan=studyBlock(['Some / any','В утверждении и вежливой просьбе обычно используйте some. Для нейтрального вопроса о наличии и для отрицания подойдёт any.','Use some in statements and polite requests. Use any in neutral questions about availability and in negative sentences.','Could I have some tea? We don’t have any milk.','We don’t have ___ orange juice.','some','any','1'],
  ['Заказ в кафе','We have [some] fresh bread.','Could I have some tea and a [slice] of cake?','Do you have any apple juice?','У нас нет молока.','We do not have any milk.'],'Ordering at a café')
 const steps=[
  ['You’re at a café. Ask if there is any tea.','Вы в кафе. Спросите, есть ли чай.','Do you have any…?'],
  ['Order something with some, then ask about another item with any.','Закажите что-нибудь с some и спросите о наличии другого продукта с any.','Could I have some…? Do you have any…?'],
  ['What can you order and what is sold out? Use some and any.','Что есть в наличии и что закончилось? Используйте some и any.','We have some… We don’t have any…','We have some fresh bread and some apple juice. We don’t have any orange juice left. Would you like some tea instead?'],
  ['I’m your waiter. We don’t have any tea today. What else would you like?','Я официант. Чай закончился. Закажите что-нибудь другое.','Could I have some juice instead?'],
  ['“We have some cake but no coffee.” Write a reply asking for a slice and checking if there is any tea.','Закажите кусочек торта и спросите, есть ли чай.','Could I have some cake?'],
  ['In a new café, check what is available and place your order. Use some and any.','В новом кафе узнайте, что есть в наличии, и сделайте заказ с some и any.','Try it yourself.']]
 const demo=lesson({...plan,title:'At the café',level:'B1',goal:'Закажите еду и уточните, что есть в наличии.',goalEN:'Order food and check availability.',homework:'',
  tasks:steps.map(([ask,ru,hint,audio=''])=>({ask,ru,hint,audio})),
  words:[{term:'a slice of',meaning:'кусочек',example:'Could I have a slice of cake?'},{term:'instead',meaning:'вместо этого',example:'Could I have some juice instead?'}]},'demo')
 moveLexical(demo)
 return demo
}
function extendB1(c){
 if(!offersB1(c))return
 for(const l of c.lessons){
  const index=seed.findIndex(s=>s[0]===l.title)
  if(l.sample&&index>=0)l.unit=index+1
 }
 const present=new Set(c.lessons.filter(l=>l.kind==='course').map(l=>l.title))
 const units=new Set(c.lessons.filter(l=>l.sample).map(l=>l.unit))
 const missing=samples().filter(l=>!present.has(l.title)&&!units.has(l.unit))
 c.lessons.push(...missing)
 c.syllabusVersion=1
}
// The first version gave every course the English samples and the American locale, whatever the language.
function repairLanguage(c){
 const known=languageChoices.find(([name,,ru])=>[name,ru].some(x=>x.toLowerCase()===c.language.toLowerCase()))
 let changed=false
 if(known&&c.language!==known[0]){c.language=known[0];changed=true}
 if(c.language==='English')return changed
 const locale=known?.[1]||languageLocale(c.language)
 if(locale&&c.locale==='en-US'){c.locale=locale;changed=true}
 const used=l=>l.done||l.draft||l.hw||l.writing||l.drills?.length||l.chat.some(m=>m.role==='me')||
  [l.practice?.items,l.activityWork].some(x=>Object.keys(x||{}).length)||Object.values(l.stageWork||{}).some(x=>x?.draft)
 const wrong=c.lessons.filter(l=>l.sample&&!used(l))
 if(!wrong.length)return changed
 const terms=new Set(wrong.flatMap(l=>l.words.map(w=>w.term)))
 c.lessons=c.lessons.filter(l=>!wrong.includes(l))
 c.words=c.words.filter(w=>w.hits||!terms.has(w.term))
 if(!c.lessons.some(l=>l.id===c.current))delete c.current
 return true
}
function migrateProfiles(s){
 let changed=false
 const ids=new Map()
 for(const c of s.courses){
  if(!c.learnerId){
   c.learnerId=ids.get(c.name)||id()
   changed=true
  }
  ids.set(c.name,c.learnerId)
  if(repairLanguage(c))changed=true
  for(const l of c.lessons){
   if(l.contentVersion===2)continue
   if(l.sample&&!l.unit){
    const n=[...seed.map(a=>a[0]),...practiceB1.map(a=>a.title)].indexOf(l.title)
    if(n>=0){l.unit=n+1;changed=true}
   }
   if(prepareB1(l))changed=true
   if(l.kind==='course'||l.kind==='extra'){
    if(l.sample && l.unit && extraPractice[l.unit-1]){
     if(expandPractice(l,l.unit))changed=true
    }else if(expandSavedLesson(l,c))changed=true
    if(moveLexical(l,s.ui))changed=true
   }
   if(l.title!==seed[0][0]||!l.sample)continue
   // Update only the original role-play lines, leaving drafts and transcripts intact.
   for(const item of [...l.tasks,l,...Object.values(l.stageWork||{})]){
    for(const field of ['ask','question','ru']){
     if(typeof item[field]!=='string')continue
     const original=item[field]
     item[field]=original.replace('Hey, I’m Sam. How do you know Alex?', 'Hey, nice to meet you! How do you know Alex?')
      .replace('Сэм спрашивает, откуда вы знаете Алекса.', 'Вас спрашивают, откуда вы знаете Алекса.')
      .replace('I’m Sam. I’ve just moved here','I’ve just moved here').replace('Я Сэм, недавно переехал сюда.', 'Я здесь недавно.')
     if(item[field]!==original)changed=true
    }
   }
  }
  if(c.syllabusVersion||c.language!=='English'||(c.baseLanguage||'Russian')!=='Russian')continue
  const existing=c.lessons.filter(l=>l.kind==='course')
  const intact=existing.length===seed.length&&existing.every((l,i)=>l.sample&&l.title===seed[i][0])
  if(intact){
   existing.forEach((l,i)=>l.unit=i+1)
   extendB1(c)
   c.lessons.forEach(l=>{if(l.contentVersion===2)return;prepareB1(l);expandPractice(l,l.unit);moveLexical(l,s.ui)})
  }
  c.syllabusVersion=1
  changed=true
 }
 // The level belongs to the programme: a lesson without one keeps the level it was studied at.
 for(const c of s.courses)for(const l of c.lessons)if(!l.level&&c.level&&['course','extra'].includes(l.kind)){l.level=l.sample?'B1':c.level;changed=true}
 return changed
}



const extraPractice=`How long [have] you known Eva?~did|I’ve lived here [since] June.|We met at work and hit it [off].|How long have you known her?|Я знаю её с детства.|I met Maya in college. We’ve been friends for six years, and we still meet for lunch every Friday.
We [are meeting] at noon tomorrow.~meet yesterday|I can’t [make] it on Friday.|Let’s move the meeting [back] an hour.|Are you free on Sunday?|Мы встречаемся в шесть завтра.|The dentist moved my appointment to Thursday. I’m seeing her at four, so I can meet you after five.
I [was cooking] when the lights went out.~cooked every day|We were waiting when the bus [arrived].|On my [way] home I found a wallet.|What happened next to you?|Я шёл домой, когда начался дождь.|I was reading on the train when someone dropped a suitcase. We helped pick up the clothes before the doors closed.
We [were waiting] when the announcement came.~wait every day|I was about to leave [when] Jo called.|We got there just in [time].|Where were you going then?|Мы ждали, когда начался дождь.|We were walking to the station when the rain started. Luckily we found a café and waited there for the next train.
She [usually takes] the bus.~is usually taking|This week I’m [working] from home.|I get [ready] before breakfast.|What are you doing differently today?|Обычно я встаю в семь.|I normally swim before work. This week the pool is closed, so I’m going for a walk each morning.
How [much] sugar should we add?~many|There are a [few] eggs left.|We’ve run [out] of butter.|How many guests are coming tonight?|У нас осталось немного риса.|We have enough rice for four, but six people are coming. Please buy another bag and a few lemons.
You [have to] wear a badge here.~must to|You don’t [have] to stay late.|Can we put [off] the meeting?|Do we have to book today?|Тебе не обязательно приходить рано.|Everyone has to book a desk on Monday. You don’t have to book on Friday, when the office is quiet.
There are [a few] chairs in the kitchen.~a little|We have [a little] tea left.|Please put the bags in the spare [room].|How much coffee is left?|У нас есть несколько лишних стульев.|Two guests are staying overnight. There’s a spare room with one bed and a sofa, and a little milk in the fridge.
Walk [across] the bridge.~through the bridge|The library is [opposite] the bank.|The shop is on your [left].|How do I get to the square?|Поверните направо после моста.|Walk past the library and turn right at the bank. The museum is opposite the square, beside a café.
The bus is [cheaper] than the train.~more cheap|This is the [fastest] route. (fast)|We need to change [trains] at Oxford.|Which ticket is the cheapest?|Этот поезд быстрее автобуса.|The express takes an hour. The local train takes two hours and is cheaper, but you have to change once.
Could you tell me where the stairs [are]?~are the stairs|Do you know when breakfast [starts]?|Is there an extra [charge] for parking?|Could you tell me where the lift is?|Вы знаете, где находится ресторан?|Breakfast starts at seven. The restaurant is on the ground floor, and the lift is beside reception.
Do you know when the train [arrives]?~does the train arrive|Is this ticket valid [on] the express?|Which platform does it [leave] from?|Could you tell me where to change?|Вы знаете, когда отправляется автобус?|The next bus leaves from stop twelve at ten thirty. Your ticket is valid on it, but you’ll need to change in town.
I [haven’t received] my parcel yet.~didn’t receive yesterday|I sent the damaged shirt [back].|Could I have a [refund] please?|Has my order arrived yet?|Я ещё не получил деньги обратно.|Your return arrived yesterday. We’ve already sent your refund, but your bank may take a few days to process it.
If the screen [goes] blank, call me.~will go|Don’t close the app [unless] I ask.|Press the green [button] once.|What happens when you restart it?|Если экран зависнет, подождите минуту.|If the screen freezes, wait a minute. Don’t restart the computer unless the support team asks you to.
The door [was repaired] yesterday.~was repair|The washing machine was repaired under [guarantee].|The heating was fixed [on] Monday.|When was the lock replaced?|Окна починили вчера.|The broken window was repaired on Tuesday. The front door was checked too, but the lock needs a new key.
The cables [were checked] this morning.~were check|The issue was sorted [out] quickly.|We need a spare [microphone] for the talk.|Was the sound tested before the event?|Микрофон заменили перед встречей.|The sound was tested at nine. One microphone was replaced, and the spare cable was left beside the speakers.
Have you ever [tried] climbing?~try|I’ve never [sung] in a choir.|I signed [up] for pottery last month.|When did you first try it?|Вы когда-нибудь играли на сцене?|I’ve tried several hobbies, but I’ve never acted on stage. I joined a choir last year and loved the first concert.
The film was [boring] and I felt bored.~bored and I felt boring|I was [surprised] by the news.|We were disappointed when they called [off] the show.|What made you feel excited?|Мы были разочарованы результатом.|We were excited about the concert, but it was cancelled. My sister was disappointed, and I felt frustrated too.
You [could] ask for help.~could to|You should [take] a short break.|Give the new class a [go].|What might you want to try?|Тебе стоит поговорить с другом.|I was nervous about joining the club. A friend said I could try one session first and take a break if I needed one.
We’ve known each other [since] 2018.~for|I haven’t seen her [since] June.|We lost [touch] after school.|How long have you lived here?|Мы дружим уже десять лет.|I’ve lived here for ten years. I’ve known Max since we started work together, but I haven’t seen him since March.
Would you mind [opening] the window?~open|Could you give me a [hand] with this?|Would you mind [waiting] here?|Could you check this for me?|Не могли бы вы закрыть дверь?|Would you mind covering my shift tomorrow? If you can’t, could you ask Mia to help me find someone?
Have you sent the notes [yet]?~already yesterday|We’ve just [finished] the draft.|We decided to go [ahead] with it.|Have they booked the room yet?|Мы уже обсудили этот вопрос.|We’ve already booked the room and just sent the agenda. We haven’t confirmed the guest speaker yet.
If you [finish] today, we’ll review it tomorrow.~will finish|If we hurry, we’ll meet the [deadline].|We’ll start [if] everyone agrees.|What will you do if it rains?|Если он позвонит, мы согласуем дату.|If the client calls today, we’ll agree a date. If she needs more time, we’ll move the deadline to Friday.
Could you [share] the notes?~to share|If you reply today, I [will] book the room.|I’ll follow [up] with the client.|Could you send the final draft today?|Если ты поможешь, мы закончим раньше.|Could you send me the notes by noon? If you do, I’ll prepare the summary and share it before the meeting.
I’d rather [take] the train.~to take|I prefer walking [to] driving.|A short break makes a [difference].|Would you rather stay or leave?|Я предпочитаю чай кофе.|I usually prefer tea to coffee. Today I’m tired, so I’d rather have a coffee and sit outside.
He said he [was] tired.~is yesterday|She told me she [had] finished.|He moved away for [good].|What did she say about the meeting?|Она сказала, что опоздает.|Mia said she was busy and would call later. She told me she had sent the report already.
[Although] it was expensive, we bought it.~However|I see your [point], but I disagree.|It was late. [However], we stayed.|Although it was raining we stayed.|Хотя было холодно, мы гуляли.|Although the park is small, it’s popular. I see your point about space. However, the trees are worth keeping.
They [told] me they wanted a library.~said|She said she [wanted] more trees.|Residents want a [say] in the decision.|What did the residents tell you?|Он сказал, что хочет новый парк.|Residents said they wanted a park. One neighbour told me she preferred a library, and both groups wanted a say.
It might [snow] overnight.~snows|The match may [start] late. (start)|I’ll take a coat just in [case].|What might happen this afternoon?|Возможно, мы перенесём пикник в помещение.|It may rain this afternoon. We’ll take umbrellas, and if the field is wet, we’ll meet indoors.
If I [had] more time, I’d cook daily.~have tomorrow|If I lived closer, I [would] walk.|I’d take time [off] work to travel.|What would you do if you were free?|Если бы я жил ближе, я бы ходил пешком.|If I had more free time, I’d learn Spanish. If I lived near the coast, I’d swim every morning.
This is the person [who] helped me.~where|That’s the room [where] we rehearsed.|A short pause helps me get to the [point].|Who is the person who helped you?|Это место, где я репетирую.|This is the room where I practise. My colleague, who gives excellent feedback, helps me prepare for talks.
If we save enough, we [will] travel.~would if rich|If I had more time, I [would] join you.|We need to make a [commitment] today.|What will you do if the plan works?|Если бы у меня было больше времени, я бы помог.|If we finish on Friday, we’ll celebrate. If we had a larger team, we’d start a second project.`.split('\n').map(r=>r.split('|'))

const extraTranslations=`I’ve known her since childhood.
We’re meeting at six tomorrow.
I was walking home when it started to rain.
We were waiting when the rain started.
I usually get up at seven.
We have a little rice left.
You don’t have to come early.
We have a few spare chairs.
Turn right after the bridge.
This train is faster than the bus.
Do you know where the restaurant is?
Do you know when the bus leaves?
I haven’t received my money back yet.
If the screen freezes, wait a minute.
The windows were repaired yesterday.
The microphone was replaced before the meeting.
Have you ever acted on stage?
We were disappointed with the result.
You should talk to a friend.
We’ve been friends for ten years.
Could you close the door?
We’ve already discussed this.
If he calls, we’ll agree on a date.
If you help, we’ll finish earlier.
I prefer tea to coffee.
She said she would be late.
Although it was cold, we went for a walk.
He said he wanted a new park.
We might move the picnic indoors.
If I lived closer, I would walk.
This is the place where I rehearse.
If I have time, I’ll help.`.split('\n')
function expandPractice(l,unit){
 if(l.practiceVersion===2||l.contentVersion===2)return false
 const row=extraPractice[unit-1]
 if(!row)return false
 const [choice,gap,,order,ru,audio]=row
 const [q,wrong]=choice.split('~'), right=q.match(/\[(.*?)\]/)[1]
 const fill=(kind,t)=>({kind,prompt:t.replace(/\[.*?\]/,'___'),answers:[t.match(/\[(.*?)\]/)[1]]})
 const additions=[
  {kind:'choice',prompt:q.replace(/\[.*?\]/,'___'),options:unit%2?[right,wrong]:[wrong,right],answers:[right]},
  fill('gap',gap),
  {kind:'order',prompt:order.replace(/[.!?]$/,'').split(' ').reverse().join(' / '),answers:[order]},
  {kind:'translate',prompt:ru,answers:[extraTranslations[unit-1]]}
 ]
 if(!l.exercises?.length)l.exercises=[]
 l.exercises.push(...additions.slice(0,Math.max(0,10-l.exercises.length)))
 const term=l.words?.[0]?.term||l.title
 const detail=audio.split(/(?<=[.!?])\s+/)[0]
 const message=audio.split(/(?<=[.!?])\s+/).slice(-1)[0]
 const followups=[
  [`What happens in the second recording about ${l.title.toLowerCase()}? Give two details.`,'Что произошло во второй записи? Назовите две детали.','Listen for who, when and what.',audio],
  [`Role-play with a partner. Your partner says: “${detail}” Ask them a question about one detail, then respond to their answer.`,'Продолжите диалог с партнёром. Уточните одну деталь и отреагируйте на ответ.','Ask a specific question about the quoted line.',''],
  [`Read this short passage: “${audio}” Summarise it in two sentences and write one question you still have.`,'Прочитайте отрывок, кратко перескажите его и задайте вопрос.','Use your own words.',''],
  [`You receive this message: “${message}” Write a two- or three-sentence reply. Include a relevant question and try to use “${term}”.`,'Ответьте на сообщение двумя-тремя предложениями. Добавьте вопрос и изученное выражение.','Check that the question fits the message.','']
 ]
 for(let i=2;i<=5;i++){
  const [ask,ru,hint,audio]=followups[i-2]
  if(l.tasks?.[i]&&!l.tasks[i].followup)l.tasks[i].followup={ask,ru,hint,audio}
 }
 l.practiceVersion=2
 return true
}


function expandSavedLesson(l,c){
 if(l.practiceVersion===2||l.contentVersion===2)return false
 if(!Array.isArray(l.tasks)||l.tasks.length<6)return false
 if(l.plan&&l.exercises?.length>=10&&l.tasks.slice(2,6).every(t=>t.followup))return false
 const words=(l.words||[]).filter(w=>w.term&&w.example)
 // Older imports have only a grammar task and glossary, without a separate syllabus row.
 if(!l.plan)l.plan={grammar:l.tasks[1].ask,lexis:l.goal||l.title,lexisEN:l.goalEN||l.title,
  rule:l.tasks[1].ru||l.tasks[1].ask,ruleEN:l.tasks[1].ask,example:words[0]?.example||l.tasks[1].hint||''}
 const ex=l.exercises||(l.exercises=[])
 if(ex.length<10){
  const term=words[0]?.term||l.plan?.grammar||l.title
  const other=words.find(w=>w.term!==term)?.term
  const example=words[0]?.example||l.plan?.example||l.tasks[1].ask
  const cloze=(sentence,word)=>word&&sentence.toLowerCase().includes(word.toLowerCase())
   ?sentence.replace(new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'i'),'___'):null
  const first=cloze(example,term)
  const second=words[1]&&cloze(words[1].example,words[1].term)
  const additions=[]
  if(first&&other)additions.push({kind:'choice',prompt:first,options:[term,other],answers:[term]})
  if(second)additions.push({kind:'gap',prompt:second,answers:[words[1].term]})
  const ordered=words[1]?.example||example
  additions.push({kind:'order',prompt:ordered.replace(/[.!?]$/,'').split(' ').reverse().join(' / '),answers:[ordered]})
  additions.push({kind:'translate',prompt:words[0]?.meaning||l.goal||l.title,answers:[term]})
  for(const item of additions){
   if(ex.length<10&&!ex.some(e=>e.prompt===item.prompt))ex.push(item)
  }
 }
 const term=words[0]?.term||l.title
 const audio=words.slice(0,3).map(w=>w.example).join(' ')||l.plan?.example||l.tasks[2].audio||l.tasks[2].ask
 const detail=audio.split(/(?<=[.!?])\s+/)[0]
 const message=audio.split(/(?<=[.!?])\s+/).slice(-1)[0]
 const prompts=[
  [`Listen to these examples about ${l.title}. Identify two expressions and explain their meaning.`,'Прослушайте примеры, выделите два выражения и объясните их.','Listen for the target expressions.',audio],
  [`Role-play with a partner. Your partner says: “${detail}” Ask about one detail and respond to the answer.`,'Уточните одну деталь и отреагируйте на ответ партнёра.','Ask for a specific detail.',''],
  [`Read these examples: “${audio}” Explain how two expressions are used. Write one question about them.`,'Прочитайте примеры, объясните два выражения и задайте вопрос.','Use your own words.',''],
  [`You receive this message: “${message}” Write a short reply using “${term}” and include a question.`,'Ответьте на сообщение с изученным выражением и вопросом.','Check that the question fits the message.','']
 ]
 prompts.forEach(([ask,ru,hint,audio],j)=>{if(!l.tasks[j+2].followup)l.tasks[j+2].followup={ask,ru,hint,audio}})
 l.practiceVersion=2
 return true
}

// Word recall belongs to the warm-up, not to the grammar workbook of older lessons.
function moveLexical(l,ui='en'){
 const items=l.exercises||[]
 if(l.contentVersion||l.done||!l.tasks?.[0]||l.tasks[0].lexical||!items.some(x=>x.kind==='lex')||items.every(x=>x.kind==='lex'))return false
 const old=l.practice?.items||{},saved={},kept={},lexical=[],workbook=[],at=l.practice?.index||0
 let index
 items.forEach((x,n)=>{
  if(x.kind!=='lex'){
   if(n>=at)index??=workbook.length
   if(old[n])kept[workbook.length]=old[n]
   workbook.push(x);return
  }
  const key='x'+(lexical.length+1),answer=x.answers[0].toLowerCase()
  const word=(l.words||[]).find(w=>(' '+w.term.toLowerCase()+' ').includes(' '+answer+' '))
  lexical.push({id:key,kind:'lex',prompt:x.prompt,answers:x.answers,termId:word?.id||'',cue:word?.meaning||''})
  const {text,ok}=old[n]||{}
  if(text)saved[key]=typeof ok==='boolean'?
   {text,ok,feedback:ok?(ui==='ru'?'Верно':'Correct'):(ui==='ru'?'Попробуйте ещё раз.':'Try again.')}:{text}
 })
 l.tasks[0].lexical=lexical
 l.exercises=workbook
 if(l.practice)l.practice={...l.practice,index:index??workbook.length-1,items:kept}
 if(Object.keys(saved).length)((l.activityWork??={})['0']??={}).lexical=saved
 return true
}

// Ready-made lessons are plain files. A missing file leaves everything as it was.
async function builtinFile(name){
 try{
  const response=await fetch('/lessons/'+name+'.json')
  return response.ok?await response.json():null
 }catch{return null}
}
async function builtinLessons(set,numbers){
 const count=(await builtinFile('index'))?.sets?.[set]||0
 const list=await Promise.all(numbers(count).map(n=>n<=count?builtinFile(set+'-'+String(n).padStart(2,'0')):null))
 return list.length&&list.every(l=>l?.contentVersion===2&&l.tasks?.length===6)?list:null
}
const blankLesson=next=>({index:0,done:false,chat:[],question:next.tasks[0].ask,draft:'',hint:false})
// Raise REWRITTEN together with "en-b1" in lessons/index.json. The AI can write the other lessons anew.
const REWRITTEN=4
const builtinReplacement=l=>!!l.sample&&l.unit>0&&l.unit<=REWRITTEN&&C.language==='English'&&(C.baseLanguage||'Russian')==='Russian'

// The built-in lessons are B1. In a course at another level the AI can write them anew.
const otherLevel=l=>!!l.sample&&/^builtin/.test(l.contentRevision||'')&&C.level!=='B1'
function legacyLesson(l){
 return !!l&&!l.done&&['course','extra'].includes(l.kind)&&!!l.plan&&(l.contentVersion?otherLevel(l):!builtinReplacement(l)||!!l.keepOld)
}

// Copies of built-in lessons saved before there were charts and a third story. Nothing else in the lesson changes.
async function addChart(l){
 const stories=l?.tasks?.[2]?.listening&&!l.done?stageRounds(l,2):[]
 if(l?.contentVersion!==2||!l.plan||l.plan.visual&&stories.length!==2||!/^(builtin|starter)/.test(l.contentRevision||''))return
 for(const set of ['en-b1','en-a1','fr-a1']){
  const list=await builtinLessons(set,count=>Array.from({length:count},(_,n)=>n+1))
  const same=list?.find(x=>x.plan.rule===l.plan.rule&&x.contentLanguages.locale.split('-')[0]===l.contentLanguages?.locale?.split('-')[0])
  if(!same)continue
  if(same.plan.visual)l.plan.visual??=same.plan.visual
  const all=stageRounds(same,2)
  if(stories.length===2&&stories.every((x,n)=>x.listening?.recordingId===all[n].listening.recordingId))stories[1].followup=structuredClone(all[2])
  return
 }
}

async function refreshLesson(l){
 await addChart(l)
 if(!l||l.done||l.contentVersion||l.keepOld||l.kind!=='course'||!builtinReplacement(l))return false
 const next=(await builtinLessons('en-b1',()=>[l.unit]))?.[0]
 if(!next)return false
 const touched=l.started||l.index||l.seconds||l.chat.length||l.draft||l.writing||l.hw||
  [l.practice?.items,l.activityWork,l.stageWork].some(x=>Object.keys(x||{}).length)
 if(touched&&!confirm(t('Есть новая, более полная версия этого урока: новые тексты и упражнения. Разговор, домашнее задание и дополнительные упражнения сохранятся. Ответы и черновики в старых заданиях будут очищены. Обновить сейчас?',
  'A fuller version of this lesson is available, with new texts and exercises. Your conversation, homework answer and extra exercises are kept. Answers and drafts in the old tasks are cleared. Update now?'))){
  l.keepOld=true
  return false
 }
 const kept={}
 for(const key of ['id','unit','sample','kind','chat','seconds','started','hw','drills'])if(key in l)kept[key]=l[key]
 for(const key of Object.keys(l))delete l[key]
 Object.assign(l,next,blankLesson(next),kept)
 l.chat.forEach(m=>delete m.showOn)
 clearDraft(l)
 if(C.exchange?.lesson===l.id)delete C.exchange
 if(l.started)l.words.forEach(wordsAdd)
 return true
}

async function addStarterLessons(c){
 const set={English:'en-a1',French:'fr-a1'}[c.language]
 if(!set||c.level!=='A1'||(c.baseLanguage||'Russian')!=='Russian'||c.lessons.some(l=>l.kind==='course'&&l.zeroStart))return 0
 const list=await builtinLessons(set,count=>Array.from({length:count},(_,n)=>n+1))
 if(!list||c.lessons.some(l=>l.kind==='course'&&l.zeroStart))return 0
 const added=list.map(next=>({...next,id:id(),kind:'course',seconds:0,...blankLesson(next)}))
 const at=c.lessons.findIndex(l=>l.kind==='course'&&!l.done&&!l.started)
 c.lessons.splice(at<0?c.lessons.length:at,0,...added)
 c.current=added[0].id
 return added.length
}
