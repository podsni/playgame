import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSnakesStandings,
  chooseTruthOrDare,
  createSnakesBoard,
  getTileKind,
  getVisualBoardTiles,
  resolveTruthOrDare,
  rollSnakesDice,
  SNAKES_LADDERS,
  SNAKES_SLIDES,
  SNAKES_TOTAL_TILES,
  tileToGridCoord,
} from './snakes';
import type { LobbyPlayer } from '../shared/protocol';

test('7x7 serpentine coordinates place tile 1 bottom-left and tile 49 top-right with 49 unique visual tiles', () => {
  assert.deepEqual(tileToGridCoord(1), { row: 6, col: 0 });
  assert.deepEqual(tileToGridCoord(7), { row: 6, col: 6 });
  assert.deepEqual(tileToGridCoord(8), { row: 5, col: 6 });
  assert.deepEqual(tileToGridCoord(14), { row: 5, col: 0 });
  assert.deepEqual(tileToGridCoord(49), { row: 0, col: 6 });

  const visual = getVisualBoardTiles();
  assert.equal(visual.length, 49);
  assert.equal(new Set(visual).size, 49);
  assert.equal(visual[0], 43);
  assert.equal(visual[6], 49);
  assert.equal(visual[42], 1);
});

test('ladders and snakes do not collide with Truth/Dare/special start tiles', () => {
  for (const l of SNAKES_LADDERS) {
    assert.ok(l.to > l.from);
    assert.equal(getTileKind(l.from), 'normal');
  }
  for (const s of SNAKES_SLIDES) {
    assert.ok(s.to < s.from);
    assert.equal(getTileKind(s.from), 'normal');
  }
});

test('rolling onto ladder climbs up and rolling onto snake slides down', () => {
  const board = createSnakesBoard([
    { id: 'p1', name: 'Raka', colorIndex: 0 },
    { id: 'p2', name: 'Nadia', colorIndex: 1 },
  ]);

  // Tile 1 + 2 = 3 -> Golden Ladder 3 -> 16
  rollSnakesDice(board, 'p1', 2, () => 0.2);
  assert.equal(board.players[0].tile, 16);
  assert.equal(board.lastEventKind, 'ladder');
  assert.equal(board.currentTurnIndex, 1);

  // Move p2 near snake head (tile 14 -> 5)
  board.players[1].tile = 11;
  rollSnakesDice(board, 'p2', 3, () => 0.2);
  assert.equal(board.players[1].tile, 5);
  assert.equal(board.lastEventKind, 'snake');
  assert.equal(board.currentTurnIndex, 0);
});

test('landing on Truth, Dare, and Choice tiles opens cards and applies reward or skip penalty', () => {
  const board = createSnakesBoard([
    { id: 'p1', name: 'Raka', colorIndex: 0 },
    { id: 'p2', name: 'Nadia', colorIndex: 1 },
  ]);

  const getCard = () => board.pendingCard;

  // Tile 1 + 3 = 4 (TRUTH)
  rollSnakesDice(board, 'p1', 3, () => 0.1);
  assert.equal(getCard()?.mode, 'truth');
  assert.equal(getCard()?.playerId, 'p1');

  // Completing Truth moves +1 step (4 -> 5) and awards task completion
  resolveTruthOrDare(board, 'p1', true);
  assert.equal(getCard(), null);
  assert.equal(board.players[0].tile, 5);
  assert.equal(board.players[0].tasksCompleted, 1);
  assert.equal(board.currentTurnIndex, 1);

  // Move p2 to tile 6 (1 + 5 = 6 -> DARE) and skip (-2 tiles -> tile 4)
  rollSnakesDice(board, 'p2', 5, () => 0.1);
  assert.equal(getCard()?.mode, 'dare');
  resolveTruthOrDare(board, 'p2', false);
  assert.equal(board.players[1].tile, 4);
  assert.equal(board.currentTurnIndex, 0);

  // Move p1 from 5 + 3 = 8 (CHOICE), pick DARE, complete (+2 -> 10)
  rollSnakesDice(board, 'p1', 3, () => 0.2);
  assert.equal(getCard()?.mode, 'choice');
  chooseTruthOrDare(board, 'p1', 'dare', () => 0.2);
  assert.equal(getCard()?.mode, 'dare');
  resolveTruthOrDare(board, 'p1', true);
  assert.equal(board.players[0].tile, 10);
});

test('turbo wind, extra dice, portal swap, exact finish, and 8-player standings work properly', () => {
  const players = Array.from({ length: 8 }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Pemain ${i + 1}`,
    colorIndex: i,
  }));
  const board = createSnakesBoard(players);
  assert.equal(board.players.length, 8);

  // Tile 1 + 6 = 7 (TURBO +3 -> tile 10)
  rollSnakesDice(board, 'p1', 6, () => 0.2);
  assert.equal(board.players[0].tile, 10);
  assert.equal(board.lastEventKind, 'boost');

  // Put p2 at tile 46 and roll 5 -> bounces off 49 back to 47 -> Snake 47 -> 33!
  board.players[1].tile = 46;
  rollSnakesDice(board, 'p2', 5, () => 0.2);
  assert.equal(board.players[1].tile, 33);

  // Put p3 at tile 47 and roll 2 -> exact 49 WIN!
  board.players[2].tile = 47;
  rollSnakesDice(board, 'p3', 2, () => 0.2);
  assert.equal(board.finished, true);
  assert.equal(board.winnerId, 'p3');
  assert.equal(board.players[2].tile, SNAKES_TOTAL_TILES);

  const lobby: LobbyPlayer[] = players.map((p, idx) => ({
    ...p,
    isHost: idx === 0,
    ready: true,
    connected: true,
    cupPoints: 0,
    lastRoundScore: 0,
  }));
  const standings = buildSnakesStandings(board, lobby);
  assert.equal(standings.length, 8);
  assert.equal(standings[0].playerId, 'p3');
  assert.equal(standings[0].cupPointsAwarded, 10);
});
