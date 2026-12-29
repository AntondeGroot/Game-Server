import { TestBed } from '@angular/core/testing';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { NEVER, Observable, of, throwError } from 'rxjs';
import { GamesService } from '../../generated/api/api';
import { Game, RoomSummary } from '../../generated/model/models';
import en from '../../../public/i18n/en.json';
import nl from '../../../public/i18n/nl.json';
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

/** The games the fake games API lists. */
const GAMES: Game[] = [
  { id: 'keezen', name: 'Keezen', minPlayers: 2, maxPlayers: 8, embeddedSettings: false },
  { id: 'qwixx', name: 'Qwixx', minPlayers: 1, maxPlayers: 6, embeddedSettings: true },
];

/** The app's own translation files, so a missing key fails a test. */
const TRANSLATIONS = { en, nl };
type Language = keyof typeof TRANSLATIONS;

function useLanguage(language: Language): void {
  const translate = TestBed.inject(TranslateService);
  translate.setTranslation(language, TRANSLATIONS[language]);
  translate.use(language);
}

/** Renders the lobby with a fake service that answers with these rooms. */
function renderLobby(rooms: RoomSummary[], language: Language = 'en'): Promise<HTMLElement> {
  return renderLobbyWith(of(rooms), of(GAMES), language);
}

/** Renders the lobby with fake services that return this stream of rooms and these games. */
async function renderLobbyWith(
  rooms: Observable<RoomSummary[]>,
  games: Observable<Game[]> = of(GAMES),
  language: Language = 'en',
): Promise<HTMLElement> {
  const fakeRooms: Pick<LobbyRoomsService, 'rooms'> = {
    rooms: () => rooms,
  };
  await TestBed.configureTestingModule({
    imports: [Lobby],
    providers: [
      { provide: LobbyRoomsService, useValue: fakeRooms },
      { provide: GamesService, useValue: { getGames: () => games } },
      provideTranslateService(),
    ],
  }).compileComponents();
  useLanguage(language);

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

  it('shows the name of the game each room plays', async () => {
    const page = await renderLobby([
      room({ id: 'a', gameId: 'qwixx' }),
      room({ id: 'b', gameId: 'keezen' }),
    ]);

    const games = [...page.querySelectorAll('.room-cell-game')].map((cell) =>
      cell.textContent?.trim(),
    );
    expect(games).toEqual(['Qwixx', 'Keezen']);
  });

  it('still lists the rooms when the games cannot be fetched', async () => {
    const failing = throwError(() => new Error('GET /games failed'));

    const page = await renderLobbyWith(of([room({ name: 'Kitchen' })]), failing);

    const name = page.querySelector('.room-cell-name');
    expect(name?.textContent?.trim()).toBe('Kitchen');
  });

  it('shows the id of a game that is not in the list, such as one that is offline', async () => {
    const page = await renderLobby([room({ gameId: 'chess' })]);

    const game = page.querySelector('.room-cell-game');
    expect(game?.textContent?.trim()).toBe('chess');
  });

  it('shows its texts in the chosen language', async () => {
    const page = await renderLobby(
      [
        room({ id: 'a', status: 'WAITING' }),
        room({ id: 'b', status: 'FULL' }),
        room({ id: 'c', status: 'PLAYING' }),
      ],
      'nl',
    );

    const statuses = [...page.querySelectorAll('.room-cell-status')].map((cell) =>
      cell.textContent?.trim(),
    );
    expect(page.querySelector('h1')?.textContent).toBe('Spellobby');
    expect(statuses).toEqual(['Wachten...', 'Vol', 'Speelt']);
  });
});
