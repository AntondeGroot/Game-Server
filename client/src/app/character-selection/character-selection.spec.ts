import { Location } from '@angular/common';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { NEVER, Observable, of, Subject, throwError } from 'rxjs';
import { GamesService, PlayersService } from '../../generated/api/api';
import en from '../../../public/i18n/en.json';
import { routes } from '../app.routes';
import { LobbyRoomsService } from '../lobby/lobby-rooms.service';

const PLAYER_ID = '3f2b8c1e-9d4a-4e6b-a1c7-5d0e9f8b2a64';

/** The fake server's answer to leaving a room. */
type LeaveRoom = (roomId: string, playerId: string) => Observable<unknown>;

/** Opens an address of the app, as a player does by following a link. */
async function openPage(
  address: string,
  leaveRoom: LeaveRoom = () => of(null),
): Promise<HTMLElement> {
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes),
      provideTranslateService(),
      { provide: PlayersService, useValue: { leaveRoom } },
      // The lobby, for when the player goes back to it.
      { provide: LobbyRoomsService, useValue: { rooms: () => NEVER } },
      { provide: GamesService, useValue: { getGames: () => NEVER } },
    ],
  });
  const translate = TestBed.inject(TranslateService);
  translate.setTranslation('en', en);
  translate.use('en');

  const harness = await RouterTestingHarness.create(address);
  await harness.fixture.whenStable();
  return harness.fixture.nativeElement as HTMLElement;
}

describe('CharacterSelection', () => {
  beforeEach(() => {
    document.cookie = `playerid=${PLAYER_ID}; path=/`;
  });

  afterEach(() => {
    document.cookie = 'playerid=; path=/; max-age=0';
    document.cookie = 'username=; path=/; max-age=0';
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

  it('leaves the room and then opens the lobby when you go back', async () => {
    const answer = new Subject<null>();
    const leaveRoom = vi.fn<LeaveRoom>(() => answer);
    const page = await openPage('/join/room-1', leaveRoom);

    page.querySelector<HTMLButtonElement>('button.back-to-lobby')?.click();
    await TestBed.inject(ApplicationRef).whenStable();

    expect(leaveRoom).toHaveBeenCalledExactlyOnceWith('room-1', PLAYER_ID);
    expect(TestBed.inject(Location).path()).toBe('/join/room-1'); // waits for the server

    answer.next(null);
    await TestBed.inject(ApplicationRef).whenStable();

    expect(page.querySelector('h1')?.textContent).toBe('Game Lobby');
  });

  it('opens the lobby when leaving the room fails', async () => {
    const page = await openPage('/join/room-1', () => throwError(() => new Error('404')));

    page.querySelector<HTMLButtonElement>('button.back-to-lobby')?.click();
    await TestBed.inject(ApplicationRef).whenStable();

    expect(page.querySelector('h1')?.textContent).toBe('Game Lobby');
  });
});
