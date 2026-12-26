import { TestBed } from '@angular/core/testing';
import { NEVER, Observable, of } from 'rxjs';
import { RoomSummary } from '../../generated/model/models';
import { Lobby } from './lobby';
import { LobbyRoomsService } from './lobby-rooms.service';

/** A room with valid defaults; a test only spells out what it's about. */
function room(overrides: Partial<RoomSummary> = {}): RoomSummary {
  return {
    id: 'r1',
    name: 'Room 1',
    status: 'WAITING',
    playerCount: 1,
    maxPlayers: 4,
    hasPassword: false,
    ...overrides,
  };
}

/** Renders the lobby with a fake service that answers with these rooms. */
function renderLobby(rooms: RoomSummary[]): Promise<HTMLElement> {
  return renderLobbyWith(of(rooms));
}

/** Renders the lobby with a fake service that returns this stream of rooms. */
async function renderLobbyWith(rooms: Observable<RoomSummary[]>): Promise<HTMLElement> {
  const fakeRooms: Pick<LobbyRoomsService, 'rooms'> = {
    rooms: () => rooms,
  };
  await TestBed.configureTestingModule({
    imports: [Lobby],
    providers: [{ provide: LobbyRoomsService, useValue: fakeRooms }],
  }).compileComponents();

  const fixture = TestBed.createComponent(Lobby);
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

describe('Lobby', () => {
  it('lists the room names', async () => {
    const page = await renderLobby([
      room({ id: 'a', name: 'Kitchen' }),
      room({ id: 'b', name: 'Attic' }),
    ]);

    const names = [...page.querySelectorAll('.room-cell-name')].map((cell) =>
      cell.textContent?.trim(),
    );
    expect(names).toEqual(['Kitchen', 'Attic']);
  });

  it('says so when there are no rooms', async () => {
    const page = await renderLobby([]);

    expect(page.textContent).toContain('No rooms yet');
  });

  it('says it is loading until the first rooms arrive', async () => {
    const page = await renderLobbyWith(NEVER);

    expect(page.textContent).toContain('Loading rooms…');
    expect(page.textContent).not.toContain('No rooms yet');
  });

  it('shows how many of the seats in a room are taken', async () => {
    const page = await renderLobby([room({ playerCount: 2, maxPlayers: 6 })]);

    const players = page.querySelector('.room-cell-players');
    expect(players?.textContent?.trim()).toBe('2 / 6');
  });

  it('shows the status of each room in words', async () => {
    const page = await renderLobby([
      room({ id: 'a', status: 'WAITING' }),
      room({ id: 'b', status: 'FULL' }),
      room({ id: 'c', status: 'PLAYING' }),
    ]);

    const statuses = [...page.querySelectorAll('.room-cell-status')].map((cell) =>
      cell.textContent?.trim(),
    );
    expect(statuses).toEqual(['Waiting...', 'Full', 'Playing']);
  });

  it('marks a room that needs a password with a key before its status', async () => {
    const page = await renderLobby([room({ status: 'WAITING', hasPassword: true })]);

    const status = page.querySelector('.room-cell-status');
    expect(status?.textContent?.trim()).toBe('🔑 Waiting...');
  });

  it('gives each status its own class, which sets its colour', async () => {
    const page = await renderLobby([
      room({ id: 'a', status: 'WAITING' }),
      room({ id: 'b', status: 'FULL' }),
      room({ id: 'c', status: 'PLAYING' }),
    ]);

    const classes = [...page.querySelectorAll('.room-cell-status')].map((cell) =>
      [...cell.classList].filter((name) => name.startsWith('status-')),
    );
    expect(classes).toEqual([['status-waiting'], ['status-full'], ['status-playing']]);
  });
});
