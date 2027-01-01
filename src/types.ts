export type Side = 0 | 1;
export type Piece = {
  id: string;
  s: Side;
  t: string;
  x: number;
  y: number;
  mods: string[];
  moved?: boolean;
  enhanced?: boolean;
  frozen?: number;
  xp?: number;
  gem?: { x: number; y: number } | null;
  checker?: boolean;
  infected?: boolean;
  high?: boolean;
};
export type Position = {
  winter?: number;
  ice?: number[];
  parallel?: boolean;
  fog?: boolean;
  red?: { side: Side; left: number; ids: string[]; target?: number };
  order?: { from: number; to: number; ply: number };
  impact?: { origin?: number; cell: number; ply: number; hit: boolean };
  w: number;
  h: number;
  pieces: Piece[];
  turn: Side;
  ep?: any;
  half?: number;
  holes?: number[];
  inCheck?: boolean;
  recallSquares?: Record<string, number[]>;
  portals?: number[];
  anomaly?: number;
};
export type Move = { id: string; x: number; y: number; promotion?: string };
export type Player = {
  points: number;
  hand: number[];
  used: number[];
  plays?: number;
  score: number;
  ready: boolean;
  bonus: number;
};
export type GameConfig = {
  wins: number;
  minutes: number;
  points: number;
  frequency: number;
  level: number;
  randomColor?: boolean;
  color: number;
  disabled: number[];
};
export type Match = {
  flip?: Side;
  drawOffer?: Side;
  recon?: Record<number, { id: string; cards: number[] }>;
  roundId?: string;
  bans?: number[];
  auction?: {
    card: number;
    turn: Side;
    offer: number;
    leader?: Side;
    started: number;
    until: number;
  };
  skips?: number[];
  pendingSkip?: boolean;
  prize?: { side: Side; choices: number[]; started: number };
  duel?: import("./duel.ts").Duel;
  started?: number;
  awards?: {
    id: string;
    side: Side;
    amount: number;
    loss?: boolean;
    round: number;
  }[];
  other?: Position;
  results?: (Side | null | -1)[];
  hiddenLaws?: number;
  laws?: { id: number; s: Side }[];
  goals?: { id: number; s: Side; progress: number; target: number }[];
  cancelled?: number;
  config?: GameConfig;
  memory?: {
    id: string;
    t: string;
    dx: number;
    dy: number;
    board: number;
    capture: boolean;
    count: number;
    echo: boolean;
  }[];
  history2?: string[];
  seed?: number;
  lastBoard?: number;

  ply?: number;
  event?: string;
  clock?: number[];
  since?: number;
  undo?: Match;
  canUndo?: boolean;
  request?: Side;
  pos: Position;
  start: Position;
  players: Player[];
  round: number;
  phase: "shop" | "play" | "end" | "over";
  winner?: Side | null;
  reason?: string;
  last?: Move;
  history: string[];
  dead: Piece[];
};
export type Action = {
  axis?: "width" | "height";
  board?: number;
  type:
    | "draw"
    | "agree"
    | "reject"
    | "claim"
    | "bid"
    | "duel"
    | "pass"
    | "yield"
    | "buy"
    | "ready"
    | "next"
    | "resign"
    | "move"
    | "card"
    | "revive"
    | "request"
    | "accept"
    | "decline"
    | "transfer"
    | "tick";
  index?: number;
  id?: string;
  id2?: string;
  x?: number;
  y?: number;
  promotion?: string;
  copy?: number;
};
