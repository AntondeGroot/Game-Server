import { Room, SpriteSheet } from '../../generated/model/models';

/** A profile picture: its number, and the CSS background that shows its part of the sheet. */
export interface Picture {
  number: number;
  image: string;
  size: string;
  position: string;
}

/**
 * The pictures people can choose. Every picture on every sheet counts for the numbers, hidden
 * ones too, because the server and the games number them the same way.
 */
export function offeredPictures(sheets: SpriteSheet[]): Picture[] {
  const pictures: Picture[] = [];
  let firstOnSheet = 0;
  for (const sheet of sheets) {
    const total = sheet.cols * sheet.rows;
    for (let index = 0; index < total; index++) {
      if (isOffered(sheet, index)) pictures.push(picture(sheet, index, firstOnSheet + index));
    }
    firstOnSheet += total;
  }
  return pictures;
}

/** The numbers of the pictures this player can't have, because other players do. */
export function takenPictures(room: Room, playerId: string): Set<number> {
  if (!room.uniqueProfilePics) return new Set();
  const others = room.players.filter((player) => player.id !== playerId && player.profileId);
  return new Set(others.map((player) => Number(player.profileId)));
}

/** Whether people can choose the picture at this index; the sheet's own settings count from 1. */
function isOffered(sheet: SpriteSheet, index: number): boolean {
  if (sheet.botOnly) return false;
  if (sheet.onlyInclude.length > 0) return sheet.onlyInclude.includes(index + 1);
  return !sheet.exclude.includes(index + 1);
}

function picture(sheet: SpriteSheet, index: number, number: number): Picture {
  const x = background(sheet.imgWidth, sheet.cols, index % sheet.cols, sheet.insetPx);
  const y = background(sheet.imgHeight, sheet.rows, Math.floor(index / sheet.cols), sheet.insetPx);
  return {
    number,
    image: `url("${sheet.url}")`,
    size: `${x.size}% ${y.size}%`,
    position: `${x.position}% ${y.position}%`,
  };
}

/**
 * The background size and position in one direction, in percentages so a picture can have any size
 * on the page. The edges of each cell are left out: they hold borders and bits of its neighbours.
 */
function background(
  sheetLength: number,
  cells: number,
  cell: number,
  edge: number,
): { size: number; position: number } {
  const cellLength = sheetLength / cells;
  const shown = cellLength - 2 * edge;
  const start = cellLength * cell + edge;
  const spare = sheetLength - shown;
  return {
    size: (sheetLength / shown) * 100,
    position: spare === 0 ? 0 : (start / spare) * 100,
  };
}
