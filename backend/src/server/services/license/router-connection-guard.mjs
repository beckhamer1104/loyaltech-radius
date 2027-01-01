// Bind authorization to the authenticated RouterOS transport, not to a mutable
// database row or IP. Identity reads use the captured, unguarded transport only;
// ordinary command and stream methods never receive that transport.
export function protectRouterConnection(api, {identify, assertEntitlement, error}) {
  const connect = api.connect.bind(api);
  const write = api.write.bind(api);
  const close = api.close.bind(api);
  let generation = 0, deviceId = null, loggingIn = false, work = null;
  const invalidate = () => { generation++; deviceId = null; loggingIn = false };
  const denied = () => error('ROUTER_LICENSE_REQUIRED','Verifikasi lisensi MikroTik diperlukan.');
  function assertActive() {
    if (!api.connected || !deviceId) throw denied();
    // Recheck expiration and signature before every command, including writes
    // on pooled or cached connections. Never treat a previous success as a lease.
    assertEntitlement(deviceId);
  }
  async function failClosed() {
    invalidate();
    // Some native close calls may wait on a dead socket. Do not delay denial.
    try { Promise.resolve(close()).catch(() => {}); } catch { /* no usable channel */ }
  }
  // Connect is a native EventEmitter operation; a background socket failure
  // is never authorization for the next socket.
  api.on('error', invalidate);
  api.on('close', invalidate);
  api.connect = (...args) => {
    if (work) return work;
    if (api.connected && deviceId) {
      try { assertActive(); return Promise.resolve(api); }
      catch (cause) { void failClosed(); return Promise.reject(cause); }
    }
    const ticket = ++generation;
    deviceId = null;
    loggingIn = true;
    const operation = Promise.resolve().then(async () => {
      try {
        const connected = await connect(...args);
        loggingIn = false;
        if (ticket !== generation || !api.connected) throw denied();
        const identity = await identify({write:(...words) => write(...words)});
        if (!identity || typeof identity.deviceId !== 'string' || !identity.deviceId)
          throw error('DEVICE_ID_UNAVAILABLE','Identitas perangkat MikroTik tidak tersedia.');
        if (ticket !== generation || !api.connected) throw denied();
        assertEntitlement(identity.deviceId);
        deviceId = identity.deviceId;
        return connected;
      } catch (cause) {
        await failClosed();
        throw cause;
      }
    });
    work = operation;
    // Clear only the current connect promise; handles rejection without an
    // unhandled rejected promise from finally().
    const clear = () => { if (work === operation) work = null };
    operation.then(clear, clear);
    return operation;
  };
  api.write = async (...args) => {
    // node-routeros invokes this.write('/login', ...) internally in its
    // RouterOS 6/7 challenge handshake. No other command is permitted.
    if (loggingIn && args[0] === '/login') return write(...args);
    assertActive();
    return write(...args);
  };
  api.close = (...args) => {
    invalidate();
    return close(...args);
  };
  // No current caller uses continuous streams. They would require renewal
  // checks while data is flowing, so explicitly reject them for now.
  for (const name of ['stream','writeStream']) if (typeof api[name] === 'function')
    api[name] = () => { throw error('STREAM_UNSUPPORTED','Streaming MikroTik belum didukung oleh License Guard.'); };
  return api;
}
