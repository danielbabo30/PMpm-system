import mongoose, { Schema } from 'mongoose';
import bcrypt from 'bcryptjs';

const MONGODB_URI = process.env.MONGODB_URI!;
if (!MONGODB_URI) throw new Error('MONGODB_URI is not defined');

// ── Connection singleton ───────────────────────────────────────────────────
let isConnected = false;
export async function connectDB() {
  if (isConnected) return;
  await mongoose.connect(MONGODB_URI, { dbName: 'pmdb' });
  isConnected = true;
  await seedDefaults();
}

// ── Counter (auto-increment IDs) ──────────────────────────────────────────
const CounterSchema = new Schema({ _id: String, seq: { type: Number, default: 0 } });
const Counter = mongoose.models.Counter || mongoose.model('Counter', CounterSchema);

export async function getNextId(name: string): Promise<number> {
  const doc = await Counter.findByIdAndUpdate(
    name,
    { $inc: { seq: 1 } },
    { new: true, upsert: true },
  );
  return doc.seq;
}

// ── User ──────────────────────────────────────────────────────────────────
const UserSchema = new Schema({
  id:             { type: Number, unique: true },
  name:           { type: String, required: true },
  email:          { type: String, unique: true, sparse: true },
  password_hash:  String,
  role:           String,
  is_admin:       { type: Number, default: 0 },
  can_see_master: { type: Number, default: 1 },
  can_see_spec:   { type: Number, default: 1 },
  can_see_design: { type: Number, default: 1 },
  can_see_dev:    { type: Number, default: 1 },
  can_see_qa:     { type: Number, default: 1 },
  daily_hours:    Number,
  teams_notify:   { type: Boolean, default: false }, // TEAMS-NOTIF: התראות גם ל-Teams (ברירת מחדל: כבוי)
  created_at:     { type: String, default: () => new Date().toISOString() },
});
export const UserModel = mongoose.models.User || mongoose.model('User', UserSchema);

// ── Session ───────────────────────────────────────────────────────────────
const SessionSchema = new Schema({
  token:      { type: String, required: true, unique: true },
  user_id:    { type: Number, required: true },
  expires_at: { type: String, required: true },
  created_at: { type: String, default: () => new Date().toISOString() },
});
export const SessionModel = mongoose.models.Session || mongoose.model('Session', SessionSchema);

// ── Sprint ────────────────────────────────────────────────────────────────
const SprintSchema = new Schema({
  id:                  { type: Number, unique: true },
  sprint_order:        { type: Number, unique: true },
  name:                { type: String, required: true },
  start_date:          String,
  code_freeze_date:    String,
  preprod_date:        String,
  prod_date:           String,
  testing_start_date:  String,
  testing_end_date:    String,
  qa_date:             String,
  status:              { type: String, default: 'active' },
  completed_at:        String,
  sprint_number:       Number,
  task_ids:            { type: [String], default: [] },
  updated_at:          { type: String, default: () => new Date().toISOString() },
});
export const SprintModel = mongoose.models.Sprint || mongoose.model('Sprint', SprintSchema);

// ── Task ──────────────────────────────────────────────────────────────────
const TaskSchema = new Schema({
  _id:                String,   // custom ID like "1", "2.5"
  parent_id:          String,
  sequence:           Number,
  title:              { type: String, default: '' }, // empty while a new task's title is still being typed
  description:        String,
  responsible_team:   String,
  status:             String,
  priority:           { type: String, default: 'Medium' },
  assignee_id:        Number,
  backend_dev_id:     Number,
  frontend_dev_id:    Number,
  backend_effort:     Number,
  frontend_effort:    Number,
  backend_remaining:  Number,
  frontend_remaining: Number,
  features:           { type: [String], default: [] },
  backend_progress:   Number,
  frontend_progress:  Number,
  us_text:            String,
  us_link:            String,
  env_dev:            { type: Number, default: 0 },
  env_preprod:        { type: Number, default: 0 },
  env_prod:           { type: Number, default: 0 },
  tests_passed:     { type: Number, default: 0 },
  progress:           { type: Number, default: 0 },
  dev_side:           { type: String, default: 'both' }, // 'both' | 'backend' | 'frontend'
  is_frozen:          { type: Number, default: 0 },
  is_spec_locked:     { type: Number, default: 0 },
  is_design_locked:   { type: Number, default: 0 },
  flag:               { type: Number, default: 0 },  // 0=none 1=one flag 2=two flags
  sort_order:         { type: Number, default: 0 },
  lead_order:         Number,   // manual order inside a team-lead-view column (null = automatic)
  is_archived:        { type: Number, default: 0 },
  archived_sprint_id: Number,
  wip_from_sprint_id: Number,
  unread_for:         { type: [Number], default: [] },
  sprint_plan:        { type: String, default: null },
  created_at:         { type: String, default: () => new Date().toISOString() },
  updated_at:         { type: String, default: () => new Date().toISOString() },
}, { _id: false });
export const TaskModel = mongoose.models.Task || mongoose.model('Task', TaskSchema);

