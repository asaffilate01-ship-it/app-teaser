export interface Session {
  id: string;
  team_id: string | null;
  title: string;
  starts_at: string;
  location: string | null;
  focus: string | null;
  plan: { drillId?: string; name: string; minutes: number; notes?: string }[];
  cancelled_at: string | null;
}
export interface Attendance {
  session_id: string;
  player_id: string;
  status: string;
  effort: number | null;
}
export interface Goal {
  id: string;
  player_id: string;
  title: string;
  detail: string | null;
  target_date: string | null;
  status: string;
  progress: number;
}
export interface Feedback {
  id: string;
  player_id: string;
  author_id: string;
  kind: string;
  body: string;
  rating: number | null;
  created_at: string;
}
export interface Fitness {
  id: string;
  player_id: string;
  test: string;
  value: number;
  recorded_on: string;
}

export type NewTrainingSession = Omit<Session, "id" | "cancelled_at">;
export interface TrainingOperations {
  loadSchedule: (
    current: () => boolean,
  ) => Promise<{ sessions: Session[]; attendance: Attendance[] }>;
  loadPlayer: (
    playerId: string,
  ) => Promise<{ goals: Goal[]; feedback: Feedback[]; fitness: Fitness[] }>;
  addSession: (row: NewTrainingSession) => Promise<void>;
  mark: (sessionId: string, playerId: string, status: string) => Promise<void>;
  cancel: (sessionId: string) => Promise<void>;
  remove: (sessionId: string) => Promise<void>;
  addGoal: (playerId: string, title: string, targetDate: string | null) => Promise<void>;
  progress: (playerId: string, goal: Goal, progress: number) => Promise<void>;
  addFeedback: (playerId: string, kind: "coach" | "self", body: string) => Promise<void>;
  addFitness: (playerId: string, test: string, value: number) => Promise<void>;
}
