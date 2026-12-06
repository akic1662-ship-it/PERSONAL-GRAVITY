export const PAIRING_REQUEST_TIMEOUT_MS = 20_000

// Bound both response headers and body reading. Keep the participant capability
// intact after a timeout: retrying can recover the same idempotent cloud record.
export async function pairingRequest<T>(
  url: string,
  init: RequestInit,
  timeoutMs = PAIRING_REQUEST_TIMEOUT_MS,
): Promise<T> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error('配对服务响应超时，请重试。若记录已保存，重试会恢复同一份结果，不会重复配对。'))
      controller.abort()
    }, timeoutMs)
  })
  try {
    return await Promise.race([
      deadline,
      (async () => {
        const response = await fetch(url, { ...init, signal: controller.signal })
          .catch(() => { throw new Error('配对服务暂时无法访问。你的个人画像仍可使用，请稍后重试。') })
        const payload = await response.json().catch(() => undefined)
        if (!response.ok || payload === undefined) {
          throw new Error(payload?.error ?? '这个站点尚未连接配对服务。请使用已配置配对 API 的站点。')
        }
        return payload as T
      })(),
    ])
  } finally {
    clearTimeout(timer)
  }
}
