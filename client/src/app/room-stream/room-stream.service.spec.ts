import { TestBed } from '@angular/core/testing';
import { FakeEventSource } from '../../testing/fake-event-source';
import { RoomStreamService } from './room-stream.service';

describe('RoomStreamService', () => {
  let service: RoomStreamService;

  beforeEach(() => {
    FakeEventSource.opened.length = 0;
    vi.stubGlobal('EventSource', FakeEventSource);
    service = TestBed.inject(RoomStreamService);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('passes on what the stream of the room sends', () => {
    const received: unknown[] = [];

    service.follow('room-1').subscribe((event) => received.push(event));
    const [stream] = FakeEventSource.opened;
    stream?.send('room', { presentPlayerIds: ['ann'] });

    expect(stream?.url).toBe('/rooms/room-1/stream');
    expect(received).toEqual([{ presentPlayerIds: ['ann'] }]);
  });

  it('ends when the room is deleted, and does not connect again', () => {
    vi.useFakeTimers();
    let ended = false;

    service.follow('room-1').subscribe({ complete: () => (ended = true) });
    const [stream] = FakeEventSource.opened;
    stream?.dispatchEvent(new MessageEvent('stream_closed', { data: '' }));
    vi.advanceTimersByTime(10_000);

    expect(ended).toBe(true);
    expect(stream?.readyState).toBe(FakeEventSource.CLOSED);
    expect(FakeEventSource.opened).toHaveLength(1);
  });
});
