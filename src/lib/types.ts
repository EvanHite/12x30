import type { Person, WorkSession } from "./stats";

export interface StatePayload {
  /** server time, epoch ms */
  now: number;
  /** signed-in user id */
  me: string;
  users: Person[];
  sessions: WorkSession[];
  /** which deploy answered; a change means the open page is running old code */
  build: string;
}

export interface ApiError {
  error: string;
  state?: StatePayload;
}
