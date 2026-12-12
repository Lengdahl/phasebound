"""Re-pin script/style hashes and PWA assets after trusted source edits."""
from pathlib import Path
import hashlib, base64, json, re
root=Path(__file__).resolve().parent
public=root/'public'
def pin(path,pwa):
    s=path.read_text(encoding='utf-8')
    def hashes(tag):
        return ' '.join("'sha256-"+base64.b64encode(hashlib.sha256(x.encode()).digest()).decode()+"'" for x in re.findall(r'<'+tag+r'>(.*?)</'+tag+r'>',s,re.S))
    resource="'self'" if pwa else "'none'"
    policy=f"default-src 'none'; script-src {hashes('script')}; style-src {hashes('style')}; img-src {resource}; manifest-src {resource}; worker-src {resource}; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'"
    s,n=re.subn(r'(<meta http-equiv="Content-Security-Policy" content=")[^"]*(">)',lambda m:m[1]+policy+m[2],s,count=1)
    if n!=1: raise ValueError(f'CSP meta tag missing in {path}')
    path.write_bytes(s.encode('utf-8'));return policy
pin(root/'standalone.html',False)
policy=pin(public/'index.html',True)
assets={f:hashlib.sha256((public/f).read_bytes()).hexdigest() for f in ('index.html','manifest.webmanifest','icon-192.png','icon-512.png','icon-maskable.png')}
worker=(public/'sw.js').read_text(encoding='utf-8')
worker,n=re.subn(r'const HASHES=.*?;',lambda _: 'const HASHES='+json.dumps(assets)+';',worker,count=1)
if n!=1:raise ValueError('Asset hash manifest missing')
worker,n=re.subn(r"const CACHE=PREFIX\+'[^']+';",lambda _:"const CACHE=PREFIX+'"+hashlib.sha256(json.dumps(assets,sort_keys=True).encode()).hexdigest()[:16]+"';",worker,count=1)
if n!=1:raise ValueError('Worker cache version missing')
(public/'sw.js').write_bytes(worker.encode('utf-8'))
headers=json.loads((root/'headers.json').read_text(encoding='utf-8'));headers['Content-Security-Policy']=policy+"; frame-ancestors 'none'"
(root/'headers.json').write_text(json.dumps(headers,indent=2),encoding='utf-8')
(public/'_headers').write_text('/*\n'+''.join('  '+k+': '+v+'\n' for k,v in headers.items() if k!='Content-Security-Policy')+'/index.html\n  Content-Security-Policy: '+headers['Content-Security-Policy']+'\n/\n  Content-Security-Policy: '+headers['Content-Security-Policy']+"\n/sw.js\n  Content-Security-Policy: default-src 'none'; connect-src 'self'; script-src 'none'\n",encoding='utf-8')
print('Integrity hashes refreshed. Run regression tests before release.')
