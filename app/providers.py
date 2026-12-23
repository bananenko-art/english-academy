import json, os, re, secrets, time, urllib.request, urllib.error, ctypes, base64
from ctypes import wintypes as wt

MODELS = {'OpenAI':'gpt-5.4-mini', 'Claude':'claude-haiku-4-5', 'Gemini':'gemini-helium'}
ENV = {'OpenAI':'OPENAI_API_KEY','Claude':'ANTHROPIC_API_KEY','Gemini':'GEMINI_API_KEY'}
VOICE = 'gpt-realtime-2.1'

class Problem(Exception): pass

class Blob(ctypes.Structure):
    _fields_ = [('size', wt.DWORD), ('data', ctypes.c_void_p)]

def protect(data, decrypt=False):
    data = base64.b64decode(data) if decrypt else data.encode()
    buf = ctypes.create_string_buffer(data)
    src, dst = Blob(len(data), ctypes.addressof(buf)), Blob()
    fn = ctypes.windll.crypt32.CryptUnprotectData if decrypt else ctypes.windll.crypt32.CryptProtectData
    if not fn(ctypes.byref(src), None, None, None, None, 1, ctypes.byref(dst)):
        raise Problem('KEY')
    try:
        value = ctypes.string_at(dst.data, dst.size)
        return value.decode() if decrypt else base64.b64encode(value).decode()
    finally:
        ctypes.windll.kernel32.LocalFree(ctypes.c_void_p(dst.data))

def key(store, p):
    if p not in MODELS: raise Problem('PROVIDER')
    return protect(store[p],True) if store.get(p) else os.environ.get(ENV[p],'')

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*a): return None

def refused(e):
    try: text=e.read(4000)
    except Exception: text=b''
    if e.code==402 or b'credit balance' in text: return Problem('CREDIT')
    return Problem({401:'KEY',403:'DENIED',429:'LIMIT',400:'CONFIG',404:'CONFIG',503:'BUSY',529:'BUSY'}.get(e.code,'NETWORK'))

def post(url, headers, body, ct='application/json', timeout=85):
    if isinstance(body,dict): body=json.dumps(body,ensure_ascii=False).encode()
    try:
        req=urllib.request.Request(url,body,{'Content-Type':ct, **headers})
        with urllib.request.build_opener(NoRedirect).open(req,timeout=timeout) as r:
            return r.read(3_000_000).decode()
    except urllib.error.HTTPError as e:
        raise refused(e)
    except (OSError,TimeoutError): raise Problem('NETWORK')

def valid_model(model):
    if not re.fullmatch(r'[A-Za-z0-9._:-]{1,100}',model): raise Problem('CONFIG')
    return model

def complete(reason):
    # A reply cut off by the output limit is half a document.
    if reason in ('incomplete','max_tokens','budget_exceeded'): raise Problem('FORMAT')
    if reason=='refusal': raise Problem('REFUSED')

def claude_body(model,prompt,limit):
    body=dict(model=model,max_tokens=limit,messages=[{'role':'user','content':prompt}])
    # These models always think first. The strongest keeps its own default effort.
    if re.match(r'claude-(opus|sonnet|haiku)-5',model): body['output_config']={'effort':'medium'}
    return body

def claude_stream(k,body,timeout):
    """A long reply as it is written. Without the stream the connection would wait silently for minutes."""
    headers={'Content-Type':'application/json','x-api-key':k,'anthropic-version':'2023-06-01'}
    # If a safety filter stops a harmless lesson, the service lets another Claude model finish the same request.
    if re.fullmatch(r'claude-(fable-5-[12]|opus-5(-[56])?|sonnet-5-[56])',body['model']):
        headers['anthropic-beta']='server-side-fallback-2026-07-01'
        body={**body,'fallbacks':'default'}
    try:
        req=urllib.request.Request('https://api.anthropic.com/v1/messages',json.dumps({**body,'stream':True},ensure_ascii=False).encode(),headers)
        with urllib.request.build_opener(NoRedirect).open(req,timeout=90) as res: return claude_events(res,time.monotonic()+timeout)
    except urllib.error.HTTPError as e: raise refused(e)
    except (OSError,ValueError): raise Problem('NETWORK')

