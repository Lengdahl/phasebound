"""Local development only. No directory listing, writes, or arbitrary file access."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json, threading, webbrowser
ROOT=Path(__file__).resolve().parent/'public'
HEADERS=json.loads((ROOT.parent/'headers.json').read_text(encoding='utf-8'))
TYPES={'index.html':'text/html; charset=utf-8','sw.js':'text/javascript; charset=utf-8','manifest.webmanifest':'application/manifest+json','icon-192.png':'image/png','icon-512.png':'image/png','icon-maskable.png':'image/png'}
PORT=8000
class Server(ThreadingHTTPServer):
    daemon_threads=True
    def __init__(self, address, handler):
        self.slots=threading.BoundedSemaphore(16)
        super().__init__(address,handler)
    def process_request(self,request,address):
        if not self.slots.acquire(False): self.shutdown_request(request); return
        try: super().process_request(request,address)
        except BaseException: self.slots.release(); raise
    def process_request_thread(self,request,address):
        try: super().process_request_thread(request,address)
        finally: self.slots.release()
class Handler(BaseHTTPRequestHandler):
    server_version='PhaseboundLocal'; sys_version=''
    def setup(self):
        self.request.settimeout(5); super().setup()
    def log_message(self,*args): pass
    def response(self,status,body,mime='text/plain; charset=utf-8',name=None):
        self.send_response(status)
        for k,v in HEADERS.items():
            if k=='Content-Security-Policy' and name!='index.html':
                v="default-src 'none'; connect-src 'self'; script-src 'none'" if name=='sw.js' else "default-src 'none'"
            self.send_header(k,v)
        self.send_header('Content-Type',mime);self.send_header('Content-Length',str(len(body)));self.end_headers()
        if self.command!='HEAD':self.wfile.write(body)
    def do_GET(self):
        if self.headers.get_all('Host') not in ([f'localhost:{PORT}'],[f'127.0.0.1:{PORT}']):
            self.response(403,b'Invalid host');return
        if self.headers.get('Sec-Fetch-Site')=='cross-site':
            self.response(403,b'Cross-site request denied');return
        name='index.html' if self.path=='/' else self.path.removeprefix('/')
        if self.path not in ['/']+['/'+n for n in TYPES]:self.response(404,b'Not found');return
        f=ROOT/name
        try:
            if f.resolve().parent!=ROOT.resolve() or f.is_symlink() or not f.is_file() or f.stat().st_size>1000000:raise OSError()
            body=f.read_bytes()
        except OSError:self.response(404,b'Not found');return
        self.response(200,body,TYPES[name],name)
    do_HEAD=do_GET
    def deny(self):self.response(405,b'Method not allowed')
    do_POST=do_PUT=do_DELETE=do_PATCH=do_OPTIONS=do_TRACE=do_CONNECT=deny
if __name__=='__main__':
    import sys
    try: server=Server(('127.0.0.1',PORT),Handler)
    except OSError:sys.exit('Port 8000 unavailable. Stop the old local server and try again.')
    print('Phasebound: http://localhost:8000 (local only; Ctrl+C to stop)',flush=True)
    if '--no-browser' not in sys.argv: webbrowser.open('http://localhost:8000')
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:server.server_close()
