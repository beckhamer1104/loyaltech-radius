import {test} from 'node:test';
import assert from 'node:assert/strict';
import {isAdminEntryPath,readActivationState} from '../src/lib/license/activation-policy.mjs';
import {readFileSync} from 'node:fs';

const backendUrl='http://127.0.0.1:3001';

test('activation protects login & all admin paths without intercepting other portals',()=>{
  for(const path of ['/admin','/admin/','/admin/login','/admin/settings/license'])
    assert.equal(isAdminEntryPath(path),true,path);
  for(const path of ['/','/activate','/agent','/pelanggan','/admin-not-an-admin-route','/api/admin/auth/verify'])
    assert.equal(isAdminEntryPath(path),false,path);
});
test('makes a noncached status-only request to trusted backend',async()=>{
  const state=await readActivationState({backendUrl,request:async(url,options)=>{
    assert.equal(url,backendUrl+'/api/license/status');
    assert.equal(options.cache,'no-store');
    assert.equal(options.redirect,'error');
    assert.ok(options.signal instanceof AbortSignal);
    return Response.json({configured:true,active:true});
  }});
  assert.equal(state,'active');
});
test('entitlement missing, inactive, unconfigured, malformed, or backend error fail closed',async()=>{
  for (const [body,expected] of [
    [{configured:true,active:false},'inactive'],
    [{configured:false,active:true},'inactive'],
    [{configured:'true',active:true},'unavailable'],
    [{configured:true},'unavailable'],
    [null,'unavailable']
  ]) assert.equal(await readActivationState({backendUrl,request:async()=>Response.json(body)}),expected);
  assert.equal(await readActivationState({backendUrl,request:async()=>new Response('failure',{status:503})}),'unavailable');
  assert.equal(await readActivationState({backendUrl,request:async()=>new Response('<html>')}),'unavailable');
  assert.equal(await readActivationState({backendUrl,request:async()=>{throw Error('offline')}}),'unavailable');
  assert.equal(await readActivationState({backendUrl,request:()=>new Promise(()=>{}),timeoutMs:10}),'unavailable');
  assert.equal(await readActivationState({backendUrl:'file:///etc/passwd'}),'unavailable');
});
test('middleware executes activation gate before public login allowance; direct admin auth guarded',()=>{
  const source=readFileSync(new URL('../src/middleware.ts',import.meta.url),'utf8');
  assert.ok(source.indexOf("if (activationState !== 'active')")>0);
  assert.ok(source.indexOf("if (activationState !== 'active')")<source.indexOf('if (isPublic(pathname))'));
  for (const name of ['pre-login','verify','verify-2fa']) {
    const route=readFileSync(new URL('../../backend/src/app/api/admin/auth/'+name+'/route.ts',import.meta.url),'utf8');
    assert.ok(route.indexOf('if (denied) return denied;')>0);
    assert.ok(route.indexOf('if (denied) return denied;')<route.indexOf('await req.json()'));
  }
});
