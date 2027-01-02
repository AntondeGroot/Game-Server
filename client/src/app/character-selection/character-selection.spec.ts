import { Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { concat, NEVER, Observable, of, Subject, throwError } from 'rxjs';
import { GamesService, PlayersService } from '../../generated/api/api';
import {
  JoinRoomRequest,
  Player,
  RoomStreamEvent,
  SpriteSheet,
} from '../../generated/model/models';
import en from '../../../public/i18n/en.json';
import nl from '../../../public/i18n/nl.json';
import { routes } from '../app.routes';
import { LobbyRoomsService } from '../lobby/lobby-rooms.service';
import { RoomStreamService } from '../room-stream/room-stream.service';

const PLAYER_ID = '3f2b8c1e-9d4a-4e6b-a1c7-5d0e9f8b2a64';

/** The fake server's answers to the calls this page makes. */
interface FakeServer {
  joinRoom: (roomId: string, playerId: string, body: JoinRoomRequest) => Observable<unknown>;
  leaveRoom: (roomId: string, playerId: string) => Observable<unknown>;
  getSpriteSheets: () => Observable<SpriteSheet[]>;
  follow: () => Observable<RoomStreamEvent>;
}

/** A sheet of 2 by 2 pictures; a test only spells out what it's about. */
function sheet(overrides: Partial<SpriteSheet> = {}): SpriteSheet {
  return {
    url: '/sheet.png',
    cols: 2,
    rows: 2,
    imgWidth: 200,
    imgHeight: 200,
    insetPx: 0,
    exclude: [],
    onlyInclude: [],
    botOnly: false,
    ...overrides,
  };
}

/** What the room's stream sends while these players are in it. */
function roomWith(players: Player[], uniqueProfilePics = true): RoomStreamEvent {
  return {
    room: {
      id: 'room-1',
      name: 'Kitchen',
      hostId: 'bob',
      status: 'WAITING',
      players,
      minPlayers: 2,
      maxPlayers: 4,
      uniqueProfilePics,
      settings: { anyPlayerCanSelectGame: false, anyPlayerCanSetOptions: false },
      gameOptions: {},
      hasPassword: false,
      embeddedSettings: false,
    },
    presentPlayerIds: [],
  };
}

/** A room stream that sends this and stays open; it would only end if the room was deleted. */
function streaming(event: RoomStreamEvent): Observable<RoomStreamEvent> {
  return concat(of(event), NEVER);
}

/** Opens an address of the app, as a player does by following a link. */
async function openPage(address: string, answers: Partial<FakeServer> = {}): Promise<HTMLElement> {
  const server: FakeServer = {
    joinRoom: () => of(null),
    leaveRoom: () => of(null),
    getSpriteSheets: () => of([]),
    follow: () => NEVER,
    ...answers,
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes),
      provideTranslateService(),
      { provide: PlayersService, useValue: server },
      { provide: RoomStreamService, useValue: server },
      // The lobby, for when the player goes back to it.
      { provide: LobbyRoomsService, useValue: { rooms: () => NEVER } },
      { provide: GamesService, useValue: { getGames: () => NEVER } },
    ],
  });
  const translate = TestBed.inject(TranslateService);
  translate.setTranslation('en', en);
  translate.setTranslation('nl', nl);
  translate.use('en');

  const harness = await RouterTestingHarness.create(address);
  await harness.fixture.whenStable();
  return harness.fixture.nativeElement as HTMLElement;
}

