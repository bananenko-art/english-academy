"""Claude through the learner's own subscription. The unmodified Claude Code program of Anthropic does the work.

The learner installs it and signs in there. This app never sees the account: it hands over a text and reads the answer.
Nothing is sent until the learner has switched the connection on."""
import json, os, re, shutil, subprocess
from pathlib import Path
from providers import Problem

MODELS = {'opus': 'Claude Opus', 'sonnet': 'Claude Sonnet', 'haiku': 'Claude Haiku'}  # the program always takes the newest of a family
TUTOR = 'sonnet'
ROLE = 'You write and check material for a language learning app. Answer with exactly what the request asks for and nothing else.'


def program():
    own = Path.home()/'.local/bin/claude.exe'
    return str(own) if own.is_file() else shutil.which('claude')


def environment():
    """Without the settings of another Claude session and without API keys: only the subscription is used, never a paid key."""
    return {name: value for name, value in os.environ.items()
            if name == 'CLAUDE_CONFIG_DIR' or not name.upper().startswith(('ANTHROPIC_', 'CLAUDE'))}


def call(arguments, folder, text='', timeout=30):
    path = program()
    if not path:
        raise Problem('CLAUDE_MISSING')
    folder.mkdir(parents=True, exist_ok=True)  # an empty folder: no project rules, nothing to read
    try:
        return subprocess.run([path, *arguments], input=text.encode(), capture_output=True, cwd=folder, env=environment(),
                              timeout=timeout, creationflags=subprocess.CREATE_NO_WINDOW).stdout.decode('utf-8', 'replace')
    except (OSError, subprocess.TimeoutExpired):
        raise Problem('NETWORK')


def view(app):
    """What was known at the last check. Asking the program takes a second, so it is asked only when it matters."""
    kept = app.get('claudePlan', {})
    return dict(installed=bool(kept.get('installed')), signed=bool(kept.get('signed')), plan=kept.get('plan', ''), on=bool(kept.get('on')),
                connected=bool(kept.get('on') and kept.get('signed')))


def note(app, **changes):
    app.put('claudePlan', {**app.get('claudePlan', {}), **changes})
    return view(app)


def check(app):
    try:
        found = json.loads(call(['auth', 'status'], app.ROOT/'claude'))
        signed = found.get('loggedIn') is True and found.get('authMethod') == 'claude.ai'
        return note(app, installed=True, signed=signed, plan=str(found.get('subscriptionType') or '')[:20] if signed else '')
    except Problem as error:
        return note(app, installed=str(error) != 'CLAUDE_MISSING', signed=False, plan='')
    except (ValueError, AttributeError):
        return note(app, installed=True, signed=False, plan='')


def route(app, data):
    act = data.get('act')
    if act == 'login':  # Anthropic's own sign-in, in its own window and in the usual browser
        path = program()
        if not path:
            raise Problem('CLAUDE_MISSING')
        (app.ROOT/'claude').mkdir(parents=True, exist_ok=True)
        subprocess.Popen([path, 'auth', 'login', '--claudeai'], cwd=app.ROOT/'claude', env=environment(), creationflags=subprocess.CREATE_NEW_CONSOLE)
        return view(app)
    if act == 'off':
        if app.get('writer', '').startswith('claude|'):
            app.put('writer', '')
        return note(app, on=False)
    if act not in ('check', 'on'):
        raise Problem('CONFIG')
    found = check(app)
    if act == 'on':
        if not found['signed']:
            raise Problem('CLAUDE_SIGNIN' if found['installed'] else 'CLAUDE_MISSING')
        found = note(app, on=True)
    return found


def complete(app, prompt, model=TUTOR, timeout=100, effort='medium'):
    """One request, one answer: no tools, no files, no memory, no saved session."""
    if not view(app)['connected']:
        raise Problem('CLAUDE_SIGNIN')
    if model not in MODELS:
        raise Problem('CONFIG')
    raw = call(['-p', '--output-format', 'json', '--model', model, *([] if model == 'haiku' else ['--effort', effort]), '--system-prompt', ROLE, '--tools', '',
                '--disallowedTools', 'mcp__*', '--strict-mcp-config', '--disable-slash-commands', '--setting-sources', '', '--no-session-persistence'],
               app.ROOT/'claude', prompt, timeout)
    try:
        reply = json.loads(raw)
        text, failed, status = str(reply.get('result') or ''), reply.get('is_error') is not False, reply.get('api_error_status')
    except (ValueError, AttributeError):
        raise Problem('NETWORK')
    if failed:
        if status == 401 or re.search(r'not logged in|/login|authenticat|expired', text, re.I):
            note(app, signed=False)
            raise Problem('CLAUDE_SIGNIN')
        if status == 429 or re.search(r'\blimit\b', text, re.I):
            raise Problem('CLAUDE_LIMIT')
        raise Problem('BUSY' if status in (503, 529) or 'overloaded' in text.lower() else 'NETWORK') from RuntimeError(f'status {status}')
    if not text.strip():
        raise Problem('FORMAT')
    usage = reply.get('usage') or {}
    return text, dict(provider='Claude plan', model=model, out=usage.get('output_tokens', 0),
                      inp=sum(usage.get(name) or 0 for name in ('input_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens')))
