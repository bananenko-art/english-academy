"""Public loopback client for Sign in with ChatGPT. Never uses API keys."""
import base64, hashlib, http.client, json, secrets, threading, time, uuid, urllib.request, urllib.error
from urllib.parse import urlencode, urlsplit
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from providers import NoRedirect, Problem, protect

ISSUER='https://auth.openai.com'
RESOURCE='https://api.openai.com/v1'
SCOPE='chatgpt.tokens.use.direct'
DYNAMIC='dynamic_agent_client'
guard=threading.RLock()
pending={}
metadata={}

def request(url,form=None,token=None,body=None,timeout=100):
    headers={'Accept':'application/json'}
    data=None
    if form is not None:
        data=urlencode(form).encode('ascii')
        headers['Content-Type']='application/x-www-form-urlencoded'
    if token:
        headers['Authorization']='Bearer '+token
    if body is not None:
        data=json.dumps(body,ensure_ascii=False).encode()
        headers.update({'Content-Type':'application/json','Accept':'text/event-stream'})
    try:
        req=urllib.request.Request(url,data,headers)
        with urllib.request.build_opener(NoRedirect).open(req,timeout=timeout if body else 18) as res:
            # The socket limit applies to each read. A stream that never ends is stopped separately.
            if body is not None: return consume(res,time.monotonic()+2*timeout)
            raw=res.read(1000000)
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        try:
            err=json.loads(e.read(12000)).get('error')
            code=err.get('code') if isinstance(err,dict) else err
        except Exception: code=''
        if code in ('invalid_grant','invalid_client','invalid_token') or e.code==401: raise Problem('SIGNIN')
        if code=='subscription_sharing_usage_limit_exceeded' or e.code==429: raise Problem('LIMIT')
        if code=='subscription_sharing_usage_unavailable' or e.code==403: raise Problem('INELIGIBLE')
        raise Problem('CONFIG' if e.code in (400,404) else 'NETWORK')
    except (OSError,ValueError,http.client.HTTPException): raise Problem('NETWORK')

def consume(stream,deadline=None):
    chunks=[]
    for line in stream:
        if deadline and time.monotonic()>deadline: raise Problem('NETWORK') from RuntimeError('reply took too long')
        if not line.startswith(b'data:'): continue
        data=line[5:].strip()
        if not data or data==b'[DONE]': continue
        event=json.loads(data)
        kind=event.get('type')
        response=event.get('response',{})
        if kind=='response.output_text.delta': chunks.append(event['delta'])
        if kind=='response.completed':
            if response.get('status','completed')!='completed': raise Problem('FORMAT' if response.get('status')=='incomplete' else 'NETWORK')
            text=''.join(chunks) or ''.join(p['text'] for msg in response.get('output',[]) if msg.get('type')=='message'
                for p in msg.get('content',[]) if p.get('type')=='output_text')
            if not text: raise Problem('FORMAT')
            return text,response.get('usage') or {}
        if kind in ('response.failed','response.incomplete','error'):
            code=(response.get('error') or event.get('error') or event).get('code')
            if code=='subscription_sharing_usage_limit_exceeded': raise Problem('LIMIT')
            if code=='subscription_sharing_usage_unavailable': raise Problem('INELIGIBLE')
            raise Problem('FORMAT' if kind=='response.incomplete' else 'NETWORK') from RuntimeError(f'{kind} {code}')
    raise Problem('NETWORK') from RuntimeError('reply ended early')

def discover():
    if not metadata:
        config=request(ISSUER+'/.well-known/openid-configuration')
        if config.get('issuer')!=ISSUER: raise Problem('SIGNIN')
        for field in ['token_endpoint','authorization_endpoint','jwks_uri','revocation_endpoint']:
            u=urlsplit(config[field])
            if u.scheme!='https' or u.netloc!='auth.openai.com': raise Problem('SIGNIN')
        metadata.update(config)
    return metadata

def decode(text):
    return base64.urlsafe_b64decode(text+'='*(-len(text)%4))

def verify(raw,client,nonce):
    try:
        header,payload,sig=raw.split('.')
        h=json.loads(decode(header))
        if h.get('alg')!='RS256' or not h.get('kid'): raise ValueError()
        keys=request(discover()['jwks_uri'])['keys']
        key=next(j for j in keys if j.get('kid')==h['kid'] and j.get('kty')=='RSA'
                 and j.get('use','sig')=='sig' and j.get('alg','RS256')=='RS256')
        n=int.from_bytes(decode(key['n']),'big')
        e=int.from_bytes(decode(key['e']),'big')
        rsa.RSAPublicNumbers(e,n).public_key().verify(decode(sig),(header+'.'+payload).encode('ascii'),padding.PKCS1v15(),hashes.SHA256())
        claims=json.loads(decode(payload))
        audience=claims['aud']
        if not isinstance(audience,list): audience=[audience]
        if claims['iss']!=ISSUER or client not in audience or not claims.get('sub'): raise ValueError()
        if len(audience)>1 and claims.get('azp')!=client: raise ValueError()
        if 'azp' in claims and claims['azp']!=client: raise ValueError()
        if claims['exp']<=time.time() or claims.get('nbf',0)>time.time()+30: raise ValueError()
        if nonce and not secrets.compare_digest(claims['nonce'],nonce): raise ValueError()
        return claims
    except Problem: raise
    except Exception: raise Problem('SIGNIN')

