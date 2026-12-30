"""Lesson drafts. They are stored locally, and several sections of one draft may be requested at the same time."""
import json
import os
import time

import claude_code
import content_engine as engine
import programmes
from providers import Problem
import writers

OUTPUT_LIMIT = 48_000  # the thinking of the strong models counts as well
TIMEOUT = 240  # the plan of a long programme may take twice as long
PARALLEL = 3
RETENTION = 30 * 86400
RUNNING = set()  # (job id, step) of the requests this process is waiting for


def budget(job):
    return 2*len(engine.steps(job))+job.get('extra', 0)


def added_lessons(job):
    everything = range(1, len(job['slots'])+1) if job['state'] == 'published' else ()  # drafts of an earlier version have no list
    return job.get('published') or list(everything)


def finished_lessons(job):
    """Lessons that can enter the course now, although others are still being written."""
    if job['state'] != 'draft':
        return []
    return [n for n in range(1, len(job['slots'])+1) if n not in added_lessons(job) and engine.lesson_ready(job, n)]


def finished_practice(job):
    """Activation lessons that can enter the course: written, not there yet, and the lesson before them is there or enters with them."""
    if job['state'] != 'draft' or job.get('single'):
        return []
    there = {*added_lessons(job), *finished_lessons(job)}
    return [int(n) for n in job.get('practice', {}) if int(n) not in job['practised'] and int(n) in there and engine.finished(job, f'{n}-activation')]


def urgency(step):
    """The first lesson comes first. Only the word lists run one lesson ahead, because the next lessons wait for them."""
    n, name = engine.split_step(step)
    return n-(name == 'words'), name != 'words'


def rule_files(job, step):
    advanced = ['advanced.txt'] if job['rules']['levels'][job['brief']['level']].get('advanced') else []
    return [*(name+'.txt' for name in engine.step_rules(job, step)), *advanced, 'levels.json', 'languages.json']


def view(job):
    running = {step for ident, step in RUNNING if ident == job['id']}
    states = engine.states(job, running)
    upto = job.get('upto') or len(job['slots'])  # the learner decides how many lessons are written now
    part = {step: state for step, state in states.items() if engine.split_step(step)[0] <= upto}
    done = sum(state == 'done' for state in part.values())
    following = [step for step, state in states.items() if state in ('ready', 'failed') and job['state'] == 'draft']
    if job['mode'] != 'web':  # every word list makes other sections possible
        following.sort(key=urgency)
    now, ready = [step for step in following if step in part], all(state == 'done' for state in states.values())
    return {**engine.pick(job, 'id', 'cid', 'mode', 'provider', 'model', 'writer', 'topic', 'custom', 'replace', 'state', 'revision', 'created',
                          'sources', 'prompts', 'stage', 'single'), 'level': job['brief']['level'],
            'titles': [row['title'] for row in job['rows']], 'count': len(job['slots']), 'length': job.get('length', ''),
            'added': added_lessons(job), 'finished': finished_lessons(job), 'practice': finished_practice(job),
            'forms': job.get('practice', {}),
            'steps': [dict(id=step, state=state) for step, state in states.items()], 'done': done, 'total': len(part), 'next': now,
            'upto': upto, 'written': sum(engine.lesson_ready(job, n) for n in range(1, len(job['slots'])+1)),
            'resting': done == len(part) and not ready, 'later': following[0] if following and not now and not running else '',
            'parallel': 1 if job['mode'] == 'web' else PARALLEL, 'used': len(job['attempts']), 'budget': budget(job),
            'outputLimit': OUTPUT_LIMIT if job['mode'] == 'api' else 0, 'ready': job['state'] == 'draft' and ready,
            'failures': {step: text for step, text in job['failures'].items() if step not in running}, 'review': job['findings'],
            'rules': dict(folder=str(engine.DIRECTORY), files=rule_files(job, following[0]) if following else [])}


def read_jobs(app, where, *values):
    with app.connect() as db:
        rows = db.execute(f'SELECT payload FROM content_jobs WHERE {where} ORDER BY touched DESC', values).fetchall()
    return [job for job in (json.loads(row[0]) for row in rows) if 'parts' in job]  # drafts of an earlier version are ignored


def find_job(app, cid, ident):
    job = next(iter(read_jobs(app, 'cid=? AND id=?', cid, ident)), None)
    engine.require(job, 'unknown draft')
    return job


