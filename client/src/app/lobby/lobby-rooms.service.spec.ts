import { TestBed } from '@angular/core/testing';
import { RoomSummary } from '../../generated/model/models';
import { LobbyRoomsService } from './lobby-rooms.service';

/** Stands in for the browser's EventSource, which jsdom lacks; the test plays the server. */
class FakeEventSource extends EventTarget {
  static readonly CLOSED = 2;
  static readonly opened: FakeEventSource[] = [];

  readyState = 1;

  constructor(readonly url: string) {
    super();
    FakeEventSource.opened.push(this);
  }

  close(): void {
    this.readyState = FakeEventSource.CLOSED;
  }

  /** Sends a named event, with its data as JSON text, as the server does. */
  send(name: string, data: unknown): void {
    this.dispatchEvent(new MessageEvent(name, { data: JSON.stringify(data) }));
  }

  /** Fails for good, as the browser does when the server answers with an error such as a 502. */
  fail(): void {
    this.readyState = FakeEventSource.CLOSED;
    this.dispatchEvent(new Event('error'));
  }
}

describe('LobbyRoomsService', () => {
  let service: LobbyRoomsService;

  beforeEach(() => {
    FakeEventSource.opened.length = 0;
    vi.stubGlobal('EventSource', FakeEventSource);
    service = TestBed.inject(LobbyRoomsService);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('passes on the rooms the lobby stream sends', () => {
    const rooms: RoomSummary[] = [
      {
        id: 'a',
        name: 'Kitchen',
        status: 'WAITING',
        playerCount: 1,
        maxPlayers: 4,
        hasPassword: false,
        joined: false,
      },
    ];
    let received: RoomSummary[] | undefined;

    service.rooms().subscribe((value) => (received = value));
    const [stream] = FakeEventSource.opened;
    stream?.send('rooms', rooms);

    expect(stream?.url).toBe('/lobby/stream');
    expect(received).toEqual(rooms);
  });

  it('closes the lobby stream on unsubscribe', () => {
    const subscription = service.rooms().subscribe();
    const [stream] = FakeEventSource.opened;
    expect(stream?.readyState).toBe(1);

    subscription.unsubscribe();

    expect(stream?.readyState).toBe(FakeEventSource.CLOSED);
  });

  it('opens a new lobby stream 3 seconds after the old one failed for good', () => {
    vi.useFakeTimers();
    const received: RoomSummary[][] = [];
    service.rooms().subscribe((value) => received.push(value));

    FakeEventSource.opened[0]?.fail();
    vi.advanceTimersByTime(2999);
    expect(FakeEventSource.opened).toHaveLength(1);

    vi.advanceTimersByTime(1);
    expect(FakeEventSource.opened).toHaveLength(2);

    FakeEventSource.opened[1]?.send('rooms', []);
    expect(received).toEqual([[]]);
  });

  it('does not open a new lobby stream when unsubscribed while waiting to reconnect', () => {
    vi.useFakeTimers();
    const subscription = service.rooms().subscribe();
    FakeEventSource.opened[0]?.fail();
    vi.advanceTimersByTime(1000);

    subscription.unsubscribe();
    vi.advanceTimersByTime(10_000);

    expect(FakeEventSource.opened).toHaveLength(1);
  });
});
