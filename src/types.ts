export type Side = 0 | 1;
export type Piece = {
  id: string;
  s: Side;
  t: string;
  x: number;
  y: number;
  mods: string[];
  moved?: boolean;
  high?: boolean;
};
export type Position = {
  w: number;
  h: number;
  pieces: Piece[];
  turn: Side;
  ep?: any;
  half?: number;
  holes?: number[];
};
export type Move = { id: string; x: number; y: number; promotion?: string };
export type Player = {
  points: number;
  hand: number[];
  used: number[];
  score: number;
  ready: boolean;
  bonus: number;
};
export type Match = {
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
  type:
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
    | "tick";
  index?: number;
  id?: string;
  id2?: string;
  x?: number;
  y?: number;
  promotion?: string;
  copy?: number;
};
