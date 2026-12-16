import type { Punch, User } from "@/db/schema";
import type { PunchType } from "./punches";

export interface UserLite {
  id: string;
  name: string;
  email: string;
}

export interface UserDTO extends UserLite {
  role: string;
  active: boolean;
  createdAt: string;
  punchesCount?: number;
  lastPunchAt?: string | null;
}

export function toUserDTO(u: User, punchesCount?: number): UserDTO {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    active: u.active,
    createdAt: u.createdAt.toISOString(),
    ...(punchesCount !== undefined ? { punchesCount } : {}),
  };
}

export interface PunchDTO {
  id: string;
  userId: string;
  type: PunchType;
  at: string;
  note: string | null;
  edited: boolean;
  editedBy: string | null;
  editReason: string | null;
  originalAt: string | null;
  createdAt: string;
  user?: UserLite;
}

export function toPunchDTO(p: Punch, user?: UserLite): PunchDTO {
  return {
    id: p.id,
    userId: p.userId,
    type: p.type,
    at: p.at.toISOString(),
    note: p.note,
    edited: p.edited,
    editedBy: p.editedBy,
    editReason: p.editReason,
    originalAt: p.originalAt ? p.originalAt.toISOString() : null,
    createdAt: p.createdAt.toISOString(),
    ...(user ? { user: { id: user.id, name: user.name, email: user.email } } : {}),
  };
}

export type StatusCode = "off" | "working" | "on_break";

export interface StatusDTO {
  date: string;
  tz: string;
  status: StatusCode;
  nextAllowed: PunchType[];
  punches: PunchDTO[];
  workedMs: number;
  breakMs: number;
}

export interface ReportDay {
  date: string;
  entry: string | null;
  exit: string | null;
  workedMs: number;
  breakMs: number;
  grossMs: number;
  open: boolean;
  count: number;
  late: boolean;
}

export interface ReportTotals {
  workedMs: number;
  breakMs: number;
  grossMs: number;
  daysWorked: number;
  daysExpected: number;
  daysMissing: number;
  lateDays: number;
  avgWorkedMs: number;
}

export interface ReportDTO {
  month: string;
  tz: string;
  user: UserDTO;
  days: ReportDay[];
  totals: ReportTotals;
}