def store(db, job):
    db.execute('REPLACE INTO content_jobs VALUES (?,?,?,?,?)',
               (job['cid'], job['id'], job['state'], time.time(), json.dumps(job, ensure_ascii=False)))


def save(app, job):
    with app.connect() as db:
        store(db, job)
    return view(job)


def connection(app, state):
    """What the user has selected in the settings."""
    mode, provider = state.get('mode'), state.get('provider')
    engine.require(mode in ('web', 'api', 'plan'), 'choose a connection in Settings')
    if mode == 'plan':
        return dict(mode=mode, provider='ChatGPT', model=app.plan.status().get('model') or 'ChatGPT plan')
    return dict(mode=mode, provider=provider, model=app.get('models', app.ai.MODELS)[provider] if mode == 'api' else 'Browser')


def select_writer(app, state, job, writer):
    """The model that writes this draft, independent of the tutor. It stays selected for the next draft."""
    engine.require(job['mode'] != 'web' and state.get('mode') != 'web', 'this draft is made in the browser')
    job.update(writers.chosen(app, writer), writer=writer)
    app.put('writer', writer)


def follow_settings(app, state, job):
    """A draft may continue with another model, but it never changes from the plan or the browser to a paid service by itself."""
    if job.get('writer'):
        return True
    selected = connection(app, state)
    if selected['mode'] == job['mode']:
        job.update(selected)
    return selected['mode'] == job['mode']


def require_current(course, job):
    engine.require(engine.same_course(course, job),
                   'the language or level of the course has changed since this draft was started. Change it back or start a new draft')


def prompt_record(job, step):
    """The request as it is sent. A version that was never sent is replaced."""
    text = engine.compile_step(job, step)
    earlier = [record for record in job['prompts'] if record['step'] == step]
    if earlier and earlier[-1]['prompt'] == text:
        return earlier[-1]
    if earlier and not earlier[-1]['sent']:
        job['prompts'].remove(earlier.pop())
    record = dict(step=step, attempt=len(earlier)+1, prompt=text, **engine.pick(job, 'provider', 'model', 'revision'), created=engine.timestamp(), sent=[])
    job['prompts'].append(record)
    return record


def begin(app, state, course, job, step):
    """Check and note a request before it is sent. Returns the prompt and the API key."""
    engine.require(job['mode'] != 'web', 'this draft is made in the browser')
    engine.require(follow_settings(app, state, job), 'this draft was started with another connection. Select it in Settings or start a new draft')
    require_current(course, job)
    if job['mode'] == 'plan' and not app.plan.status().get('connected'):
        raise Problem('SIGNIN')
    if job['mode'] == 'claude' and not claude_code.view(app)['connected']:
        raise Problem('CLAUDE_SIGNIN')
    key = app.ai.key(app.get('keys', {}), job['provider']) if job['mode'] == 'api' else ''
    if job['mode'] == 'api' and not key:
        raise Problem('KEY')
    engine.require(len(job['attempts']) < budget(job), f'all {budget(job)} requests of this draft are used. Continue the draft to allow more')
    if (job['id'], step) in RUNNING or sum(ident == job['id'] for ident, _ in RUNNING) >= PARALLEL:
        raise Problem('BUSY')
    record, now = prompt_record(job, step), engine.timestamp()
    record.update(engine.pick(job, 'provider', 'model'))
    record['sent'].append(now)
    job['attempts'].append(dict(step=step, time=now, status='unconfirmed'))
    save(app, job)
    RUNNING.add((job['id'], step))
    return record['prompt'], key


def finish(app, cid, ident, step, raw, error):
    """Store the result of a request in the present state of the draft, which other requests may have changed meanwhile."""
    RUNNING.discard((ident, step))
    job = find_job(app, cid, ident)
    attempt = next(item for item in reversed(job['attempts']) if item['step'] == step)
    try:
        if error:
            job['failures'][step] = str(error)
            attempt['status'] = 'unconfirmed' if str(error) == 'NETWORK' else 'failed'
            raise error
        attempt['status'] = 'late' if job['state'] not in ('draft', 'cancelled') else 'rejected'
        if attempt['status'] == 'rejected':  # a stopped draft keeps the sections that were still on their way
            engine.accept(job, step, raw)
            attempt['status'] = 'accepted'
    finally:
        if len(job['attempts']) >= budget(job):
            engine.end_review(job)
        save(app, job)
    return view(job)


