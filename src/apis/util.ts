import { pathcat } from 'pathcat'

import { FetchLimiter, type QueueOptions } from '../utils/FetchLimit'

type Params = Record<string, string | number | boolean | undefined>

export type RequestOptions = QueueOptions

/**
 * Structured error for non-2xx HTTP responses or non-zero OKX business codes
 * (such as `50011` rate limit). Throwing here instead of returning the raw
 * error body lets every caller distinguish a failed fetch from an empty series.
 */
export class OkxApiError extends Error {
  readonly path: string
  readonly status?: number
  readonly code?: string

  constructor(
    message: string,
    { path, status, code }: { path: string; status?: number; code?: string },
  ) {
    super(message)
    this.name = 'OkxApiError'
    this.path = path
    this.status = status
    this.code = code
  }
}

export const isAbortError = (error: unknown): boolean =>
  error instanceof Error && error.name === 'AbortError'

/**
 * OKX serves `access-control-allow-origin` on `market/` and `public/`, so those
 * go straight to the exchange and never touch our own host.
 */
const directBase = 'https://www.okx.com/api/v5'

/**
 * `rubik/` serves no CORS header, so it has to be bounced off our own origin.
 * A rewrite carries it the rest of the way — `vercel.json` in production,
 * `server.proxy` in dev — which keeps it off any serverless function.
 */
const proxyBase = '/okx'

/**
 * Guard against sockets half-closed during display sleep hanging a FetchLimiter
 * queue indefinitely. Uses AbortController rather than AbortSignal.timeout for
 * Safari 15 compatibility.
 */
const FETCH_TIMEOUT_MS = 15_000

const get = async <T>(
  base: string,
  path: string,
  params?: Params,
  signal?: AbortSignal,
): Promise<T> => {
  const controller = new AbortController()
  const onExternalAbort = () => controller.abort()

  if (signal) {
    if (signal.aborted) {
      controller.abort()
    } else {
      signal.addEventListener('abort', onExternalAbort, { once: true })
    }
  }

  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const res = await fetch(pathcat(base, path, params ?? {}), {
      signal: controller.signal,
    })
    if (!res.ok) {
      throw new OkxApiError(`OKX HTTP ${res.status} on ${path}`, {
        path,
        status: res.status,
      })
    }
    const body = (await res.json()) as {
      code?: string
      msg?: string
      data?: T
    }
    if (body?.code === '0') {
      return body.data as T
    }
    throw new OkxApiError(
      `OKX API error ${body?.code ?? 'unknown'} on ${path}: ${body?.msg ?? ''}`.trim(),
      {
        path,
        status: res.status,
        code: body?.code,
      },
    )
  } finally {
    clearTimeout(timeoutId)
    signal?.removeEventListener('abort', onExternalAbort)
  }
}

export const okxGet = <T = unknown>(
  path: string,
  params?: Params,
  options?: RequestOptions,
): Promise<T> => get<T>(directBase, path, params, options?.signal)

/**
 * Spacing between two requests to the same statistics path. The exchange allows
 * five every two seconds there, so four is the whole of the margin — enough that
 * a slow round trip or a retry cannot tip a walk of the watchlist over the line.
 *
 * The cost is paid by a cold start and nowhere else: a symbol's series arrives
 * half a second later than it might have, on readings that are then polled every
 * five minutes. What it buys is the pass that fills a board never being the pass
 * that gets it rate limited — which is not hypothetical, a watchlist of three
 * was already drawing a 429 on the mount pass.
 */
const PROXY_INTERVAL_MS = 500

/**
 * One queue per path, because the allowance is per path. Held in a map rather
 * than declared per endpoint so that a statistics call added later is paced
 * without anyone having to remember to pace it.
 */
const limiters = new Map<
  string,
  FetchLimiter<[Params | undefined, AbortSignal | undefined], unknown>
>()

/**
 * Generic in the payload because the queue cannot be: one map holds the limiter
 * for every path, so what comes back off it is only as good as the annotation
 * the caller puts on it — which is the same trade the direct getter makes, where
 * the parsed body arrives untyped and each endpoint names its own rows.
 */
export const okxProxyGet = <T>(
  path: string,
  params?: Params,
  options?: RequestOptions,
): Promise<T> => {
  let limiter = limiters.get(path)
  if (!limiter) {
    limiter = new FetchLimiter(
      (queued: Params | undefined, signal: AbortSignal | undefined) =>
        get(proxyBase, path, queued, signal),
      PROXY_INTERVAL_MS,
    )
    limiters.set(path, limiter)
  }
  return limiter.enqueue([params, options?.signal], options) as Promise<T>
}