def claude_events(stream,deadline):
    text,usage,reason,ended=[],{},None,False
    for line in stream:
        if time.monotonic()>deadline: raise Problem('NETWORK')
        if not line.startswith(b'data:'): continue
        event=json.loads(line[5:])
        kind=event.get('type')
        if kind=='message_start': usage.update(event['message'].get('usage') or {})
        elif kind=='content_block_start' and event['content_block'].get('type')=='text': text.append(event['content_block'].get('text',''))
        elif kind=='content_block_delta' and event['delta'].get('type')=='text_delta': text.append(event['delta']['text'])
        elif kind=='message_delta':
            reason=event['delta'].get('stop_reason') or reason
            usage.update({name:n for name,n in (event.get('usage') or {}).items() if n is not None})
        elif kind=='error':
            raise Problem({'overloaded_error':'BUSY','rate_limit_error':'LIMIT'}.get((event.get('error') or {}).get('type'),'NETWORK'))
        elif kind=='message_stop': ended=True
    if not ended: raise Problem('NETWORK')
    return dict(content=[dict(type='text',text=''.join(text))],usage=usage,stop_reason=reason)

def completion(p,model,k,prompt,*,max_output=None,timeout=85):
    if not k: raise Problem('KEY')
    valid_model(model)
    if p=='OpenAI':
        data=json.loads(post('https://api.openai.com/v1/responses',{'Authorization':'Bearer '+k},
           dict(model=model,input=prompt,store=False,text={'format':{'type':'json_object'}},
                **({'max_output_tokens':max_output} if max_output else {})),timeout=timeout))
        complete(data.get('status'))
        content=''.join(part['text'] for item in data['output'] if item['type']=='message'
                        for part in item['content'] if part['type']=='output_text')
    elif p=='Claude':
        if max_output: data=claude_stream(k,claude_body(model,prompt,max_output),timeout)
        else: data=json.loads(post('https://api.anthropic.com/v1/messages',{'x-api-key':k,'anthropic-version':'2023-06-01'},
            claude_body(model,prompt,16000),timeout=timeout))
        complete(data.get('stop_reason'))
        content=''.join(x['text'] for x in data['content'] if x['type']=='text')
    else:
        data=json.loads(post('https://generativelanguage.googleapis.com/v1beta/interactions',
           {'x-goog-api-key':k,'Api-Revision':'2026-05-20'},dict(model=model,input=prompt,store=False,
             **({'generation_config':{'max_output_tokens':max_output}} if max_output else {})),timeout=timeout))
        complete(data.get('status'))
        content=''.join(x['text'] for step in data['steps'] if step['type']=='model_output'
                        for x in step['content'] if x['type']=='text')
    usage=data.get('usage',{})
    cost=dict(provider=p,model=model,inp=usage.get('input_tokens',usage.get('total_input_tokens',0)),
              out=usage.get('output_tokens',usage.get('total_output_tokens',0)))
    return content,cost

def rtc(k,model,instructions,sdp):
    if not k: raise Problem('KEY')
    if not sdp.startswith('v=0') or len(sdp)>80000: raise Problem('FORMAT')
    session={'type':'realtime','model':valid_model(model),'instructions':instructions,
        'audio':{'input':{'transcription':{'model':'gpt-4o-mini-transcribe'},'turn_detection':{'type':'semantic_vad','interrupt_response':True}},
                 'output':{'voice':'marin'}}}
    sep='academy'+secrets.token_hex(12)
    def field(name,value,kind):
        return f'--{sep}\r\nContent-Disposition: form-data; name="{name}"\r\nContent-Type: {kind}\r\n\r\n{value}\r\n'
    body=field('sdp',sdp,'application/sdp')+field('session',json.dumps(session),'application/json')+f'--{sep}--\r\n'
    return post('https://api.openai.com/v1/realtime/calls',{'Authorization':'Bearer '+k},body.encode(),'multipart/form-data; boundary='+sep)

