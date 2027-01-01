#!/usr/bin/env python3
"""Loopback synthetic status + screenshot proxy, used ONLY by CI smoke tests."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.request import Request,urlopen
from urllib.error import HTTPError
from urllib.parse import urlsplit
import json,sys

state=Path(sys.argv[1])
mode=sys.argv[2] if len(sys.argv)>2 else 'remote'
prefix='/salfanet' if mode=='remote' else ''
front_port=3010
machine_id='0'*64

class Fixture(BaseHTTPRequestHandler):
    def log_message(self,*args):
        pass
    def send_json(self,data,code=200):
        body=json.dumps(data).encode()
        self.send_response(code)
        self.send_header('Content-Type','application/json')
        self.send_header('Content-Length',str(len(body)))
        self.send_header('Cache-Control','no-store')
        self.end_headers()
        self.wfile.write(body)
    def do_GET(self):
        path=urlsplit(self.path).path
        if path in ('/api/license/status',prefix+'/api/license/status'):
            value=state.read_text().strip()
            if value=='unavailable':
                return self.send_json({'error':'fixture unavailable'},503)
            return self.send_json({'machineId':machine_id,'configured':True,'active':value=='active'})
        if path in ('/api/public/company',prefix+'/api/public/company','/api/company/info',prefix+'/api/company/info'):
            return self.send_json({'company':{'name':'LoyalTech Radius','logo':None},'success':True})
        if self.server.server_port==3001:
            return self.send_json({'error':'Unknown fixture path'},404)
        # Browser screenshot from an actual rendered build; only the status/company
        # endpoints are simulated, so no credentials or live infrastructure is used.
        if not self.path.startswith('/') or self.path.startswith('//'):
            return self.send_json({'error':'Unsupported path'},400)
        req=Request('http://127.0.0.1:'+str(front_port)+self.path,
                    headers={'Accept-Encoding':'identity','Host':'localhost:3011'})
        try:
            response=urlopen(req,timeout=15)
        except HTTPError as e:
            response=e
        except Exception:
            return self.send_json({'error':'Frontend unreachable'},502)
        with response:
            body=response.read()
            self.send_response(response.code)
            for key,value in response.headers.items():
                if key.lower() not in ['transfer-encoding','connection','content-length','date','server']:
                    self.send_header(key,value)
            self.send_header('Content-Length',str(len(body)))
            self.end_headers()
            self.wfile.write(body)

# Bind both test listeners before announcing readiness; fail instead of using a
# potentially unrelated service if ports are unexpectedly occupied.
backend=ThreadingHTTPServer(('127.0.0.1',3001),Fixture)
proxy=ThreadingHTTPServer(('127.0.0.1',3011),Fixture)
Thread(target=backend.serve_forever,daemon=True).start()
Path(str(state)+'.ready').touch()
proxy.serve_forever()
