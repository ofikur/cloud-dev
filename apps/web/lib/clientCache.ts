const memoryCache = new Map<string, unknown>();

export function getCachedData<T>(key: string): T | undefined {
  return memoryCache.get(key) as T | undefined;
}

export function setCachedData<T>(key: string, value: T): void {
  memoryCache.set(key, value);
}

export function clearCachedPrefix(prefix: string): void {
  for (const key of Array.from(memoryCache.keys())) {
    if (key.startsWith(prefix)) {
      memoryCache.delete(key);
    }
  }
}
