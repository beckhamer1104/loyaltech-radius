import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { protectRouterConnection } from '../src/server/services/license/router-connection-guard.mjs';

const idA='router-device-a', idB='router-device-b';
class FakeRouter extends EventEmitter {
  constructor(id) { super(); this.id=id; this.connected=false; this.commands=[]; this.closed=0 }
  async connect() {
    // Match native node-routeros handshake: this.write is used before connected.
    await this.write('/login',['=name=demo','=password=example']);
    this.connected=true;
    return this;
  }
  async write(command, ...params) {
    this.commands.push([command,...params]);
    if(command==='/identity') return [{deviceId:this.id}];
    return [{ok:true}];
  }
  async close() { this.connected=false; this.closed++; this.emit('close'); return this }
  stream() { throw Error('raw stream must never run') }
}
function guarded(api, licenses) {
  return protectRouterConnection(api,{
    identify:async reader=>(await reader.write('/identity'))[0],
    assertEntitlement:id=>{ if(!licenses.has(id)) throw Object.assign(new Error('Denied'),{code:'UNLICENSED'}) },
    error:(code,message)=>Object.assign(new Error(message),{code}),
  });
}
test('raw handshake and identity only before authorization; unknown device never receives management command',async()=>{
  const api=guarded(new FakeRouter(idB),new Set([idA]));
  await assert.rejects(api.write('/ppp/secret/add'),{code:'ROUTER_LICENSE_REQUIRED'});
  await assert.rejects(api.connect(),{code:'UNLICENSED'});
  await assert.rejects(api.write('/ip/hotspot/user/add'),{code:'ROUTER_LICENSE_REQUIRED'});
  assert.deepEqual(api.commands.map(c=>c[0]),['/login','/identity']);
  assert.ok(api.closed>0);
});
test('same connection checks entitlement again before each command, so expiry cannot reuse previously successful socket',async()=>{
  const licenses=new Set([idA]),api=guarded(new FakeRouter(idA),licenses);
  await api.connect(); await api.write('/ppp/secret/add');
  licenses.delete(idA);
  await assert.rejects(api.write('/ppp/active/remove'),{code:'UNLICENSED'});
  assert.deepEqual(api.commands.map(c=>c[0]),['/login','/identity','/ppp/secret/add']);
  assert.throws(()=>api.stream(),{code:'STREAM_UNSUPPORTED'});
});
test('a licensed router remains accessible while another is not licensed',async()=>{
  const licenses=new Set([idA]),a=guarded(new FakeRouter(idA),licenses),b=guarded(new FakeRouter(idB),licenses);
  await assert.rejects(b.connect(),{code:'UNLICENSED'});
  await a.connect(); await a.write('/interface/print');
  assert.deepEqual(a.commands.map(c=>c[0]),['/login','/identity','/interface/print']);
});
test('a new connection re-verifies identity and an error invalidates command authority',async()=>{
  const api=guarded(new FakeRouter(idA),new Set([idA]));
  await api.connect(); api.emit('error',new Error('socket error'));
  await assert.rejects(api.write('/interface/print'),{code:'ROUTER_LICENSE_REQUIRED'});
  await api.close(); api.id=idB;
  await assert.rejects(api.connect(),{code:'UNLICENSED'});
});
test('a close racing in-flight identity cannot revive authorization',async()=>{
  const api=new FakeRouter(idA);
  let release, started;
  const ready=new Promise(r=>started=r), pending=new Promise(r=>release=r);
  protectRouterConnection(api,{
    identify:async ()=>{ started(); await pending; return {deviceId:idA} },
    assertEntitlement(){}, error:(code,message)=>Object.assign(new Error(message),{code}),
  });
  const conn=api.connect();await ready;await api.close();release();
  await assert.rejects(conn,{code:'ROUTER_LICENSE_REQUIRED'});
  await assert.rejects(api.write('/ip/hotspot/active/remove'),{code:'ROUTER_LICENSE_REQUIRED'});
});
