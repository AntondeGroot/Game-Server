import { Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { NEVER, Observable, of, Subject, throwError } from 'rxjs';
import { GamesService, PlayersService, RoomsService } from '../../generated/api/api';
import { JoinRoomRequest, RoomPassword, RoomSummary } from '../../generated/model/models';
import en from '../../../public/i18n/en.json';
import { routes } from '../app.routes';
import { LobbyRoomsService } from '../lobby/lobby-rooms.service';
import { RoomStreamService } from '../room-stream/room-stream.service';

/** The fake server's answers to the calls these tests make. */
interface FakeServer {
  checkRoomPassword: (roomId: string, body: RoomPassword) => Observable<unknown>;
  joinRoom: (roomId: string, playerId: string, body: JoinRoomRequest) => Observable<unknown>;
}

const SHEET = {
  url: '/sheet.png',
  cols: 1,
  rows: 1,
  imgWidth: 100,
  imgHeight: 100,
  insetPx: 0,
  exclude: [],
  onlyInclude: [],
  botOnly: false,
};

/** Opens the lobby with one locked room in it, called Vault. */
async function openLobby(
  answers: Partial<FakeServer> = {},
  overrides: Partial<RoomSummary> = {},
): Promise<HTMLElement> {
  const vault: RoomSummary = {
    id: 'room-1',
    name: 'Vault',
    status: 'WAITING',
    playerCount: 1,
    maxPlayers: 4,
    hasPassword: true,
    joined: false,
    ...overrides,
  };
  const server: FakeServer = {
    checkRoomPassword: () => of(null),
    joinRoom: () => of(null),
    ...answers,
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes),
      provideTranslateService(),
      { provide: RoomsService, useValue: server },
      { provide: PlayersService, useValue: { ...server, getSpriteSheets: () => of([SHEET]) } },
      { provide: LobbyRoomsService, useValue: { rooms: () => of([vault]) } },
      { provide: GamesService, useValue: { getGames: () => NEVER } },
      { provide: RoomStreamService, useValue: { follow: () => NEVER } },
    ],
  });
  const translate = TestBed.inject(TranslateService);
  translate.setTranslation('en', en);
  translate.use('en');

  const harness = await RouterTestingHarness.create('/');
  await harness.fixture.whenStable();
  return harness.fixture.nativeElement as HTMLElement;
}

/** Waits until the page has dealt with what just happened. */
function settled(): Promise<void> {
  return TestBed.inject(ApplicationRef).whenStable();
}

async function click(page: HTMLElement, selector: string): Promise<void> {
  const element = page.querySelector<HTMLElement>(selector);
  expect(element, selector).not.toBeNull();
  element?.click();
  await settled();
}

async function type(page: HTMLElement, selector: string, text: string): Promise<void> {
  const field = page.querySelector<HTMLInputElement>(selector);
  expect(field, selector).not.toBeNull();
  if (!field) return;
  field.value = text;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  await settled();
}

/** Clicks "Join" on the room, fills in this password and sends it. */
async function enterPassword(page: HTMLElement, password: string): Promise<void> {
  await click(page, '.room-cell-action button');
  await type(page, 'input.room-password', password);
  await click(page, 'button.submit-password');
}

/** jsdom doesn't close dialogs with Escape; this is the event a browser sends for it. */
async function pressEscape(page: HTMLElement): Promise<void> {
  page.querySelector('dialog')?.dispatchEvent(new Event('cancel'));
  await settled();
}

/** What the dialog says went wrong. */
function problem(page: HTMLElement): string | undefined {
  return page.querySelector('dialog [role=alert]')?.textContent?.trim();
}

/** The server turning a request down. */
function refuse(status: number, detail: string): Observable<never> {
  return throwError(() => new HttpErrorResponse({ status, error: { detail } }));
}

const address = () => TestBed.inject(Location).path();

