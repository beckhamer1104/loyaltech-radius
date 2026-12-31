export const POLL_MS = 5000;
export const HISTORY_MS = 30 * 60 * 1000;
export function appendBandwidth(history, sample, now = Date.now()) {
  const time = Date.parse(sample?.timestamp ?? '');
  if (!Number.isFinite(time) || time > now + 30000 || time < now-HISTORY_MS ||
      !Number.isFinite(sample.rxBps) || !Number.isFinite(sample.txBps) || sample.rxBps < 0 || sample.txBps < 0) return history;
  const kept = history.filter(p => p.time >= now-HISTORY_MS);
  const last = kept.at(-1);
  if (last && last.time >= time) return kept;
  const next = [...kept];
  if (last && time-last.time > POLL_MS*3) next.push({time:last.time+POLL_MS,rxMbps:null,txMbps:null});
  next.push({time,rxMbps:sample.rxBps/1e6,txMbps:sample.txBps/1e6});
  return next.slice(-401);
}
export function bandwidthStats(points) {
  const valid = points.filter(p => Number.isFinite(p.rxMbps) && Number.isFinite(p.txMbps));
  if (!valid.length) return null;
  return {
    rxAvg:valid.reduce((a,p)=>a+p.rxMbps,0)/valid.length,
    txAvg:valid.reduce((a,p)=>a+p.txMbps,0)/valid.length,
    rxPeak:Math.max(...valid.map(p=>p.rxMbps)), txPeak:Math.max(...valid.map(p=>p.txMbps)),
  };
}
