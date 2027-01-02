import { RoomSummary } from '../../generated/model/models';

/**
 * The room the player would lose by entering another one, or undefined when there is none. A game
 * in progress doesn't count: its players keep their place.
 */
export function roomToLeave(rooms: RoomSummary[]): RoomSummary | undefined {
  return rooms.find((room) => room.joined && room.status !== 'PLAYING');
}