// ── Holiday ───────────────────────────────────────────────────────────────
const HolidaySchema = new Schema({
  id:         { type: Number, unique: true },
  title:      { type: String, required: true },
  start_date: String,
  end_date:   String,
  created_at: { type: String, default: () => new Date().toISOString() },
});
export const HolidayModel = mongoose.models.Holiday || mongoose.model('Holiday', HolidaySchema);

// ── UserVacation ──────────────────────────────────────────────────────────
const VacationSchema = new Schema({
  id:         { type: Number, unique: true },
  user_id:    Number,
  start_date: String,
  end_date:   String,
  note:       String,
  created_at: { type: String, default: () => new Date().toISOString() },
});
export const VacationModel = mongoose.models.Vacation || mongoose.model('Vacation', VacationSchema);

// ── Comment ───────────────────────────────────────────────────────────────
const CommentSchema = new Schema({
  id:                { type: Number, unique: true },
  task_id:           String,
  parent_comment_id: Number,
  author_id:         Number,
  author_name:       String,
  body:              String,
  images:            { type: [String], default: [] },
  created_at:        { type: String, default: () => new Date().toISOString() },
});
export const CommentModel = mongoose.models.Comment || mongoose.model('Comment', CommentSchema);

// ── TaskAttachment (Word / PDF files stored in the DB) ───────────────────
const TaskAttachmentSchema = new Schema({
  id:               { type: Number, unique: true },
  task_id:          String,
  filename:         String,
  mime:             String,
  size:             Number,
  data:             Buffer,
  uploaded_by:      Number,
  uploaded_by_name: String,
  created_at:       { type: String, default: () => new Date().toISOString() },
});
export const TaskAttachmentModel =
  mongoose.models.TaskAttachment || mongoose.model('TaskAttachment', TaskAttachmentSchema);

// ── UploadedImage (images pasted into task descriptions, stored in the DB) ─
const UploadedImageSchema = new Schema({
  mime:       String,
  size:       Number,
  data:       Buffer,
  created_at: { type: String, default: () => new Date().toISOString() },
});
export const UploadedImageModel =
  mongoose.models.UploadedImage || mongoose.model('UploadedImage', UploadedImageSchema);

// ── TaskLink ──────────────────────────────────────────────────────────────
const TaskLinkSchema = new Schema({
  id:         { type: Number, unique: true },
  task_id:    String,
  url:        String,
  label:      String,
  sort_order: { type: Number, default: 0 },
});
export const TaskLinkModel = mongoose.models.TaskLink || mongoose.model('TaskLink', TaskLinkSchema);

// ── TaskChecklistItem ─────────────────────────────────────────────────────
const TaskChecklistItemSchema = new Schema({
  id:          { type: Number, unique: true },
  task_id:     { type: String, required: true },
  title:       { type: String, required: true },
  description: String,
  completed:    { type: Boolean, default: false },
  assignee_ids: { type: [Number], default: [] },
  sort_order:   { type: Number, default: 0 },
  created_at:   { type: String, default: () => new Date().toISOString() },
});
export const TaskChecklistItemModel =
  mongoose.models.TaskChecklistItem || mongoose.model('TaskChecklistItem', TaskChecklistItemSchema);

// ── TaskHistory ───────────────────────────────────────────────────────────
const TaskHistorySchema = new Schema({
  id:         { type: Number, unique: true },
  task_id:    { type: String, required: true },
  user_id:    Number,
  user_name:  { type: String, default: 'מערכת' },
  action:     { type: String, required: true },
  created_at: { type: String, default: () => new Date().toISOString() },
});
export const TaskHistoryModel =
  mongoose.models.TaskHistory || mongoose.model('TaskHistory', TaskHistorySchema);

