import { Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { NEVER, Observable, of, throwError } from 'rxjs';
import { GamesService, PlayersService, RoomsService } from '../../generated/api/api';
import { CreateRoomRequest, Room, RoomSummary } from '../../generated/model/models';
import en from '../../../public/i18n/en.json';
import { routes } from '../app.routes';
import { LobbyRoomsService } from '../lobby/lobby-rooms.service';
import { RoomStreamService } from '../room-stream/room-stream.service';

/** The fake server's answers to the calls the create-room form makes. */
interface FakeServer {
  createRoom: (body: CreateRoomRequest) => Observable<Pick<Room, 'id'>>;
  getRoomNames: () => Observable<string[]>;
}

/** An open room with this name. */
function openRoom(name: string): RoomSummary {
  return {
    id: name,
    name,
    status: 'WAITING',
    playerCount: 1,
    maxPlayers: 4,
    hasPassword: false,
    joined: false,
  };
}

/** Opens the lobby, which holds the create-room form, while these rooms are open. */
async function openLobby(
  answers: Partial<FakeServer>,
  openRooms: RoomSummary[] = [],
): Promise<HTMLElement> {
  const server: FakeServer = {
    createRoom: () => of({ id: 'room-1' }),
    getRoomNames: () => of([]),
    ...answers,
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes),
      provideTranslateService(),
      { provide: RoomsService, useValue: server },
      { provide: LobbyRoomsService, useValue: { rooms: () => of(openRooms) } },
      { provide: GamesService, useValue: { getGames: () => NEVER } },
      { provide: RoomStreamService, useValue: { follow: () => NEVER } },
      // Character selection, which opens once the room exists.
      { provide: PlayersService, useValue: { getSpriteSheets: () => NEVER } },
    ],
  });
  const translate = TestBed.inject(TranslateService);
  translate.setTranslation('en', en);
  translate.use('en');

  const harness = await RouterTestingHarness.create('/');
  await harness.fixture.whenStable();
  return harness.fixture.nativeElement as HTMLElement;
}

/** Types a name for the new room, as a player does. */
function typeRoomName(page: HTMLElement, name: string): void {
  const input = page.querySelector<HTMLInputElement>('input.room-name');
  expect(input, 'the room name field').not.toBeNull();
  if (!input) return;
  input.value = name;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Clicks the element and waits until the page has dealt with it. */
async function click(page: HTMLElement, selector: string): Promise<void> {
  page.querySelector<HTMLElement>(selector)?.click();
  await TestBed.inject(ApplicationRef).whenStable();
}

/** What the page says went wrong. */
function problem(page: HTMLElement): string | undefined {
  return page.querySelector('[role=alert]')?.textContent?.trim();
}

/** The server turning a request down with this explanation. */
function refuse(detail: string): Observable<never> {
  return throwError(() => new HttpErrorResponse({ status: 409, error: { detail } }));
}

/** The server not answering at all. */
function noAnswer(): Observable<never> {
  return throwError(() => new HttpErrorResponse({ status: 0 }));
}

describe('CreateRoom', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('creates the room right away, then lets you choose your character', async () => {
    const createRoom = vi.fn(() => of({ id: 'room-9' }));
    const page = await openLobby({ createRoom });

    typeRoomName(page, ' Kitchen ');
    await click(page, 'button.create-room');

    expect(createRoom).toHaveBeenCalledExactlyOnceWith({ name: 'Kitchen' });
    expect(TestBed.inject(Location).path()).toBe('/join/room-9');
  });

  it('gives the room a random name when you leave the name empty', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0); // the first name that is still free
    const createRoom = vi.fn(() => of({ id: 'room-9' }));
    const getRoomNames = () => of(['Attic', 'Cellar']);
    const page = await openLobby({ createRoom, getRoomNames }, [openRoom('attic')]);

    await click(page, 'button.create-room');

    expect(createRoom).toHaveBeenCalledExactlyOnceWith({ name: 'Cellar' });
  });

  it('fills in another random name each time you click "Random name"', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0); // would pick the same name every time
    const createRoom = vi.fn(() => of({ id: 'room-9' }));
    const page = await openLobby({ createRoom, getRoomNames: () => of(['Attic', 'Cellar']) });
    const name = () => page.querySelector<HTMLInputElement>('input.room-name')?.value;

    await click(page, 'button.random-name');
    expect(name()).toBe('Attic');
    await click(page, 'button.random-name');
    expect(name()).toBe('Cellar');

    expect(createRoom).not.toHaveBeenCalled();
  });

  it.each([
    ['too short', ' ab ', 'Room name must be at least 3 characters.'],
    ['already in use', ' kitchen ', 'A room with this name already exists.'],
  ])('explains that the name is %s, without asking the server', async (_, name, explanation) => {
    const createRoom = vi.fn(() => of({ id: 'room-9' }));
    const page = await openLobby({ createRoom }, [openRoom('Kitchen')]);

    typeRoomName(page, name);
    await click(page, 'button.create-room');

    expect(problem(page)).toBe(explanation);
    expect(createRoom).not.toHaveBeenCalled();
  });

  it('folds open and closed with its heading, which phones need for space', async () => {
    const page = await openLobby({});
    const fold = () => page.querySelector('.create-room-card button.fold');
    expect(fold()?.textContent?.trim()).toBe('Create a Room');
    expect(fold()?.getAttribute('aria-expanded')).toBe('false');

    await click(page, 'button.fold');
    expect(fold()?.getAttribute('aria-expanded')).toBe('true');

    await click(page, 'button.fold');
    expect(fold()?.getAttribute('aria-expanded')).toBe('false');
  });

  const TRY_AGAIN = 'Something went wrong. Please try again.';
  const ENTER_ONE = 'No random room names available — please enter one yourself.';

  it.each([
    [
      'the server refuses',
      'Attic',
      { createRoom: () => refuse('The server is full.') },
      'The server is full.',
    ],
    ['the server does not answer', 'Attic', { createRoom: noAnswer }, TRY_AGAIN],
    ['the random names cannot be fetched', '', { getRoomNames: noAnswer }, TRY_AGAIN],
    ['all random names are in use', '', { getRoomNames: () => of(['Kitchen']) }, ENTER_ONE],
  ])('stays in the lobby and says why when %s', async (_, name, answers, explanation) => {
    const page = await openLobby(answers, [openRoom('Kitchen')]);

    typeRoomName(page, name);
    await click(page, 'button.create-room');

    expect(problem(page)).toBe(explanation);
    expect(TestBed.inject(Location).path()).toBe('');
  });
});
