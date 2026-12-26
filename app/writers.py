"""The models that can write lessons: those the connected services really offer, the strongest first."""
import json, re, time
import claude_code
import providers as ai
from providers import Problem

FRESH = 24*3600
CLAUDE = r'claude-(fable|opus|sonnet|haiku)-(\d+)(?:-(\d{1,2}))?'
GPT = r'gpt-(\d+(?:\.\d+)?)(?:-(astra|pro|sol|terra|luna|mini|nano))?'
GEMINI = r'gemini-(?:(\d+(?:\.\d+)?)-)?(carbon|neon|helium|hydrogen|pro|flash-lite|flash)(?:-preview)?'
# 4 is the highest tier. A new family name has to be added here, until then it is offered without a recommendation.
TIERS = dict(fable=4, opus=3, sonnet=2, haiku=1, astra=4, pro=3, sol=3, terra=2, mini=2, luna=1, nano=1,
             carbon=4, neon=3, flash=2, helium=2, hydrogen=1, **{'flash-lite': 1})


def rank(model):
    """Tier, family and version of a model, or None for an unknown name."""
    if found := re.fullmatch(CLAUDE, model):
        return TIERS[found[1]], found[1], float(f'{found[2]}.{found[3] or 0}')
    if found := re.fullmatch(GPT, model):
        return TIERS[found[2]] if found[2] else 3, found[2] or 'gpt', float(found[1])
    if found := re.fullmatch(GEMINI, model):
        return TIERS[found[2]], found[2], float(found[1] or 4)
    return None


def arrange(models, every=False):
    """The strongest first, the newest two of each family. `every` keeps a list the service has already chosen."""
    known, families = [], {}
    for item in sorted((m for m in models if rank(m['id'])), key=lambda m: (rank(m['id'])[0], rank(m['id'])[2]), reverse=True):
        family = rank(item['id'])[1]
        families[family] = families.get(family, 0)+1
        if every or families[family] <= 2:
            known.append({**item, 'tier': rank(item['id'])[0]})
    if every:
        known += [{**item, 'tier': 0} for item in models if not rank(item['id'])]
    return [{**item, 'best': n == 0} for n, item in enumerate(known)]


def fetch(provider, key):
    """The service's own list. It costs nothing and also shows whether the key works."""
    if provider == 'Claude':
        data = json.loads(ai.post('https://api.anthropic.com/v1/models?limit=1000', {'x-api-key': key, 'anthropic-version': '2023-06-01'}, None, timeout=20))
        rows = list({re.sub(r'-\d{8}$', '', m['id']): m.get('display_name') for m in data['data']}.items())  # the short name is valid too
    elif provider == 'OpenAI':
        data = json.loads(ai.post('https://api.openai.com/v1/models', {'Authorization': 'Bearer '+key}, None, timeout=20))
        rows = [(m['id'], '') for m in data['data']]
    else:
        data = json.loads(ai.post('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000', {'x-goog-api-key': key}, None, timeout=20))
        rows = [(m['name'].removeprefix('models/'), m.get('displayName')) for m in data['models']
                if 'generateContent' in m.get('supportedGenerationMethods', ['generateContent'])]
    return [dict(id=ident, name=name or ident) for ident, name in rows]


def listed(app, provider, key):
    saved = app.get('catalogue', {})
    entry = saved.get(provider, {})
    if time.time()-entry.get('time', 0) < FRESH:
        return entry['models']
    try:
        entry = dict(time=time.time(), models=fetch(provider, key))
    except (Problem, KeyError, TypeError, ValueError):
        return entry.get('models', [])  # offline: the last known list, or only the model from the settings
    app.put('catalogue', {**app.get('catalogue', {}), provider: entry})
    return entry['models']