class Plan:
    def __init__(self,get,put,origin):
        self.get,self.put,self.callback=get,put,origin+'/auth/callback'

    def read(self):
        value=self.get('plan_session')
        return json.loads(protect(value,True)) if value else {}

    def write(self,session):
        self.put('plan_session',protect(json.dumps(session)))
        self.put('plan_display',dict(connected=bool(session.get('access_token') and SCOPE in session.get('scope','').split()),
            email=session.get('email',''),models=session.get('models',[]),model=session.get('model','')))

    def status(self): return self.get('plan_display',{'connected':False,'models':[]})

    def start(self,new=False):
        with guard:
            host=self.get('plan_host')
            if not host:
                host='urn:uuid:'+str(uuid.uuid4())
                self.put('plan_host',host)
            old={} if new else self.read()
            client=old.get('client_id') or self.get('plan_registration') if not new else None
            state=secrets.token_urlsafe(32)
            verifier=secrets.token_urlsafe(56)
            challenge=base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip('=')
            nonce=secrets.token_urlsafe(32)
            params=dict(client_id=client or DYNAMIC,ext_agent_host_id=host,redirect_uri=self.callback,response_type='code',
                scope='openid profile email offline_access resource.invoke '+SCOPE,resource=RESOURCE,state=state,
                nonce=nonce,code_challenge_method='S256',code_challenge=challenge)
            if not client: params['agent_name_hint']='English Academy'
            url=discover()['authorization_endpoint']+'?'+urlencode(params)
            pending.clear()
            pending[state]=(time.monotonic()+900,client,nonce,verifier,old.get('sub'))
            return dict(url=url)

    def callback_result(self,params):
        with guard:
            attempt=pending.pop(params.get('state'),None)
            if not attempt or attempt[0]<time.monotonic(): raise Problem('SIGNIN')
            if params.get('error'): raise Problem('CANCELLED')
            _,saved,nonce,verifier,sub=attempt
            client=params.get('client_id',saved)
            if not params.get('code') or not client or client==DYNAMIC or (saved and saved!=client):
                raise Problem('SIGNIN')
            if not self.get('plan_session'): self.put('plan_registration',client)
            tokens=request(discover()['token_endpoint'],form=dict(grant_type='authorization_code',client_id=client,
                code=params['code'],code_verifier=verifier,redirect_uri=self.callback,resource=RESOURCE))
            identity=verify(tokens.get('id_token',''),client,nonce)
            if sub and sub!=identity['sub']: raise Problem('SIGNIN')
            session=dict(client_id=client,sub=identity['sub'],email=identity.get('email',''),models=[])
            self.update(session,tokens)
            self.put('plan_registration',client)
            self.catalogue(session)

    def update(self,s,tokens):
        if tokens.get('token_type','Bearer').lower()!='bearer' or not tokens.get('access_token'): raise Problem('SIGNIN')
        for field in ('access_token','id_token','refresh_token','scope'):
            if field in tokens:s[field]=tokens[field]
        if SCOPE not in s.get('scope','').split(): raise Problem('INELIGIBLE')
        s['expires']=time.time()+int(tokens.get('expires_in',3600))
        self.write(s)

    def ready(self):
        s=self.read()
        if not s.get('access_token') or SCOPE not in s.get('scope','').split(): raise Problem('SIGNIN')
        if s.get('expires',0)<=time.time()+90:
            if not s.get('refresh_token'): raise Problem('SIGNIN')
            tokens=request(discover()['token_endpoint'],form=dict(grant_type='refresh_token',
                client_id=s['client_id'],refresh_token=s['refresh_token'],resource=RESOURCE))
            if tokens.get('id_token') and verify(tokens['id_token'],s['client_id'],None)['sub']!=s['sub']: raise Problem('SIGNIN')
            self.update(s,tokens)
        return s

    def catalogue(self,s):
        data=request(RESOURCE+'/models',token=s['access_token'])
        models=[dict(id=m['slug'],name=m.get('display_name') or m['slug'])
            for m in data.get('models',[]) if m.get('visibility')=='list' and m.get('slug')]
        if not models: raise Problem('INELIGIBLE')
        s['models']=models
        if s.get('model') not in [m['id'] for m in models]: s['model']=models[0]['id']
        self.write(s)

    def select(self,model):
        with guard:
            s=self.ready()
            if model:
                if model not in [m['id'] for m in s.get('models',[])]: raise Problem('CONFIG')
                s['model']=model
                self.write(s)
            else:self.catalogue(s)
            return self.status()

    def disconnect(self):
        with guard:
            pending.clear()
            s=self.read()
            revoked=True
            if s.get('refresh_token'):
                for delay in [0,1]:
                    time.sleep(delay)
                    try:
                        request(discover()['revocation_endpoint'],form=dict(token=s['refresh_token'],
                            token_type_hint='refresh_token',client_id=s['client_id']))
                        revoked=True
                        break
                    except Exception: revoked=False
            self.write({k:s[k] for k in ('sub','client_id') if k in s})
            return {'revoked':revoked}

    def complete(self,prompt,timeout=100,model=None):
        with guard:
            s=self.ready()
            if not s.get('model'): self.catalogue(s)
        model=model or s['model']
        body=dict(model=model,input=[dict(role='user',content=prompt)],stream=True,store=False)
        text,usage=request(RESOURCE+'/responses',token=s['access_token'],body=body,timeout=timeout)
        return text,dict(provider='ChatGPT',model=model,inp=usage.get('input_tokens',0),out=usage.get('output_tokens',0))

