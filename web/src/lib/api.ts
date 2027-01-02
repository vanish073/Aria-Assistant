export async function api<T>(path: string, { method = 'GET', body }: { method?: string; body?: unknown } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error('Can’t reach the Aria server');
  }
  if (response.status === 401) {
    location.href = '/'; // the session ended
    throw new Error('Signed out');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Something went wrong (${response.status})`);
  return data as T;
}

export const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong');
