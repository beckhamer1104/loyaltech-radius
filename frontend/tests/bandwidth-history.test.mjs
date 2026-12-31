import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendBandwidth, bandwidthStats, HISTORY_MS } from '../src/lib/utils/bandwidthHistory.mjs';
const t=Date.parse('2026-12-31T13:00:00Z');
const s=(time,rxBps=1e6,txBps=2e6)=>({timestamp:new Date(time).toISOString(),rxBps,txBps});
test('real samples convert bps to Mbps, ignore duplicate and out-of-order timestamps',()=>{
  let h=appendBandwidth([],s(t),t);
  h=appendBandwidth(h,s(t,4e6),t);
  h=appendBandwidth(h,s(t-5000),t);
  assert.deepEqual(h,[{time:t,rxMbps:1,txMbps:2}]);
});
test('missing intervals are represented as gaps, not fabricated zeros',()=>{
  let h=appendBandwidth([],s(t),t);
  h=appendBandwidth(h,s(t+20000,3e6,0),t+20000);
  assert.deepEqual(h,[{time:t,rxMbps:1,txMbps:2},{time:t+5000,rxMbps:null,txMbps:null},{time:t+20000,rxMbps:3,txMbps:0}]);
  assert.deepEqual(bandwidthStats(h),{rxAvg:2,txAvg:1,rxPeak:3,txPeak:2});
});
test('history is bounded and ignores invalid samples',()=>{
  let h=appendBandwidth([],s(t),t);
  assert.deepEqual(appendBandwidth(h,s(t+5000,-1),t+5000),h);
  assert.deepEqual(appendBandwidth(h,s(t+60000),t),h);
  h=appendBandwidth(h,s(t+HISTORY_MS+1),t+HISTORY_MS+1);
  assert.equal(h.length,1);
  assert.equal(bandwidthStats([]),null);
});
