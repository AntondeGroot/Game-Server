import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { LobbyRoomsService } from './lobby-rooms.service';
import { RoomStatus } from '../../generated/model/models';

@Component({
  imports: [],
  selector: 'app-lobby',
  templateUrl: './lobby.html',
})
export class Lobby {
  private readonly roomsService = inject(LobbyRoomsService);
  readonly rooms = toSignal(this.roomsService.rooms(), { initialValue: [] });
  readonly statusTexts: Record<RoomStatus, string> = {
    WAITING: 'Waiting...',
    FULL: 'Full',
    PLAYING: 'Playing',
  };
}