def run(app, cid, job, step, prompt, key):
    """Wait for the reply without holding the lock. There is no second try and no change of provider here."""
    raw = error = None
    timeout = TIMEOUT*2 if step in ('outline', 'plan') and len(job['slots']) > 4 else TIMEOUT
    try:
        if job['mode'] == 'plan':
            raw, usage = app.plan.complete(prompt, timeout=timeout, **({'model': job['model']} if job.get('writer') else {}))
        elif job['mode'] == 'claude':
            raw, usage = claude_code.complete(app, prompt, job['model'], timeout=timeout*2)
        else:
            raw, usage = app.ai.completion(job['provider'], job['model'], key, prompt, max_output=OUTPUT_LIMIT, timeout=TIMEOUT*2)
        app.bill(cid, {**usage, 'purpose': 'lesson generation', 'job': job['id'], 'section': step})
    except Problem as exc:
        error = exc
    except Exception as exc:
        error = Problem('NETWORK')
        error.__cause__ = exc
    with app.lock:
        return finish(app, cid, job['id'], step, raw, error)


def publish(app, rev, state, course, job, known):
    """The finished lessons enter the course in one transaction, the others follow later. A repeated call changes nothing."""
    numbers, added, practice = finished_lessons(job), added_lessons(job), finished_practice(job)
    if numbers or practice or not added:
        engine.require(numbers or practice, 'the draft is not complete')
        require_current(course, job)
        if known != rev:
            raise Problem('CONFLICT')
        if numbers:
            engine.insert(course, job, numbers)
        engine.insert_practice(course, job, practice)
        app.validate_course(course)
        job['published'] = added = sorted([*added, *numbers])
        if practice:
            job['practised'] = sorted([*job['practised'], *practice])
        if len(added) == len(job['slots']) and len(job.get('practised', [])) == len(job.get('practice', {})):
            job['state'] = 'published'
        with app.connect() as db:
            db.execute('INSERT INTO history VALUES (?,?)', (rev+1, json.dumps(state, ensure_ascii=False)))
            db.execute('DELETE FROM history WHERE rev<?', (rev-12,))
            store(db, job)
        rev += 1
        app.schedule()
    return dict(rev=rev, state=state, lessonIds=[job['slots'][n-1]['id'] for n in added])


def adopt(app, state, course, draft, settings):
    """A programme from a file goes on where it stopped: its plan and the sections that are not lessons yet."""
    try:
        slots, rows, parts = draft['slots'], draft['rows'], draft['parts']
        engine.require(isinstance(slots, list) and 0 < len(slots) <= 20 and len(parts) == len(slots) and len(rows) in (0, len(slots))
                       and all(engine.clean(slot['id']) for slot in slots) and draft['length'] in engine.LENGTHS, 'damaged draft')
        brief = {**engine.brief_for(course), 'level': draft['level']}
        for key, name, most in (('goals', 'goals', 800), ('preferences', 'prompt', 600)):
            if settings.get(name):
                brief[key] = engine.clean(settings[name])[:most]
        kept = {key: draft[key] for key in programmes.PORTABLE if key in draft and key != 'slots'}
        job = engine.make_job(brief, slots, **kept)
        job.update(cid=course['id'], custom=False, replace='', state='draft', attempts=[], prompts=[], extra=0, failures={}, rejected={},
                   weak=engine.weak_points(course), mistakes=engine.mistakes_of(course), **connection(app, state))
        old = next(iter(read_jobs(app, 'cid=? AND id=?', course['id'], str(job['id']))), None)
        present = {lesson['id'] for lesson in course['lessons']}
        here = {n for n, slot in enumerate(slots, 1) if slot['id'] in present}
        job['published'] = sorted(here | set(added_lessons(old) if old else ()))
        if 'practice' in job:
            job['practised'] = sorted({*job.get('practised', ()), *(old.get('practised', ()) if old else ())})
        if old and old['state'] != 'dropped' and len(added_lessons(old)) >= len(job['published']):
            return view(old)
        if len(job['published']) == len(slots) and len(job.get('practised', ())) == len(job.get('practice', {})):
            job['state'] = 'published'
        for n in range(1, len(slots)+1):
            if engine.lesson_ready(job, n):
                engine.assemble(job, n)
        view(job)
    except (Problem, KeyError, TypeError, AttributeError, ValueError, IndexError, RecursionError) as exc:
        raise Problem('PROGRAMME') from exc
    return save(app, job)


