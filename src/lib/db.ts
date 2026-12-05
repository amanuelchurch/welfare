import "server-only";
import crypto from "node:crypto";
import postgres from "postgres";

// Supabase Postgres. The schema lives in db/schema.sql (apply it with `npm run db:migrate`).
function connect() {
  const url = process.env.DATABASE_URL;
  if (!url && process.env.NEXT_PHASE !== "phase-production-build") {
    throw new Error("DATABASE_URL is not set. Add your Supabase connection string to .env.local.");
  }
  return postgres(url ?? "", {
    // Supabase's transaction pooler (port 6543) can't keep prepared statements or pipelined queries.
    prepare: false,
    max_pipeline: 1,
    max: Number(process.env.DATABASE_POOL_MAX) || 5, // connections per server instance
    idle_timeout: 20,
    query_timeout: 30,
    types: {
      // Money is numeric(12,2); read it as a plain number.
      numeric: { to: 1700, from: [1700], serialize: (v: number) => String(v), parse: (v: string) => Number(v) },
    },
  });
}

// Reuse one connection pool across hot reloads in development.
const globalForDb = globalThis as unknown as { welfareSql?: postgres.Sql };
export const sql = globalForDb.welfareSql ?? connect();
if (process.env.NODE_ENV !== "production") globalForDb.welfareSql = sql;

export function newPortalToken() {
  return crypto.randomBytes(16).toString("base64url");
}

// No 0/O, 1/I/L, so codes read back from a text message can't be confused.
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** e.g. "K7P-2QX" */
export function newSetupCode() {
  const chars = Array.from(crypto.randomBytes(6), (b) => CODE_CHARS[b % CODE_CHARS.length]);
  return `${chars.slice(0, 3).join("")}-${chars.slice(3).join("")}`;
}

export type Member = {
  id: number;
  member_no: string | null;
  full_name: string;
  gender: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  join_date: string;
  monthly_dues: number;
  status: "active" | "inactive" | "deceased";
  notes: string | null;
  created_at: Date;
  portal_token: string;
  pin_hash: string | null;
  pin_locked_until: Date | null;
  setup_code: string | null;
  in_welfare: boolean;
  date_of_birth: string | null;
  marital_status: string | null;
  wedding_date: string | null;
  occupation: string | null;
  membership_date: string | null;
  baptism_date: string | null;
  previous_church: string | null;
  emergency_name: string | null;
  emergency_phone: string | null;
  tags: string[];
  cell_group_id: number | null;
  household_id: number | null;
  family_role: string | null;
  welfare_requested_at: Date | null;
};

export type CellGroup = {
  id: number;
  name: string;
  leader_id: number | null;
  meeting_day: string | null;
  meeting_time: string | null;
  location: string | null;
  notes: string | null;
};

export type CellMeeting = {
  id: number;
  cell_group_id: number;
  met_on: string;
  notes: string | null;
};

export type Signup = {
  id: number;
  full_name: string;
  gender: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  created_at: Date;
};

export type Payment = {
  id: number;
  member_id: number;
  period: string;
  amount: number;
  paid_on: string;
  method: string | null;
  reference: string | null;
  note: string | null;
};

export type BereavementStatus = "pending" | "approved" | "rejected" | "paid";

export type Bereavement = {
  id: number;
  member_id: number;
  deceased_name: string;
  relationship: string;
  date_of_death: string;
  notes: string | null;
  status: BereavementStatus;
  reported_by_member: boolean;
  decided_at: Date | null;
  reject_reason: string | null;
  paid_on: string | null;
  paid_amount: number | null;
  paid_note: string | null;
  created_at: Date;
};

export type Expense = {
  id: number;
  expense_type: string;
  amount: number;
  spent_on: string;
  member_id: number | null;
  bereavement_id: number | null;
  description: string | null;
};

export type Facility = {
  id: number;
  name: string;
  capacity: number | null;
  notes: string | null;
};

// Named so it doesn't clash with the browser's Event type.
export type ChurchEvent = {
  id: number;
  title: string;
  kind: string;
  starts_on: string;
  ends_on: string;
  start_time: string | null;
  end_time: string | null;
  facility_id: number | null;
  location: string | null;
  description: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  registration: boolean;
  capacity: number | null;
  fee: number;
  public_token: string;
};

export type EventRegistration = {
  id: number;
  event_id: number;
  member_id: number | null;
  full_name: string;
  phone: string | null;
  email: string | null;
  people: number;
  amount_due: number;
  amount_paid: number;
  paid_on: string | null;
  payment_method: string | null;
  attended: boolean;
  source: "admin" | "portal" | "public" | "walk-in";
  created_at: Date;
};

export type FacilityBooking = {
  id: number;
  facility_id: number;
  title: string;
  booked_on: string;
  start_time: string | null;
  end_time: string | null;
  booked_by: string | null;
  notes: string | null;
};

export type MinistryTeam = {
  id: number;
  name: string;
  leader_id: number | null;
  positions: string[];
  description: string | null;
};

export type Volunteer = {
  member_id: number;
  since: string;
  skills: string | null;
  availability: string | null;
  notes: string | null;
  active: boolean;
};

export type ShiftStatus = "scheduled" | "served" | "absent";

export type VolunteerShift = {
  id: number;
  team_id: number;
  member_id: number;
  position: string | null;
  serves_on: string;
  start_time: string | null;
  event_id: number | null;
  notes: string | null;
  status: ShiftStatus;
  reminded_at: Date | null;
};

export type Channel = "sms" | "email";
export type MessageStatus = "scheduled" | "sending" | "sent" | "failed" | "manual" | "cancelled";

export type Message = {
  id: number;
  channel: Channel;
  audience: string;
  audience_label: string;
  subject: string | null;
  body: string;
  kind: "message" | "announcement" | "reminder" | "follow-up";
  send_at: Date;
  status: MessageStatus;
  sent_at: Date | null;
  created_by: string | null;
  created_at: Date;
};

export type MessageRecipient = {
  id: number;
  message_id: number;
  member_id: number | null;
  name: string;
  address: string | null;
  status: "pending" | "sent" | "failed" | "skipped";
  error: string | null;
};

export type Announcement = {
  id: number;
  title: string;
  body: string;
  publish_on: string;
  expires_on: string | null;
};

export type FollowUpRule = {
  id: number;
  name: string;
  trigger: string;
  days: number;
  channel: Channel;
  subject: string | null;
  body: string;
  active: boolean;
  created_at: Date;
};
