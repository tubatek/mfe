export interface Events<E extends object> {
  on<K extends keyof E & string>(topic: K, fn: (payload: E[K]) => void): () => void
  emit<K extends keyof E & string>(topic: K, payload: E[K]): void
}

// A channel belongs to one workspace session. Each view is bound to an abort signal.
export function channel<E extends object>() {
  type Receiver = (value: unknown) => void
  const topics = new Map<string, Set<Receiver>>()
  function view(signal: AbortSignal): Events<E> {
    return {
      on(topic, fn) {
        if (signal.aborted) return () => {}
        const handlers = topics.get(topic) ?? new Set<Receiver>()
        topics.set(topic, handlers)
        const receive: Receiver = value => fn(value as E[typeof topic])
        handlers.add(receive)
        const off = () => {
          signal.removeEventListener('abort', off)
          if (handlers.delete(receive) && !handlers.size) topics.delete(topic)
        }
        signal.addEventListener('abort', off, { once: true })
        return off
      },
      emit(topic, payload) {
        if (signal.aborted) return
        const handlers = topics.get(topic)
        if (!handlers) return
        for (const receive of [...handlers]) {
          if (signal.aborted) break
          if (!handlers.has(receive)) continue
          try { receive(payload) } catch { console.warn('TubaTek MFE event handler failed') }
        }
      }
    }
  }
  return { view, count: () => [...topics.values()].reduce((n, set) => n + set.size, 0) }
}