export async function recordHistory(
  taskId: string,
  userId: number | null,
  userName: string,
  action: string,
): Promise<void> {
  const id = await getNextId('task_history');
  await TaskHistoryModel.create({
    id, task_id: taskId, user_id: userId,
    user_name: userName || 'מערכת', action,
  });
}

// ── Notification ──────────────────────────────────────────────────────────
const NotificationSchema = new Schema({
  id:         { type: Number, unique: true },
  user_id:    Number,
  type:       String,
  message:    String,
  link:       String,
  is_read:    { type: Number, default: 0 },
  created_at: { type: String, default: () => new Date().toISOString() },
});
// PUSH-NOTIF (התחלה) — כל התראה חדשה במערכת נשלחת גם כ-Web Push. להסרה: מחקו את הבלוק עד "PUSH-NOTIF (סוף)"
NotificationSchema.post('save', async function (doc) {
  try {
    const { pushForNotification } = await import('@/lib/push/send');
    await pushForNotification(doc as unknown as { user_id?: number; message?: string; link?: string | null; id?: number });
  } catch { /* התראת דחיפה לעולם לא תשבור יצירת התראה */ }
});
// PUSH-NOTIF (סוף)
// TEAMS-NOTIF (התחלה) — כל התראה חדשה נשלחת גם ל-Teams האישי של המשתמש. להסרה: מחקו את הבלוק עד "TEAMS-NOTIF (סוף)"
NotificationSchema.post('save', async function (doc) {
  try {
    const { teamsForNotification } = await import('@/lib/teams/notify');
    await teamsForNotification(doc as unknown as { user_id?: number; message?: string; link?: string | null });
  } catch { /* התראת Teams לעולם לא תשבור יצירת התראה */ }
});
// TEAMS-NOTIF (סוף)

export const NotificationModel = mongoose.models.Notification || mongoose.model('Notification', NotificationSchema);

// ── Auth helpers ──────────────────────────────────────────────────────────
export async function createSession(userId: number): Promise<string> {
  const token = crypto.randomUUID();
  const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  await SessionModel.create({ token, user_id: userId, expires_at: expires });
  return token;
}

export async function getUserBySession(token: string) {
  const session = await SessionModel.findOne({ token });
  if (!session || session.expires_at < new Date().toISOString()) return undefined;
  const user = await UserModel.findOne({ id: session.user_id });
  if (!user) return undefined;
  return {
    id: user.id, name: user.name, email: user.email, role: user.role,
    is_admin: user.is_admin,
    can_see_master: user.can_see_master, can_see_spec: user.can_see_spec,
    can_see_design: user.can_see_design, can_see_dev: user.can_see_dev,
    can_see_qa: user.can_see_qa ?? 1,
  };
}

export async function deleteSession(token: string): Promise<void> {
  await SessionModel.deleteOne({ token });
}

// ── Task ID helpers ───────────────────────────────────────────────────────
export async function getNextTaskId(): Promise<{ id: string; sequence: number }> {
  const doc = await Counter.findByIdAndUpdate(
    'task_sequence',
    { $inc: { seq: 1 } },
    { new: true, upsert: true },
  );
  return { id: String(doc.seq), sequence: doc.seq };
}

export async function getDuplicateTaskId(parentSequence: number): Promise<string> {
  let decimal = 1;
  while (decimal < 100) {
    const candidateId = `${parentSequence}.${decimal}`;
    const existing = await TaskModel.findById(candidateId);
    if (!existing) return candidateId;
    decimal++;
  }
  return `${parentSequence}.${Date.now()}`;
}

