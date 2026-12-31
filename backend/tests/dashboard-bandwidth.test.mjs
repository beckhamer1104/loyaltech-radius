import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BandwidthBusy, createBandwidthCoordinator, parseInterfaces, parseTraffic, validInterfaceName } from '../src/server/services/mikrotik/dashboard-bandwidth-core.mjs';

test('real RouterOS fields: RX and TX in bits/s, including zero and explicit units', () => {
  assert.deepEqual(parseTraffic([{name:'ether5','rx-bits-per-second':'12000000','tx-bits-per-second':'0'}],'ether5'),{rxBps:12000000,txBps:0});
  assert.deepEqual(parseTraffic([{name:'ether1','rx-bits-per-second':'1.2 Mbps','tx-bits-per-second':'512 kbps'}],'ether1'),{rxBps:1200000,txBps:512000});
});
test('reject unexpected, absent or invalid traffic instead of reporting fake zeros', () => {
  for (const rows of [[],[{name:'other','rx-bits-per-second':'1','tx-bits-per-second':'2'}],[{name:'ether5'}],[{name:'ether5','rx-bits-per-second':'NaN','tx-bits-per-second':'0'}],[{name:'ether5','rx-bits-per-second':'-1','tx-bits-per-second':'0'}]]) assert.throws(()=>parseTraffic(rows,'ether5'));
  for (const name of ['','all','ALL','ether1,ether2','*1',' x','x\n']) assert.equal(validInterfaceName(name),false);
  assert.equal(validInterfaceName('ether5 - ISP Starlink'),true);
});
test('list persistent interfaces, including down or disabled, ignoring dynamic entries', () => {
  assert.deepEqual(parseInterfaces([{name:'ether10',running:'false',disabled:'true'},{name:'ether2',running:'true',type:'ether'},{name:'pppoe-user',dynamic:'true'},{name:'all'}]),[
    {name:'ether2',running:true,disabled:false,type:'ether'},{name:'ether10',running:false,disabled:true,type:''}
  ]);
});
test('polling deduplicates in-flight and cached samples; blocks alternate interface for one router', async () => {
  let now=10000, calls=0, settle;
  const c=createBandwidthCoordinator({now:()=>now});
  const loader=()=>{calls++;return new Promise(r=>settle=r)};
  const a=c.read('A','ether5',loader), b=c.read('A','ether5',loader);
  await assert.rejects(c.read('A','ether1',loader),BandwidthBusy);
  settle({rxBps:4}); assert.deepEqual(await a,await b);
  assert.deepEqual(await c.read('A','ether5',loader),{rxBps:4});assert.equal(calls,1);
  await assert.rejects(c.read('A','ether1',loader),BandwidthBusy);
  now+=5001; assert.equal(await c.read('A','ether1',()=>9),9);
});
test('two routers maximum concurrently, and failed sampling has cooldown', async () => {
  let now=10000, resolveA, resolveB;
  const c=createBandwidthCoordinator({now:()=>now});
  const a=c.read('A',null,()=>new Promise(r=>resolveA=r));
  const b=c.read('B',null,()=>new Promise(r=>resolveB=r));
  await assert.rejects(c.read('C',null,()=>0),BandwidthBusy);
  resolveA([]);resolveB([]);await Promise.all([a,b]);
  let calls=0;const fail=()=>{calls++;throw Error('unreachable')};
  await assert.rejects(c.read('C','ether1',fail),/unreachable/);
  await assert.rejects(c.read('C','ether1',fail),/unreachable/);assert.equal(calls,1);
  now+=5001;assert.equal(await c.read('C','ether1',()=>1),1);
});
