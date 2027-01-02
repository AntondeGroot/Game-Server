import { Location } from '@angular/common';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { NEVER, Observable, of } from 'rxjs';
import { GamesService, PlayersService, RoomsService } from '../../generated/api/api';
import { CreateRoomRequest, Room, RoomSummary } from '../../generated/model/models';
import en from '../../../public/i18n/en.json';
import { routes } from '../app.routes';
import { LobbyRoomsService } from '../lobby/lobby-rooms.service';
import { RoomStreamService } from '../room-stream/room-stream.service';

type CreateRoomCall = (body: CreateRoomRequest) => Observable<Pick<Room, 'id'>>;

/** A room with valid defaults; a test only spells out what it's about. */
function room(overrides: Partial<RoomSummary> = {}): RoomSummary {
  return {
    id: 'other',
    name: 'Other',
    status: 'WAITING',
    playerCount: 1,
    maxPlayers: 4,
    hasPassword: false,
    joined: false,
    ...overrides,
  };
}

/** The room the player is in. */
const KITCHEN = room({ id: 'kitchen', name: 'Kitchen', joined: true });

async function openLobby(
  rooms: RoomSummary[],
  createRoom: CreateRoomCall = () => of({ id: 'new' }),
): Promise<HTMLElement> {
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes),
      provideTranslateService(),
      { provide: RoomsService, useValue: { createRoom } },
      { provide: PlayersService, useValue: { getSpriteSheets: () => NEVER } },
      { provide: LobbyRoomsService, useValue: { rooms: () => of(rooms) } },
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

/** Clicks the element and waits until the page has dealt with it. */
async function click(element: HTMLElement | null | undefined): Promise<void> {
  expect(element).toBeTruthy();
  element?.click();
  await TestBed.inject(ApplicationRef).whenStable();
}

/** Clicks the button of the room in this row of the list. */
function enterRoom(page: HTMLElement, row: number): Promise<void> {
  const buttons = page.querySelectorAll<HTMLElement>('.room-list .room-cell-action');
  return click(buttons[row]?.querySelector('button'));
}

/** Creates a room with this name. */
async function createRoomNamed(page: HTMLElement, name: string): Promise<void> {
  const field = page.querySelector<HTMLInputElement>('input.room-name');
  expect(field).not.toBeNull();
  if (!field) return;
  field.value = name;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  await click(page.querySelector<HTMLElement>('button.create-room'));
}

const question = (page: HTMLElement) => page.querySelector('dialog')?.textContent;
const address = () => TestBed.inject(Location).path();

describe('LeaveRoomDialog', () => {
  it('asks before you join another room, and then lets you choose your character', async () => {
    const page = await openLobby([KITCHEN, room()]);

    await enterRoom(page, 1);
    expect(question(page)).toContain('You are in room ‘Kitchen’.');
    expect(address()).toBe('');

    await click(page.querySelector<HTMLElement>('dialog button.leave'));
    expect(address()).toBe('/join/other');
  });

  it('asks before you create a room, and only then creates it', async () => {
    const createRoom = vi.fn<CreateRoomCall>(() => of({ id: 'new' }));
    const page = await openLobby([KITCHEN], createRoom);

    await createRoomNamed(page, 'Attic');
    expect(question(page)).toContain('You are in room ‘Kitchen’.');
    expect(createRoom).not.toHaveBeenCalled();

    await click(page.querySelector<HTMLElement>('dialog button.leave'));
    expect(createRoom).toHaveBeenCalledExactlyOnceWith({ name: 'Attic' });
    expect(address()).toBe('/join/new');
  });

  it.each([
    ['joining', (page: HTMLElement) => enterRoom(page, 1)],
    ['creating', (page: HTMLElement) => createRoomNamed(page, 'Attic')],
  ])('keeps you where you are when you cancel %s', async (_, start) => {
    const createRoom = vi.fn<CreateRoomCall>(() => of({ id: 'new' }));
    const page = await openLobby([KITCHEN, room()], createRoom);

    await start(page);
    await click(page.querySelector<HTMLElement>('dialog button.cancel'));

    expect(page.querySelector('dialog')).toBeNull();
    expect(address()).toBe('');
    expect(createRoom).not.toHaveBeenCalled();
  });

  it('asks for the password of a locked room after that', async () => {
    const page = await openLobby([KITCHEN, room({ hasPassword: true })]);

    await enterRoom(page, 1);
    await click(page.querySelector<HTMLElement>('dialog button.leave'));

    expect(page.querySelectorAll('dialog')).toHaveLength(1);
    expect(question(page)).toContain('Enter room password');
  });

  it('does not ask when you rejoin the room you are in', async () => {
    const page = await openLobby([KITCHEN, room()]);

    await enterRoom(page, 0);

    expect(address()).toBe('/join/kitchen?rejoin=true');
  });

  it('does not ask about a room that is playing, because you keep your place there', async () => {
    const page = await openLobby([room({ ...KITCHEN, status: 'PLAYING' }), room()]);

    await enterRoom(page, 1);

    expect(address()).toBe('/join/other');
  });
});
