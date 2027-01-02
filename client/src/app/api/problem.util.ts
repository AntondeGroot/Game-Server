import { HttpErrorResponse } from '@angular/common/http';
import { Problem, ProblemCode } from '../../generated/model/models';

/** The translation key for each rule the server can refuse a request by. */
const TRANSLATION_KEYS: Record<ProblemCode, string> = {
  ROOM_NOT_FOUND: 'errRoomNotFound',
  ROOM_FULL: 'errRoomFull',
  GAME_STARTED: 'errGameStarted',
  WRONG_PASSWORD: 'wrongPassword',
  PICTURE_TAKEN: 'errProfileTaken',
  ROOM_NAME_TAKEN: 'errRoomNameExists',
  ROOM_NAME_TOO_SHORT: 'errRoomNameTooShort',
};

/**
 * Why a request failed, for the translate pipe: a translation key, or the server's own English
 * text, which the pipe shows as it is.
 */
export function problemText(error: unknown): string {
  const problem = error instanceof HttpErrorResponse ? (error.error as Problem | null) : null;
  const key = problem?.code && TRANSLATION_KEYS[problem.code];
  return key ?? problem?.detail ?? 'errTryAgain';
}