def options(app, state):
    """Everything the learner can choose from, and what is selected now."""
    groups, mode, tutor = [], state.get('mode'), state.get('provider')
    plan = app.plan.status()
    if plan.get('connected'):
        models = arrange(plan.get('models', []), every=True)
        if models and not any(m['tier'] for m in models):
            models = [{**m, 'best': False} for m in models]
        groups.append(dict(mode='plan', provider='ChatGPT', models=models))
    if claude_code.view(app)['connected']:
        groups.append(dict(mode='claude', provider='Claude', models=[dict(id=ident, name=name, tier=TIERS[ident], best=n == 0)
                                                                    for n, (ident, name) in enumerate(claude_code.MODELS.items())]))
    settings = app.get('models', ai.MODELS)
    for provider in ('Claude', 'OpenAI', 'Gemini'):
        try:
            key = ai.key(app.get('keys', {}), provider)
        except Problem:
            continue
        if key:
            models, own = arrange(listed(app, provider, key)), settings.get(provider, ai.MODELS[provider])
            if own not in [m['id'] for m in models]:
                models.append(dict(id=own, name=own, tier=(rank(own) or [0])[0], best=False))
            groups.append(dict(mode='api', provider=provider, models=models))
    rows = []
    for group in groups:
        for model in group['models']:
            row = dict(value='|'.join((group['mode'], group['provider'], model['id'])), **group, name=model['name'], tier=model['tier'], best=model['best'])
            del row['models']
            rows.append(row)
    values = [row['value'] for row in rows]
    saved = app.get('writer', '')
    # Nothing paid is preselected unless it was chosen before, here or as the tutor.
    first = [row['value'] for row in rows if row['mode'] in ('plan', 'claude')] if mode == 'plan' else \
        ['|'.join(('api', str(tutor), settings.get(tutor, '')))]
    selected = next((value for value in [saved, *first[:1]] if value in values), '')
    return dict(models=rows, selected=selected, claude=any(group['provider'] == 'Claude' for group in groups))


def tutor_model(app, key):
    """Claude as the tutor: the newest model of the middle tier. It answers fast and costs less than the strongest."""
    found = [m['id'] for m in listed(app, 'Claude', key) if (rank(m['id']) or [0])[0] == 2]
    return max(found, key=lambda ident: rank(ident)[2], default=app.get('models', ai.MODELS)['Claude'])


def chosen(app, writer):
    """The connection behind a value of the list, if it can be used."""
    mode, _, rest = str(writer).partition('|')
    provider, _, model = rest.partition('|')
    if mode == 'plan' and provider == 'ChatGPT':
        status = app.plan.status()
        if not status.get('connected'):
            raise Problem('SIGNIN')
        if model not in [m['id'] for m in status.get('models', [])]:
            raise Problem('CONFIG')
    elif mode == 'claude' and provider == 'Claude':
        if not claude_code.view(app)['connected']:
            raise Problem('CLAUDE_SIGNIN')
        if model not in claude_code.MODELS:
            raise Problem('CONFIG')
    elif mode == 'api' and provider in ai.MODELS:
        if not ai.key(app.get('keys', {}), provider):
            raise Problem('KEY')
        ai.valid_model(model)
    else:
        raise Problem('CONFIG')
    return dict(mode=mode, provider=provider, model=model)


def connect(app, data):
    """Save or remove the key of one service. A new key has to work first."""
    provider, value = data['provider'], str(data.get('key') or '').strip()
    if provider not in ai.MODELS:
        raise Problem('PROVIDER')
    models = None
    if value:
        if len(value) > 500 or not value.isascii() or not value.isprintable():
            raise Problem('KEY')
        models = fetch(provider, value)
    elif data.get('remove') is not True:
        raise Problem('KEY')
    with app.lock:
        keys, lists = app.get('keys', {}), app.get('catalogue', {})
        keys.pop(provider, None)
        lists.pop(provider, None)
        if value:
            keys[provider] = ai.protect(value)
            lists[provider] = dict(time=time.time(), models=models)
        elif app.get('writer', '').startswith(f'api|{provider}|'):
            app.put('writer', '')
        app.put('keys', keys)
        app.put('catalogue', lists)
