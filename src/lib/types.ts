import type { Goals } from "./config";
import type { Person, WorkSession } from "./stats";

export interface Challenge extends Goals {
  id: string;
  creator: string;
  start: string | null;
  invite: string | null;
}

export interface Invite extends Goals {
  host: string;
  taken: number[];
}

export interface StatePayload {
  now: number;
  me: string;
  name: string;
  challenge: Challenge | null;
  users: Person[];
  sessions: WorkSession[];
  build: string;
}

export interface ApiError {
  error: string;
  state?: StatePayload;
}
