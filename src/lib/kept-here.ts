/**
 * One value kept in this browser (localStorage), as text, for useSyncExternalStore: a change here
 * or in another tab reaches every component that shows it.
 */
export function keptHere(key: string) {
  const listeners = new Set<() => void>();
  return {
    subscribe(listener: () => void) {
      const onStorage = (event: StorageEvent) => event.key === key && listener();
      listeners.add(listener);
      window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(listener);
        window.removeEventListener("storage", onStorage);
      };
    },
    read: (): string | null => window.localStorage.getItem(key),
    write(value: string | null) {
      if (value === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, value);
      for (const listener of listeners) listener();
    },
  };
}
