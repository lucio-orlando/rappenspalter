import type { ErrorCode } from '@rappen/core'

export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode | 'offline',
    readonly status: number,
  ) {
    super(code)
  }
}

/** Told when the server does not know this session any more. Here, because not every request is a query or a mutation. */
let ended = () => {}
export const onSessionEnd = (tell: () => void) => void (ended = tell)

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const isForm = body instanceof FormData
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: { ...(method === 'GET' ? {} : { 'x-rappen': '1' }), ...(body && !isForm ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body: isForm ? body : JSON.stringify(body) } : {}),
    })
  } catch {
    throw new ApiError('offline', 0)
  }
  if (!response.ok) {
    // A gateway answers without our code when the api is down.
    const code = (await response.json().catch(() => null))?.code as ErrorCode | undefined
    if (code === 'signed-out') ended()
    throw new ApiError(code ?? 'offline', response.status)
  }
  return (response.status === 204 ? undefined : await response.json()) as T
}

export const api = {
  get: <T>(path: string) => call<T>('GET', path),
  post: <T = void>(path: string, body?: unknown) => call<T>('POST', path, body),
  put: <T = void>(path: string, body: unknown) => call<T>('PUT', path, body),
  delete: <T = void>(path: string) => call<T>('DELETE', path),
}