// ── Format task with user names ───────────────────────────────────────────
export async function formatTask(task: any) {
  const userIds = [task.assignee_id, task.backend_dev_id, task.frontend_dev_id].filter(Boolean);
  const users = userIds.length ? await UserModel.find({ id: { $in: userIds } }) : [];
  const umap: Record<number, string> = {};
  for (const u of users) umap[u.id] = u.name;
  return {
    id: task._id,
    parent_id: task.parent_id ?? null,
    sequence: task.sequence,
    title: task.title,
    description: task.description ?? null,
    responsible_team: task.responsible_team,
    status: task.status,
    priority: task.priority,
    assignee_id: task.assignee_id ?? null,
    assignee_name: task.assignee_id ? (umap[task.assignee_id] ?? null) : null,
    backend_dev_id: task.backend_dev_id ?? null,
    backend_dev_name: task.backend_dev_id ? (umap[task.backend_dev_id] ?? null) : null,
    frontend_dev_id: task.frontend_dev_id ?? null,
    frontend_dev_name: task.frontend_dev_id ? (umap[task.frontend_dev_id] ?? null) : null,
    backend_effort: task.backend_effort ?? null,
    frontend_effort: task.frontend_effort ?? null,
    backend_remaining: task.backend_remaining ?? null,
    frontend_remaining: task.frontend_remaining ?? null,
    features: task.features ?? [],
    backend_progress: task.backend_progress ?? null,
    frontend_progress: task.frontend_progress ?? null,
    us_text: task.us_text ?? null,
    us_link: task.us_link ?? null,
    env_dev: task.env_dev ?? 0,
    env_preprod: task.env_preprod ?? 0,
    env_prod: task.env_prod ?? 0,
    tests_passed: task.tests_passed ?? 0,
    progress: task.progress ?? 0,
    dev_side: task.dev_side ?? 'both',
    is_frozen: task.is_frozen ?? 0,
    is_spec_locked: task.is_spec_locked ?? 0,
    is_design_locked: task.is_design_locked ?? 0,
    flag: task.flag ?? 0,
    sort_order: task.sort_order ?? 0,
    lead_order: task.lead_order ?? null,
    is_archived: task.is_archived ?? 0,
    archived_sprint_id: task.archived_sprint_id ?? null,
    wip_from_sprint_id: task.wip_from_sprint_id ?? null,
    unread_for: task.unread_for ?? [],
    sprint_plan: task.sprint_plan ?? null,
    created_at: task.created_at,
    updated_at: task.updated_at,
  };
}

// ── Mark task unread for all users except actor ───────────────────────────
export async function markTaskUnread(taskId: string, exceptUserId: number | null): Promise<void> {
  const allUsers = await UserModel.find({}, { id: 1 });
  const unreadFor = allUsers.map((u: { id: number }) => u.id).filter((id: number) => id !== exceptUserId);
  await TaskModel.findByIdAndUpdate(taskId, { $set: { unread_for: unreadFor } });
}

// ── Seed defaults ─────────────────────────────────────────────────────────
let seeded = false;
async function seedDefaults() {
  if (seeded) return;
  seeded = true;

  // Admin user
  const adminEmail = 'danielba@elad.co.il';
  const existing = await UserModel.findOne({ email: adminEmail });
  if (!existing) {
    const defaultPass = process.env.ADMIN_DEFAULT_PASSWORD;
    if (!defaultPass) throw new Error('ADMIN_DEFAULT_PASSWORD env var is not set');
    const hash = bcrypt.hashSync(defaultPass, 10);
    const id = await getNextId('users');
    await UserModel.create({
      id, name: 'דניאל באבו', email: adminEmail, password_hash: hash,
      is_admin: 1, can_see_master: 1, can_see_spec: 1, can_see_design: 1, can_see_dev: 1, can_see_qa: 1,
    });
  } else {
    await UserModel.updateOne({ email: adminEmail }, { $set: { name: 'דניאל באבו' } });
  }

  // Default sprints
  const sprintNames = ['ספרינט נוכחי', 'ספרינט הבא', 'ספרינט הבא הבא'];
  for (let i = 0; i < sprintNames.length; i++) {
    const ex = await SprintModel.findOne({ sprint_order: i });
    if (!ex) {
      const id = await getNextId('sprints');
      await SprintModel.create({ id, sprint_order: i, name: sprintNames[i] });
    }
  }

  // Sync task counter
  const maxTask = await TaskModel.findOne({}, {}, { sort: { sequence: -1 } });
  if (maxTask?.sequence) {
    await Counter.findByIdAndUpdate('task_sequence', { $max: { seq: maxTask.sequence } }, { upsert: true });
  }
}

export default connectDB;

// ── SessionUser type (used by userContext) ────────────────────────────────
export interface SessionUser {
  id: number;
  name: string;
  email: string;
  role: string | null;
  is_admin: number;
  can_see_master: number;
  can_see_spec: number;
  can_see_design: number;
  can_see_dev: number;
  can_see_qa: number;
}
