import { Location } from '@angular/common';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { defer, NEVER, Observable, of, throwError } from 'rxjs';
import { GamesService } from '../../generated/api/api';
import { Game, RoomSummary } from '../../generated/model/models';
import en from '../../../public/i18n/en.json';
import nl from '../../../public/i18n/nl.json';
import { routes } from '../app.routes';
import { Lobby } from './lobby';
import { LobbyRoomsService } from './lobby-rooms.service';
import { RoomStreamService } from '../room-stream/room-stream.service';

/** A room with valid defaults; a test only spells out what it's about. */
function room(overrides: Partial<RoomSummary> = {}): RoomSummary {
  return {
    id: 'r1',
    name: 'Room 1',
    status: 'WAITING',
    playerCount: 1,
    maxPlayers: 4,
    hasPassword: false,
    joined: false,
    ...overrides,
  };
}

/** The games the fake games API lists. */
const GAMES: Game[] = [
  { id: 'keezen', name: 'Keezen', minPlayers: 2, maxPlayers: 8, embeddedSettings: false },
  { id: 'qwixx', name: 'Qwixx', minPlayers: 1, maxPlayers: 6, embeddedSettings: true },
];

/** The languages these tests load, from the app's own files so a missing key fails a test. */
type Language = 'en' | 'nl';

function useLanguage(language: Language): void {
  const translate = TestBed.inject(TranslateService);
  translate.setTranslation('en', en);
  translate.setTranslation('nl', nl);
  translate.use(language);
}

/** Picks a language in the lobby's selector, as a player does. */
async function chooseLanguage(page: HTMLElement, language: Language): Promise<void> {
  const selector = page.querySelector<HTMLSelectElement>('select.language-selector');
  expect(selector).not.toBeNull();
  if (!selector) return;
  selector.value = language;
  selector.dispatchEvent(new Event('change', { bubbles: true }));
  await TestBed.inject(ApplicationRef).whenStable();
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
      { provide: RoomStreamService, useValue: { follow: () => NEVER } },
      provideRouter(routes),
      provideTranslateService(),
    ],
  }).compileComponents();
  useLanguage(language);

  const fixture = TestBed.createComponent(Lobby);
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

describe('Lobby', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.cookie = 'language=; path=/; max-age=0';
  });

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

  it('hides the server’s demo room from players, as GWT does', async () => {
    const page = await renderLobby([room({ name: 'Test Room' })]);

    expect(page.textContent).not.toContain('Test Room');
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

  it('offers "Join" on waiting rooms and "Rejoin" on your own, but not once it is playing', async () => {
    const page = await renderLobby([
      room({ id: 'a', status: 'WAITING' }),
      room({ id: 'b', status: 'FULL' }),
      room({ id: 'c', status: 'PLAYING' }),
      room({ id: 'd', status: 'WAITING', joined: true }),
      room({ id: 'e', status: 'FULL', joined: true }),
      room({ id: 'f', status: 'PLAYING', joined: true }),
    ]);

    const buttons = [...page.querySelectorAll('.room-list li')].map(
      (row) => row.querySelector('button')?.textContent?.trim() ?? 'none',
    );
    expect(buttons).toEqual(['Join', 'none', 'none', 'Rejoin', 'Rejoin', 'none']);
  });

  it.each([
    ['Join', false, '/join/room-9'],
    ['Rejoin', true, '/join/room-9?rejoin=true'],
  ])('opens character selection when you click "%s"', async (text, joined, address) => {
    const page = await renderLobby([room({ id: 'room-9', joined })]);
    const button = page.querySelector<HTMLButtonElement>('.room-cell-action button');
    expect(button?.textContent?.trim()).toBe(text);

    button?.click();
    await TestBed.inject(ApplicationRef).whenStable();

    expect(TestBed.inject(Location).path()).toBe(address);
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

  it('switches its texts to the language a player chooses', async () => {
    const page = await renderLobby([]);
    expect(page.querySelector('h1')?.textContent).toBe('Game Lobby');

    await chooseLanguage(page, 'nl');

    expect(page.querySelector('h1')?.textContent).toBe('Spellobby');
  });

  it('remembers the chosen language for 400 days, for the whole site', async () => {
    const page = await renderLobby([]);
    const setCookie = vi.spyOn(Document.prototype, 'cookie', 'set');

    await chooseLanguage(page, 'nl');

    const days400 = 400 * 24 * 60 * 60;
    expect(setCookie).toHaveBeenCalledWith(`language=nl; path=/; max-age=${days400}`);
  });

  it('shows the game names in the chosen language', async () => {
    const [keezen] = GAMES as [Game];
    // Like the server, this picks the language from the cookie at the time of the request.
    const games = defer(() => {
      const isDutch = document.cookie.includes('language=nl');
      return of([{ ...keezen, name: isDutch ? 'Keezen' : 'Tock' }]);
    });
    const page = await renderLobbyWith(of([room({ gameId: keezen.id })]), games);
    const gameName = () => page.querySelector('.room-cell-game')?.textContent?.trim();
    expect(gameName()).toBe('Tock');

    await chooseLanguage(page, 'nl');

    expect(gameName()).toBe('Keezen');
  });
});
