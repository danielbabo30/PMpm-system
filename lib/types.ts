export type Team = 'Specification' | 'Design' | 'Development' | 'QA' | 'Management';
export type Priority = 'Low' | 'Medium' | 'High' | 'Urgent';

export type SpecStatus = 'Opened Awaiting Spec' | 'Awaiting Spec' | 'In Spec' | 'Awaiting Client' | 'Done';
export type DesignStatus =
  | 'Awaiting UX'
  | 'In UX'
  | 'Awaiting UI'
  | 'In UI'
  | 'Awaiting Client Approval UI'
  | 'Awaiting Client Approval UX'
  | 'Done';
export type DevStatus =
  | 'Awaiting Dev'
  | 'Current Sprint'
  | 'Next Sprint'
  | 'Sprint After Next'
  | 'Awaiting Integration';
export type QAStatus =
  | 'Ready for QA'
  | 'In QA'
  | 'Return to Dev'
  | 'QA Done';

export type MgmtStatus = 'Mgmt New' | 'Mgmt Awaiting Client' | 'Mgmt Approved';
export type TaskStatus = SpecStatus | DesignStatus | DevStatus | QAStatus | MgmtStatus;

export const FEATURES = ['מנהלן', 'שיקום', 'משפחות', 'מנהר', 'בינוי'] as const;

export type UserRole = 'מנתח מערכות' | 'UI' | 'UX' | 'מפתח Be' | 'מפתח Fe' | 'Fs' | 'ראש צוות פיתוח' | 'QA';

export const USER_ROLES: UserRole[] = ['מנתח מערכות', 'UI', 'UX', 'מפתח Be', 'מפתח Fe', 'Fs', 'ראש צוות פיתוח', 'QA'];

export interface User {
  id: number;
  name: string;
  email: string | null;
  role: UserRole | null;
  is_admin: number;
  daily_hours: number | null;
  created_at: string;
}

export interface TaskLink {
  id: number;
  task_id: string;
  url: string;
  label: string | null;
  sort_order: number;
}

export interface Comment {
  id: number;
  task_id: string;
  parent_comment_id: number | null;
  author_id: number | null;
  author_name: string | null;
  body: string;
  images?: string[];
  created_at: string;
  replies?: Comment[];
}

export interface Task {
  id: string;
  parent_id: string | null;
  sequence: number;
  title: string;
  description: string | null;
  responsible_team: Team;
  status: TaskStatus;
  priority: Priority;
  assignee_id: number | null;
  assignee_name?: string | null;
  backend_dev_id: number | null;
  backend_dev_name?: string | null;
  frontend_dev_id: number | null;
  frontend_dev_name?: string | null;
  backend_effort: number | null;
  /** משך המשימה בספרינטים (מספר שלם ≥1); משימה עם משך >1 מוצגת כרטיס זהה בספרינטים העוקבים */
  sprint_span?: number | null;
  /** מוגדר רק לכרטיס-מראה בלוח: id של המשימה האמיתית */
  mirror_of?: string;
  frontend_effort: number | null;
  backend_remaining: number | null;
  frontend_remaining: number | null;
  features?: string[];
  /** לוח ניהול: 'limor' = משימות מול לימור, 'internal' = משימות פנימיות, 'infra' = עמוד התשתיות */
  mgmt_scope?: 'limor' | 'internal' | 'infra';
  /** לוח ניהול (פנימיות): תגיות spec | ux | dev */
  mgmt_tags?: string[];
  backend_progress?: number | null;
  frontend_progress?: number | null;
  us_text?: string | null;
  us_link?: string | null;
  lead_order?: number | null;
  env_dev?: number;
  env_preprod?: number;
  env_prod?: number;
  dev_start_date: string | null;
  dev_end_date: string | null;
  test_start_date: string | null;
  test_end_date: string | null;
  tests_passed: boolean;
  progress: number;
  dev_side: 'both' | 'backend' | 'frontend';
  is_frozen: number;
  is_spec_locked: number;
  is_design_locked: number;
  flag: number;   // 0 = none, 1 = one flag, 2 = two flags
  sort_order: number;
  is_archived: number;
  archived_sprint_id: number | null;
  wip_from_sprint_id: number | null;
  unread_for: number[];
  sprint_plan: string | null;
  created_at: string;
  updated_at: string;
  links?: TaskLink[];
  comments?: Comment[];
}

export interface Holiday {
  id: number;
  title: string;
  start_date: string;
  end_date: string;
}

export interface UserVacation {
  id: number;
  user_id: number;
  start_date: string;
  end_date: string;
  note: string | null;
}

export interface Sprint {
  id: number;
  sprint_order: number;
  name: string;
  start_date: string | null;
  code_freeze_date: string | null;
  status: 'active' | 'completed';
  completed_at: string | null;
  preprod_date: string | null;
  prod_date: string | null;
  sprint_number: number | null;
  testing_start_date: string | null;
  testing_end_date: string | null;
  qa_date: string | null;
  updated_at: string;
}

export interface TaskHistoryEntry {
  id: number;
  task_id: string;
  user_id: number | null;
  user_name: string;
  action: string;
  created_at: string;
}

export interface Notification {
  id: number;
  user_id: number;
  type: 'mention' | 'assignment';
  message: string;
  link: string | null;
  is_read: number;
  created_at: string;
}

export interface CreateTaskInput {
  title: string;
  description?: string;
  responsible_team: Team;
  status: TaskStatus;
  priority?: Priority;
  assignee_id?: number | null;
  backend_dev_id?: number | null;
  frontend_dev_id?: number | null;
  backend_effort?: number | null;
  frontend_effort?: number | null;
  backend_remaining?: number | null;
  frontend_remaining?: number | null;
  tests_passed?: boolean;
}

export interface UpdateTaskInput extends Partial<CreateTaskInput> {
  sort_order?: number;
}

export interface TransferInput {
  toTeam: Team;
  toStatus: TaskStatus;
}
