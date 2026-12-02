export async function connectLocalService() {
  if (location.protocol !== 'http:' || location.hostname !== '127.0.0.1' ||
      !new URLSearchParams(location.search).has('local-service-test')) return null;
  const endpoint = '/__rpm/';
  const request = async (path, data) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);
    try {
      const response = await fetch(endpoint + path, { cache: 'no-store', credentials: 'same-origin',
        signal: controller.signal, ...(data === undefined ? {} : { method: 'POST',
          headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }) });
      const reply = await response.json();
      if (!response.ok) throw new Error(reply.error || 'The local invite is invalid or expired.');
      return reply;
    } finally { clearTimeout(timeout); }
  };
  const initial = await request('status').catch(() => null);
  if (initial?.mode !== 'local-test') return null;
  return { initial, status: () => request('status'), login: code => request('login', { code }),
    logout: () => request('logout', {}),
    verified: job => request('handoff', job), simulateHandoff: format =>
      request('synthetic', { id: crypto.randomUUID(), format, mode: 'synthetic' }) };
}
