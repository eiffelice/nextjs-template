import { useCallback, useEffect, useState } from 'react';

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (typeof options.body === 'string') headers.set('Content-Type', 'application/json');
  const response = await fetch('/api/v1' + path, { ...options, headers });
  const payload = await response.json() as { data?: T; error?: { message: string; fields?: { field: string; message: string }[] } };
  if (!response.ok) {
    const fields = payload.error?.fields?.map((item) => item.field + ' — ' + item.message).join(', ');
    throw new Error([payload.error?.message || 'ทำรายการไม่สำเร็จ', fields].filter(Boolean).join(' · '));
  }
  return payload.data as T;
}
export const post = (body: unknown, method = 'POST'): RequestInit => ({ method, body: JSON.stringify(body) });
export const message = (error: unknown) => error instanceof Error ? error.message : 'เกิดข้อผิดพลาด';
export const field = (data: FormData, key: string) => String(data.get(key) ?? '').trim();
export const optionalNumber = (data: FormData, key: string) => field(data, key) ? Number(field(data, key)) : null;

export function useLoad<T>(path: string | null) {
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: !!path });
  const [round, setRound] = useState(0);
  const refresh = useCallback(() => setRound((value) => value + 1), []);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    request<T>(path, { signal: controller.signal }).then((data) => {
      if (!controller.signal.aborted) setState({ data, loading: false });
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setState({ error: message(error), loading: false });
    });
    return () => controller.abort();
  }, [path, round]);
  return { ...state, refresh };
}
