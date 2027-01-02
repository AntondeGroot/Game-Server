import { Observable, retry } from 'rxjs';

const RECONNECT_MS = 3000;

/** The names of the server-sent events to listen to. */
interface EventNames {
  /** Carries the data, as JSON. */
  data: string;
  /** Means that nothing will follow; the observable completes. */
  end?: string;
}

/**
 * Follows a stream of server-sent events until unsubscribed. The browser reconnects by itself
 * when the connection drops, but not after an error answer, such as a 502 while the server
 * restarts; then this connects again.
 */
export function eventStream<T>(address: string, names: EventNames): Observable<T> {
  return new Observable<T>((subscriber) => {
    const source = new EventSource(address);

    source.addEventListener(names.data, (event: MessageEvent<string>) => {
      subscriber.next(JSON.parse(event.data) as T);
    });
    if (names.end) source.addEventListener(names.end, () => subscriber.complete());

    source.addEventListener('error', () => {
      if (source.readyState === EventSource.CLOSED) {
        subscriber.error(new Error(`The stream ${address} was closed`));
      }
    });
    return () => source.close(); // runs on unsubscribe
  }).pipe(retry({ delay: RECONNECT_MS }));
}