/** Types a name in the name field, as a player does. */
function typeName(page: HTMLElement, name: string): void {
  const input = page.querySelector<HTMLInputElement>('input.player-name');
  expect(input).not.toBeNull();
  if (!input) return;
  input.value = name;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Clicks the element and waits until the page has dealt with it. */
async function click(page: HTMLElement, selector: string): Promise<void> {
  page.querySelector<HTMLElement>(selector)?.click();
  await TestBed.inject(ApplicationRef).whenStable();
}

describe('CharacterSelection', () => {
  beforeEach(() => {
    document.cookie = `playerid=${PLAYER_ID}; path=/`;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.cookie = 'playerid=; path=/; max-age=0';
    document.cookie = 'username=; path=/; max-age=0';
    document.cookie = 'language=; path=/; max-age=0';
  });

  it('opens at the join address of a room', async () => {
    const page = await openPage('/join/room-1');

    expect(page.querySelector('h1')?.textContent).toBe('Character Selection');
  });

  it('fills in the name you used last time', async () => {
    document.cookie = 'username=Ren%C3%A9%20B; path=/'; // "René B", as GWT saves it

    const page = await openPage('/join/room-1');

    expect(page.querySelector<HTMLInputElement>('input.player-name')?.value).toBe('René B');
  });

  it('takes a name of at most 15 characters, like the server', async () => {
    const page = await openPage('/join/room-1');

    expect(page.querySelector<HTMLInputElement>('input.player-name')?.maxLength).toBe(15);
  });

  it('leaves the name empty when its cookie is broken', async () => {
    document.cookie = 'username=%; path=/'; // can't be decoded

    const page = await openPage('/join/room-1');

    expect(page.querySelector<HTMLInputElement>('input.player-name')?.value).toBe('');
  });

  it('offers the pictures meant for people, numbered across all sheets', async () => {
    const page = await openPage('/join/room-1', {
      getSpriteSheets: () =>
        of([
          sheet({ exclude: [2] }), // pictures 0 to 3, without the second
          sheet({ botOnly: true }), // 4 to 7, for computer players
          sheet({ onlyInclude: [3] }), // 8 to 11, only the third
        ]),
    });

    const pictures = page.querySelectorAll<HTMLInputElement>('input[name="picture"]');
    expect([...pictures].map((picture) => picture.value)).toEqual(['0', '2', '3', '10']);
  });

  it('shows each picture as its own part of the sheet, without the edges', async () => {
    const page = await openPage('/join/room-1', {
      // Four cells of 60 by 60 pixels; without the edges, pictures of 40 by 40 are left.
      getSpriteSheets: () => of([sheet({ imgWidth: 120, imgHeight: 120, insetPx: 10 })]),
    });

    const pictures = page.querySelectorAll<HTMLElement>('.profile-pic');
    expect(pictures).toHaveLength(4);
    const bottomLeft = pictures[2]?.style;
    expect(bottomLeft?.backgroundImage).toBe('url("/sheet.png")');
    expect(bottomLeft?.backgroundSize).toBe('300% 300%'); // the sheet is 3 times a picture
    // The picture starts at 10 px from the left and 70 px from the top, of the 80 px to spare.
    expect(bottomLeft?.backgroundPosition).toBe('12.5% 87.5%');
  });

  it('still opens when the pictures cannot be loaded', async () => {
    const page = await openPage('/join/room-1', {
      getSpriteSheets: () => throwError(() => new Error('offline')),
    });

    expect(page.querySelector('h1')?.textContent).toBe('Character Selection');
    expect(page.querySelector('button.back-to-lobby')).not.toBeNull();
  });

  it('saves your name and picture when you confirm, and then opens the lobby', async () => {
    const joinRoom = vi.fn<FakeServer['joinRoom']>(() => of(null));
    const page = await openPage('/join/room-1', { joinRoom, getSpriteSheets: () => of([sheet()]) });

    typeName(page, ' René B ');
    await click(page, 'input[name="picture"][value="2"]');
    await click(page, 'button.confirm');

    expect(joinRoom).toHaveBeenCalledExactlyOnceWith('room-1', PLAYER_ID, {
      name: 'René B',
      profileId: '2',
    });
    expect(document.cookie).toContain('username=Ren%C3%A9%20B'); // for next time
    expect(page.querySelector('h1')?.textContent).toBe('Game Lobby');
  });

  it('shows the picture you have chosen at the top', async () => {
    const page = await openPage('/join/room-1', { getSpriteSheets: () => of([sheet()]) });
    const chosen = page.querySelector<HTMLElement>('.chosen-picture');
    expect(chosen?.textContent).toContain('You have chosen');
    expect(chosen?.textContent).toContain('Random character');

    await click(page, 'input[name="picture"][value="3"]');

    const preview = chosen?.querySelector<HTMLElement>('.chosen-preview');
    expect(preview?.style.backgroundImage).toBe('url("/sheet.png")');
    expect(preview?.style.backgroundPosition).toBe('100% 100%'); // the bottom right one
    expect(chosen?.textContent).not.toContain('Random character');
  });

  it('goes back to a random character when you click your picture again', async () => {
    const page = await openPage('/join/room-1', { getSpriteSheets: () => of([sheet()]) });

    await click(page, 'input[name="picture"][value="3"]');
    await click(page, 'input[name="picture"][value="3"]');

    expect(page.querySelector('.chosen-picture')?.textContent).toContain('Random character');
    expect(page.querySelector('input[name="picture"]:checked')).toBeNull();
  });

  it('gives you a random picture when you have not chosen one', async () => {
    const joinRoom = vi.fn<FakeServer['joinRoom']>(() => of(null));
    const getSpriteSheets = () => of([sheet({ exclude: [4] })]); // offers 0, 1 and 2
    const page = await openPage('/join/room-1', { joinRoom, getSpriteSheets });
    typeName(page, 'Ann');

    vi.spyOn(Math, 'random').mockReturnValue(0.99); // the last one offered
    await click(page, 'button.confirm');

    expect(joinRoom.mock.lastCall?.[2]).toEqual({ name: 'Ann', profileId: '2' });
  });

  it('asks for a name when you confirm without one, and sends nothing', async () => {
    const joinRoom = vi.fn<FakeServer['joinRoom']>(() => of(null));
    const page = await openPage('/join/room-1', { joinRoom, getSpriteSheets: () => of([sheet()]) });

    typeName(page, '   ');
    await click(page, 'button.confirm');

    expect(page.querySelector('[role="alert"]')?.textContent).toBe('Please enter a username.');
    expect(joinRoom).not.toHaveBeenCalled();
  });

  it('switches its texts, and what went wrong, to the language you choose', async () => {
    const page = await openPage('/join/room-1');
    await click(page, 'button.confirm');
    const selector = page.querySelector<HTMLSelectElement>('select.language-selector');
    expect(selector).not.toBeNull();
    if (!selector) return;

    selector.value = 'nl';
    selector.dispatchEvent(new Event('change', { bubbles: true }));
    await TestBed.inject(ApplicationRef).whenStable();

    expect(page.querySelector('h1')?.textContent).toBe(nl.characterSelection);
    expect(page.querySelector('[role="alert"]')?.textContent).toBe(nl.errPleaseEnterUsername);
  });

  it('stays here and says why when the server refuses', async () => {
    const refusal = new HttpErrorResponse({ status: 409, error: { detail: 'This room is full.' } });
    const page = await openPage('/join/room-1', {
      joinRoom: () => throwError(() => refusal),
      getSpriteSheets: () => of([sheet()]),
    });

    typeName(page, 'Ann');
    await click(page, 'button.confirm');

    expect(page.querySelector('[role="alert"]')?.textContent).toBe('This room is full.');
    expect(page.querySelector('h1')?.textContent).toBe('Character Selection');
  });

  it.each<{ when: string; answers: Partial<FakeServer> }>([
    {
      when: 'the server does not answer',
      answers: {
        joinRoom: () => throwError(() => new HttpErrorResponse({ status: 0 })),
        getSpriteSheets: () => of([sheet()]),
      },
    },
    { when: 'there are no pictures to choose from', answers: { getSpriteSheets: () => of([]) } },
  ])('asks you to try again when $when', async ({ answers }) => {
    const page = await openPage('/join/room-1', answers);

    typeName(page, 'Ann');
    await click(page, 'button.confirm');

    expect(page.querySelector('[role="alert"]')?.textContent).toBe(
      'Something went wrong. Please try again.',
    );
  });

  it('leaves the room and then opens the lobby when you go back', async () => {
    const answer = new Subject<null>();
    const leaveRoom = vi.fn<FakeServer['leaveRoom']>(() => answer);
    const page = await openPage('/join/room-1', { leaveRoom });

    page.querySelector<HTMLButtonElement>('button.back-to-lobby')?.click();
    await TestBed.inject(ApplicationRef).whenStable();

    expect(leaveRoom).toHaveBeenCalledExactlyOnceWith('room-1', PLAYER_ID);
    expect(TestBed.inject(Location).path()).toBe('/join/room-1'); // waits for the server

    answer.next(null);
    await TestBed.inject(ApplicationRef).whenStable();

    expect(page.querySelector('h1')?.textContent).toBe('Game Lobby');
  });

  it('opens the lobby when leaving the room fails', async () => {
    const page = await openPage('/join/room-1', {
      leaveRoom: () => throwError(() => new Error('404')),
    });

    page.querySelector<HTMLButtonElement>('button.back-to-lobby')?.click();
    await TestBed.inject(ApplicationRef).whenStable();

    expect(page.querySelector('h1')?.textContent).toBe('Game Lobby');
  });

  it('keeps your place in the room when you go back after "Rejoin"', async () => {
    const leaveRoom = vi.fn(() => of(null));
    const page = await openPage('/join/room-1?rejoin=true', { leaveRoom });

    await click(page, 'button.back-to-lobby');

    expect(TestBed.inject(Location).path()).toBe('');
    expect(leaveRoom).not.toHaveBeenCalled();
  });

  /** The numbers of the pictures the player can't choose. */
  const takenPictures = (page: HTMLElement) =>
    [...page.querySelectorAll<HTMLInputElement>('input[name="picture"]:disabled')].map(
      (picture) => picture.value,
    );

  it('crosses out the pictures of the other players as they choose them', async () => {
    const stream = new Subject<RoomStreamEvent>();
    const follow = vi.fn(() => stream);
    const page = await openPage('/join/room-1', { follow, getSpriteSheets: () => of([sheet()]) });
    expect(follow).toHaveBeenCalledExactlyOnceWith('room-1');
    expect(takenPictures(page)).toEqual([]);

    // Bob has chosen, Eve is still choosing, and picture 3 is your own.
    stream.next(
      roomWith([{ id: 'bob', profileId: '1' }, { id: 'eve' }, { id: PLAYER_ID, profileId: '3' }]),
    );
    await TestBed.inject(ApplicationRef).whenStable();

    expect(takenPictures(page)).toEqual(['1']);
  });

  it('crosses nothing out in a room where players may have the same picture', async () => {
    const page = await openPage('/join/room-1', {
      follow: () => streaming(roomWith([{ id: 'bob', profileId: '1' }], false)),
      getSpriteSheets: () => of([sheet()]),
    });

    expect(page.querySelectorAll('input[name="picture"]')).toHaveLength(4);
    expect(takenPictures(page)).toEqual([]);
  });

  it('gives you a random picture that nobody else has', async () => {
    const joinRoom = vi.fn<FakeServer['joinRoom']>(() => of(null));
    const page = await openPage('/join/room-1', {
      joinRoom,
      follow: () => streaming(roomWith([{ id: 'bob', profileId: '3' }])),
      getSpriteSheets: () => of([sheet()]),
    });
    typeName(page, 'Ann');

    vi.spyOn(Math, 'random').mockReturnValue(0.99); // the last one that is free
    await click(page, 'button.confirm');

    expect(joinRoom.mock.lastCall?.[2].profileId).toBe('2');
  });

  it('tells you when another player takes the picture you had chosen', async () => {
    const stream = new Subject<RoomStreamEvent>();
    const page = await openPage('/join/room-1', {
      follow: () => stream,
      getSpriteSheets: () => of([sheet()]),
    });
    await click(page, 'input[name="picture"][value="1"]');

    stream.next(roomWith([{ id: 'bob', profileId: '1' }]));
    await TestBed.inject(ApplicationRef).whenStable();

    expect(page.querySelector('.chosen-picture')?.textContent).toContain('Random character');
    expect(page.querySelector('[role="alert"]')?.textContent).toBe(
      'Your selected profile was taken by another player.',
    );

    await click(page, 'input[name="picture"][value="2"]');
    expect(page.querySelector('[role="alert"]')).toBeNull();
  });

  it('opens the lobby when the room is deleted', async () => {
    const stream = new Subject<RoomStreamEvent>();
    const page = await openPage('/join/room-1', { follow: () => stream });

    stream.complete();
    await TestBed.inject(ApplicationRef).whenStable();

    expect(page.querySelector('h1')?.textContent).toBe('Game Lobby');
  });
});
