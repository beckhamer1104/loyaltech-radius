// UI gate; server-side authorization is still mandatory for direct API access.
export function isAdminEntryPath(pathname) {
  return pathname === '/admin' || pathname.startsWith('/admin/');
}

export async function readActivationState({backendUrl,request=fetch,timeoutMs=3000}) {
  let timer;
  const controller = new AbortController();
  try {
    const url = new URL(backendUrl);
    if (!['http:','https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash)
      return 'unavailable';
    const endpoint = new URL('/api/license/status',url);
    const pending = (async () => {
      const response = await request(endpoint.toString(),{
        cache:'no-store', redirect:'error', signal:controller.signal,
        headers:{Accept:'application/json'},
      });
      if (!response.ok) return 'unavailable';
      const data = await response.json();
      if (typeof data?.configured !== 'boolean' || typeof data?.active !== 'boolean') return 'unavailable';
      return data.configured && data.active ? 'active' : 'inactive';
    })();
    return await Promise.race([pending,new Promise(resolve => {
      timer=setTimeout(()=>{resolve('unavailable');controller.abort();},timeoutMs);
    })]);
  } catch {
    return 'unavailable';
  } finally {
    clearTimeout(timer);
  }
}
