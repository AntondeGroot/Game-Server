import { HttpErrorResponse } from '@angular/common/http';
import { ProblemCode } from '../../generated/model/models';
import en from '../../../public/i18n/en.json';
import { problemText } from './problem.util';

/** The server turning a request down; `code` may be one this client doesn't know. */
function refusal(problem: { detail?: string; code?: string } | null): HttpErrorResponse {
  return new HttpErrorResponse({ status: 409, error: problem });
}

const text = (key: string) => (en as Record<string, string>)[key];

describe('problemText', () => {
  it.each<[ProblemCode, string]>([
    ['ROOM_NOT_FOUND', 'This room no longer exists.'],
    ['ROOM_FULL', 'This room is full.'],
    ['GAME_STARTED', 'The game in this room has already started.'],
    ['WRONG_PASSWORD', 'Wrong password — please try again.'],
    ['PICTURE_TAKEN', 'Your selected profile was taken by another player.'],
    ['ROOM_NAME_TAKEN', 'A room with this name already exists.'],
    ['ROOM_NAME_TOO_SHORT', 'Room name must be at least 3 characters.'],
  ])('has a translation for %s', (code, english) => {
    expect(text(problemText(refusal({ code, detail: 'The server’s text.' })))).toBe(english);
  });

  it('falls back on the server’s own text, such as for a code it does not know', () => {
    expect(problemText(refusal({ detail: 'Too late.' }))).toBe('Too late.');
    expect(problemText(refusal({ detail: 'Too late.', code: 'NEW_RULE' }))).toBe('Too late.');
  });

  it('asks to try again when there is no explanation', () => {
    expect(problemText(new HttpErrorResponse({ status: 0 }))).toBe('errTryAgain');
    expect(problemText(refusal(null))).toBe('errTryAgain');
    expect(problemText(new Error('a bug'))).toBe('errTryAgain');
  });
});