describe('PasswordDialog', () => {
  afterEach(() => {
    localStorage.clear();
    document.cookie = 'username=; path=/; max-age=0';
  });

  it('asks for the password of a locked room, and says so when it is wrong', async () => {
    const page = await openLobby({
      checkRoomPassword: () => refuse(403, 'The password is wrong.'),
    });

    await enterPassword(page, 'guess');

    const dialog = page.querySelector('dialog');
    expect(dialog?.textContent).toContain('Enter room password');
    expect(dialog?.textContent).toContain('Vault');
    expect(problem(page)).toBe('Wrong password — please try again.');
    expect(address()).toBe('');

    await type(page, 'input.room-password', 'another');
    expect(problem(page)).toBe(''); // gone once you type again
  });

  it('lets you in with the right password, and sends it along when you confirm', async () => {
    const checkRoomPassword = vi.fn(() => of(null));
    const joinRoom = vi.fn<FakeServer['joinRoom']>(() => of(null));
    const page = await openLobby({ checkRoomPassword, joinRoom });

    await enterPassword(page, ' cad 47 '); // as someone reads it out

    expect(checkRoomPassword).toHaveBeenCalledExactlyOnceWith('room-1', { password: 'cad47' });
    expect(address()).toBe('/join/room-1');

    await type(page, 'input.player-name', 'Ann');
    await click(page, 'button.confirm');

    expect(joinRoom.mock.lastCall?.[2]).toEqual({
      name: 'Ann',
      profileId: '0',
      password: 'cad47',
    });
  });

  it('remembers a password that worked, and fills it in next time', async () => {
    localStorage.setItem('gr_roompw_room-1', 'CAD47'); // as GWT saves it
    const page = await openLobby();

    await click(page, '.room-cell-action button');
    expect(page.querySelector<HTMLInputElement>('input.room-password')?.value).toBe('CAD47');

    await type(page, 'input.room-password', 'fox23');
    await click(page, 'button.submit-password');
    expect(localStorage.getItem('gr_roompw_room-1')).toBe('fox23');
  });

  it('does not remember a wrong password', async () => {
    const page = await openLobby({
      checkRoomPassword: () => refuse(403, 'The password is wrong.'),
    });

    await enterPassword(page, 'guess');

    expect(localStorage.getItem('gr_roompw_room-1')).toBeNull();
  });

  it('calls an empty password wrong without asking the server', async () => {
    const checkRoomPassword = vi.fn(() => of(null));
    const page = await openLobby({ checkRoomPassword });

    await enterPassword(page, '  ');

    expect(problem(page)).toBe('Wrong password — please try again.');
    expect(checkRoomPassword).not.toHaveBeenCalled();
  });

  it.each([
    ['the room just filled up', () => refuse(409, 'This room is full.'), 'This room is full.'],
    [
      'the server does not answer',
      () => throwError(() => new HttpErrorResponse({ status: 0 })),
      'Something went wrong. Please try again.',
    ],
  ])('says why when %s', async (_, checkRoomPassword, explanation) => {
    const page = await openLobby({ checkRoomPassword });

    await enterPassword(page, 'cad47');

    expect(problem(page)).toBe(explanation);
  });

  it.each([
    ['click "Cancel"', (page: HTMLElement) => click(page, 'button.cancel')],
    ['press Escape', pressEscape],
  ])('closes and keeps you in the lobby when you %s', async (_, cancel) => {
    const answer = new Subject<null>();
    const page = await openLobby({ checkRoomPassword: () => answer });
    await enterPassword(page, 'cad47');

    await cancel(page);
    expect(page.querySelector('dialog')).toBeNull();

    answer.next(null); // too late to take you to another page
    await settled();
    expect(address()).toBe('');
  });

  it('does not ask when you are in the room already', async () => {
    const page = await openLobby({}, { joined: true });

    await click(page, '.room-cell-action button');

    expect(address()).toBe('/join/room-1?rejoin=true');
  });
});