def show_rules():
    try:
        os.startfile(engine.DIRECTORY)
    except OSError:
        pass  # the path is shown in any case
    return dict(folder=str(engine.DIRECTORY), files=list(engine.FILES))


def route(app, action, data):
    if action == 'rules':
        return show_rules()
    cid, step = data['cid'], data.get('step')
    with app.lock:
        rev, state = app.current()
        course = next((item for item in (state or {}).get('courses', []) if item['id'] == cid), None)
        engine.require(course, 'unknown course')
        if action == 'start':
            writer = data.get('writer') or app.get('writer', '')
            job = engine.new_job(course, data, connection(app, state))
            if writer and job['mode'] != 'web':
                try:
                    select_writer(app, state, job, writer)
                except Problem:
                    if data.get('writer'):
                        raise  # an earlier choice that is gone falls back to the settings
            with app.connect() as db:
                db.execute("DELETE FROM content_jobs WHERE state<>'published' AND touched<? AND payload NOT GLOB '*\"published\": [[][0-9]*'", (time.time()-RETENTION,))
            return save(app, job)
        if action == 'list':
            return [engine.pick(view(job), 'id', 'topic', 'custom', 'replace', 'mode', 'state', 'created', 'titles', 'count', 'done', 'total',
                                'length', 'stage', 'level', 'added', 'ready', 'upto', 'resting', 'written', 'single')
                    for job in read_jobs(app, "cid=? AND state NOT IN ('published','dropped')", cid)[:12]]
        if action == 'adopt':
            return adopt(app, state, course, data.get('draft'), data.get('settings') or {})
        if action == 'dates':  # programmes made before the lessons carried their date
            return {job['id']: job['created'] for job in read_jobs(app, 'cid=?', cid)}
        if action == 'audit':
            return next((view(job) for job in read_jobs(app, 'cid=?', cid)
                         if any(job['slots'][n-1]['id'] == data['lid'] for n in added_lessons(job))), {})
        job = find_job(app, cid, data['job'])
        if action == 'status':
            return view(job)
        if action == 'drop':
            job['state'] = 'dropped' if job['state'] != 'published' else job['state']
            return save(app, job)
        if action == 'cancel':
            job['state'] = 'cancelled' if job['state'] == 'draft' else job['state']
            return save(app, job)
        if action == 'writer':
            engine.require(not any(ident == job['id'] for ident, _ in RUNNING), 'a request is still running')
            select_writer(app, state, job, data['writer'])
            return save(app, job)
        if action == 'resume':
            job['state'] = 'draft' if job['state'] == 'cancelled' else job['state']
            follow_settings(app, state, job)
            engine.refresh(course, job)
            if 'lessons' in data:
                amount, left = data['lessons'], [n for n in range(1, len(job['slots'])+1) if not engine.lesson_ready(job, n)]
                engine.require(type(amount) is int and 0 <= amount <= len(job['slots']), 'wrong number of lessons')
                job['upto'] = left[amount-1] if 0 < amount < len(left) else len(job['slots'])
            # The limit protects from endless automatic requests. Whoever continues a draft allows two more for every open section.
            job['extra'] = job.get('extra', 0)+max(0, len(job['attempts'])+2*sum(not engine.finished(job, name) for name in engine.steps(job))-budget(job))
            return save(app, job)
        if action == 'publish':
            return publish(app, rev, state, course, job, data.get('rev'))
        engine.require(job['state'] == 'draft', 'the draft is closed')
        if action == 'preview':
            record = prompt_record(job, step)
            return {**save(app, job), 'step': step, 'prompt': record['prompt'], 'files': rule_files(job, step)}
        if action in ('sent', 'submit'):
            engine.require(job['mode'] == 'web', 'this draft is not made in the browser')
            require_current(course, job)
            record = prompt_record(job, step)
            if action == 'sent' or not record['sent']:
                record['sent'] = [*record['sent'], engine.timestamp()][-10:]
            try:
                if action == 'submit':
                    engine.accept(job, step, data.get('raw'))
            finally:
                save(app, job)
            return view(job)
        engine.require(action == 'run', 'unknown action')
        prompt, key = begin(app, state, course, job, step)
    return run(app, cid, job, step, prompt, key)
