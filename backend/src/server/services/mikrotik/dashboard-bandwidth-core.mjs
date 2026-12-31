// Pure parsing and bounded request coordination, exercised without a router.
export function validInterfaceName(name) {
  return typeof name === 'string' && name.length > 0 && name.length <= 128 &&
    name === name.trim() && !/[\u0000-\u001f\u007f,*]/.test(name) && name.toLowerCase() !== 'all';
}

function truth(value) { return value === true || value === 'true' || value === 'yes'; }

export function parseInterfaces(rows) {
  if (!Array.isArray(rows)) throw new Error('Invalid interface response');
  const out = new Map();
  for (const row of rows) {
    if (!row || !validInterfaceName(row.name) || truth(row.dynamic)) continue;
    out.set(row.name, {
      name: row.name,
      type: typeof row.type === 'string' ? row.type.slice(0, 64) : '',
      running: truth(row.running),
      disabled: truth(row.disabled),
    });
    if (out.size >= 256) break;
  }
  return [...out.values()].sort((a,b) => a.name.localeCompare(b.name, undefined, {numeric:true}));
}

function rate(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return value;
  if (typeof value !== 'string') throw new Error('Missing bitrate');
  // RouterOS API normally returns integer bps; accept explicit unit strings too.
  const m = value.trim().match(/^(\d+(?:\.\d+)?)\s*([kmg]?)\s*(?:bps)?$/i);
  if (!m) throw new Error('Invalid bitrate');
  const factor = { '':1, k:1000, m:1000000, g:1000000000 }[m[2].toLowerCase()];
  const n = Number(m[1]) * factor;
  if (!Number.isFinite(n) || n < 0) throw new Error('Invalid bitrate');
  return n;
}

export function parseTraffic(rows, name) {
  if (!validInterfaceName(name) || !Array.isArray(rows) || rows.length !== 1 || rows[0]?.name !== name) {
    throw new Error('Unexpected interface response');
  }
  return { rxBps: rate(rows[0]['rx-bits-per-second']), txBps: rate(rows[0]['tx-bits-per-second']) };
}

export class BandwidthBusy extends Error {}

// One request per router at a time, max two routers at once per backend process.
// Same-key callers share a request and completed samples for five seconds.
export function createBandwidthCoordinator({ now = Date.now, maxEntries = 128, maxConcurrent = 2, sampleTtl = 5000, listTtl = 60000, failureTtl = 5000 } = {}) {
  const cache = new Map();
  const pending = new Map();
  const lastSample = new Map();
  function prune(t) {
    for (const [k,v] of cache) if (v.expires <= t) cache.delete(k);
    for (const [k,v] of lastSample) if (v <= t) lastSample.delete(k);
  }
  function boundedSet(map,k,v) {
    if (!map.has(k) && map.size >= maxEntries) map.delete(map.keys().next().value);
    map.set(k,v);
  }
  async function read(routerId, interfaceName, load) {
    const key = JSON.stringify([routerId, interfaceName ?? null]);
    const t = now();
    prune(t);
    const saved = cache.get(key);
    if (saved) {
      if (saved.error) throw saved.error;
      return saved.value;
    }
    const active = pending.get(routerId);
    if (active) {
      if (active.key === key) return active.promise;
      throw new BandwidthBusy('Router sedang dipantau');
    }
    if (pending.size >= maxConcurrent || (interfaceName != null && lastSample.has(routerId))) {
      throw new BandwidthBusy('Pemantauan sedang sibuk');
    }
    if (interfaceName != null) boundedSet(lastSample,routerId,t+sampleTtl);
    const promise = Promise.resolve().then(load).then(value => {
      boundedSet(cache,key,{value,expires:now()+(interfaceName==null?listTtl:sampleTtl)});
      return value;
    }, error => {
      boundedSet(cache,key,{error,expires:now()+failureTtl});
      throw error;
    }).finally(() => pending.delete(routerId));
    pending.set(routerId,{key,promise});
    return promise;
  }
  return { read };
}
