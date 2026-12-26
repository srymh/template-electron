/**
 * service の書き込み操作が成功したあとに `onWrite` を呼ぶ service を作る。元の service は変えない。
 * @param service - 元の service
 * @param methods - 書き込み操作の名前
 * @param onWrite - 書き込みの成功後に呼ぶ。待たずに戻り、失敗しても操作の結果は変えない
 * @returns 書き込み操作だけを包んだ service
 */
export function notifyOnWrite<T extends Record<string, unknown>>(
  service: T,
  methods: readonly (keyof T & string)[],
  onWrite: () => void,
): T {
  const wrapped: Record<string, unknown> = { ...service }
  for (const name of methods) {
    const method = service[name]
    if (typeof method !== 'function') continue
    wrapped[name] = async (...args: unknown[]) => {
      const result: unknown = await method.apply(service, args)
      onWrite()
      return result
    }
  }
  return wrapped as T
}

/**
 * `notifyOnWrite` で包んだ service を、元の service ごとに 1 つだけ作って返す取得窓口を作る。
 * window 間で同じ service を返す契約を保つ（元の service が変われば包み直す）。
 * @param getService - 元の service の取得窓口
 * @param methods - 書き込み操作の名前
 * @param onWrite - 書き込みの成功後に呼ぶ
 * @returns 包んだ service の取得窓口
 */
export function createNotifyingGetter<T extends Record<string, unknown>>(
  getService: () => Promise<T>,
  methods: readonly (keyof T & string)[],
  onWrite: () => void,
): () => Promise<T> {
  const wrapped = new WeakMap<T, T>()
  return async () => {
    const service = await getService()
    let result = wrapped.get(service)
    if (!result) {
      result = notifyOnWrite(service, methods, onWrite)
      wrapped.set(service, result)
    }
    return result
  }
}
