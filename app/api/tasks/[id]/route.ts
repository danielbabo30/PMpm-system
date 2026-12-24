import { NextRequest, NextResponse } from 'next/server';
import {
  connectDB,
  TaskModel,
  UserModel,
  CommentModel,
  TaskLinkModel,
  TaskAttachmentModel,
  NotificationModel,
  formatTask,
  getNextId,
  getUserBySession,
  recordHistory,
} from '@/db/mongodb';
import { sendAssignmentEmail } from '@/lib/email';
import { overallProgress, clampPct } from '@/lib/progress';

type Params = { params: Promise<{ id: string }> };

// ── Field display labels ──────────────────────────────────────────────────
const FIELD_LABELS: Record<string, string> = {
  title:           'כותרת',
  status:          'סטטוס',
  priority:        'עדיפות',
  responsible_team:'צוות',
  assignee_id:     'גורם מבצע',
  backend_dev_id:  'מפתח BE',
  frontend_dev_id: 'מפתח FE',
  backend_effort:  'מאמץ BE',
  sprint_span:     'משך בספרינטים',
  frontend_effort: 'מאמץ FE',
  tests_passed:    'תרחישי בדיקות',
  backend_progress: 'התקדמות BE',
  frontend_progress:'התקדמות FE',
  us_text:          'US',
  us_link:          'קישור US',
  env_dev:          'סביבת DEV',
  env_preprod:      'סביבת PP',
  env_prod:         'סביבת P',
  is_frozen:        'הקפאה',
  is_spec_locked:   'אפיון סגור',
  is_design_locked: 'עיצוב סגור',
  description:     'תיאור',
  flag:            'דגל',
};

// Resolve numeric user IDs to names for history display
async function resolveUserName(id: number | null | undefined): Promise<string> {
  if (!id) return '—';
  const u = await UserModel.findOne({ id });
  return u?.name ?? String(id);
}

// ── GET ───────────────────────────────────────────────────────────────────
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    await connectDB();

    const task = await TaskModel.findById(id);
    if (!task) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const allComments = await CommentModel.find({ task_id: id }).sort({ created_at: 1 });
    const links = await TaskLinkModel.find({ task_id: id }).sort({ sort_order: 1 });

    const topLevel = allComments.filter((c) => !c.parent_comment_id);
    const replies = allComments.filter((c) => !!c.parent_comment_id);

    const commentTree = topLevel.map((c) => ({
      id: c.id,
      task_id: c.task_id,
      parent_comment_id: c.parent_comment_id ?? null,
      author_id: c.author_id ?? null,
      author_name: c.author_name ?? null,
      body: c.body,
      created_at: c.created_at,
      replies: replies
        .filter((r) => r.parent_comment_id === c.id)
        .map((r) => ({
          id: r.id,
          task_id: r.task_id,
          parent_comment_id: r.parent_comment_id ?? null,
          author_id: r.author_id ?? null,
          author_name: r.author_name ?? null,
          body: r.body,
          created_at: r.created_at,
          replies: [],
        })),
    }));

    const taskLinks = links.map((l) => ({
      id: l.id,
      task_id: l.task_id,
      url: l.url,
      label: l.label ?? null,
      sort_order: l.sort_order,
    }));

    const formatted = await formatTask(task);
    return NextResponse.json({ ...formatted, comments: commentTree, links: taskLinks });
  } catch (err) {
    console.error('[GET /api/tasks/[id]]', err);
    return NextResponse.json({ error: 'שגיאת שרת' }, { status: 500 });
  }
}

// ── PATCH ─────────────────────────────────────────────────────────────────
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    await connectDB();

    const body = await req.json();

    const existing = await TaskModel.findById(id);
    if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const allowed = [
      'title', 'description', 'responsible_team', 'status', 'priority',
      'assignee_id', 'backend_dev_id', 'frontend_dev_id', 'dev_side',
      'backend_effort', 'frontend_effort', 'backend_remaining', 'frontend_remaining', 'sprint_span',
      'tests_passed', 'progress', 'is_frozen', 'features', 'mgmt_scope', 'mgmt_tags',
      'backend_progress', 'frontend_progress', 'us_text', 'us_link',
      'env_dev', 'env_preprod', 'env_prod',
      'is_spec_locked', 'is_design_locked', 'flag',
      'sort_order', 'wip_from_sprint_id', 'sprint_plan',
      'is_archived',
    ];

    const updates: Record<string, unknown> = {};
    for (const field of allowed) {
      if (field in body) {
        updates[field] = body[field] ?? null;
      }
    }

    if ('sprint_span' in updates) {
      const n = Number(updates.sprint_span);
      if (!Number.isInteger(n) || n < 1 || n > 12) {
        return NextResponse.json({ error: 'משך בספרינטים חייב להיות מספר שלם בין 1 ל-12' }, { status: 400 });
      }
      updates.sprint_span = n;
    }

    if (!Object.keys(updates).length) {
      return NextResponse.json({ error: 'No valid fields' }, { status: 400 });
    }

    // Link hours and progress per side: progress % ⇄ remaining hours (remaining = effort × (1 − progress))
    {
      const ex = existing as unknown as Record<string, unknown>;
      for (const side of ['backend', 'frontend'] as const) {
        const eK = `${side}_effort`, rK = `${side}_remaining`, pK = `${side}_progress`;
        const effort = Number(eK in updates ? updates[eK] : ex[eK]);
        if (!Number.isFinite(effort) || effort <= 0) continue;
        const hasP = pK in updates, hasR = rK in updates, hasE = eK in updates;
        if (hasP && !hasR) {
          updates[rK] = Math.round(effort * (1 - clampPct(updates[pK]) / 100) * 10) / 10;
        } else if (hasR && !hasP && updates[rK] != null) {
          const rem = Math.max(0, Number(updates[rK]));
          updates[pK] = clampPct((1 - rem / effort) * 100);
        } else if (hasE && !hasR && !hasP) {
          const curP = clampPct((ex[pK] as number | null | undefined) ?? (ex.progress as number | null | undefined) ?? 0);
          updates[rK] = Math.round(effort * (1 - curP / 100) * 10) / 10;
        }
      }
    }

    // Per-side progress drives the task's overall progress (used for sorting, sprint stats)
    if ('backend_progress' in updates || 'frontend_progress' in updates) {
      const ex = existing as unknown as Record<string, unknown>;
      const merged = {
        progress:          ex.progress as number | null,
        dev_side:          ('dev_side' in updates ? updates.dev_side : ex.dev_side) as string | null,
        backend_dev_id:    ('backend_dev_id' in updates ? updates.backend_dev_id : ex.backend_dev_id) as number | null,
        frontend_dev_id:   ('frontend_dev_id' in updates ? updates.frontend_dev_id : ex.frontend_dev_id) as number | null,
        backend_progress:  ('backend_progress' in updates ? updates.backend_progress : ex.backend_progress) as number | null,
        frontend_progress: ('frontend_progress' in updates ? updates.frontend_progress : ex.frontend_progress) as number | null,
      };
      if ('backend_progress' in updates)  updates.backend_progress  = clampPct(updates.backend_progress);
      if ('frontend_progress' in updates) updates.frontend_progress = clampPct(updates.frontend_progress);
      merged.backend_progress  = 'backend_progress' in updates  ? updates.backend_progress as number  : merged.backend_progress;
      merged.frontend_progress = 'frontend_progress' in updates ? updates.frontend_progress as number : merged.frontend_progress;
      if (!('progress' in body)) updates.progress = overallProgress(merged);
    }

    updates.updated_at = new Date().toISOString();

    const updated = await TaskModel.findByIdAndUpdate(
      id,
      { $set: updates },
      { new: true },
    );

    if (!updated) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    // ── Notifications + Email on assignment ──────────────────────────────
    const token = req.cookies.get('pm-session')?.value;
    const sessionUser = token ? await getUserBySession(token) : null;
    const actorName = sessionUser?.name ?? 'מישהו';

    // Fields that represent "assigning a person to a task"
    const assignmentFields: Array<{ field: string; label: string }> = [
      { field: 'assignee_id',    label: 'גורם מבצע'   },
      { field: 'backend_dev_id', label: 'מפתח Back-end' },
      { field: 'frontend_dev_id',label: 'מפתח Front-end' },
    ];

    for (const { field } of assignmentFields) {
      if (!(field in body)) continue;
      const newId  = body[field];
      const oldId  = (existing as Record<string, unknown>)[field];
      if (!newId || newId === oldId) continue;

      // In-app notification
      const notifId = await getNextId('notifications');
      await NotificationModel.create({
        id: notifId,
        user_id: newId,
        type: 'assignment',
        message: `שויכת למשימה #${id}: ${existing.title}`,
        link: `/?task=${id}`,
      });

      // Email — fire-and-forget (don't fail the request if email fails)
      const assignee = await UserModel.findOne({ id: newId });
      if (assignee?.email) {
        sendAssignmentEmail({
          toEmail:         assignee.email,
          toName:          assignee.name,
          taskId:          id,
          taskTitle:       existing.title,
          taskDescription: existing.description ?? null,
          assignedBy:      actorName,
        }).catch(err => console.error('[email:assignment]', err));
      }
    }

    // ── History ───────────────────────────────────────────────────────────
    const actorId = sessionUser?.id ?? null;

    const historyFields = [
      'title', 'description', 'responsible_team', 'status', 'priority',
      'assignee_id', 'backend_dev_id', 'frontend_dev_id',
      'backend_effort', 'frontend_effort', 'backend_remaining', 'frontend_remaining', 'sprint_span',
      'tests_passed', 'is_frozen',
      'is_spec_locked', 'is_design_locked', 'flag',
      'us_text', 'us_link', 'env_dev', 'env_preprod', 'env_prod',
    ];

    for (const field of historyFields) {
      if (!(field in updates)) continue;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const oldRaw = (existing as any)[field];
      const newRaw = updates[field];
      if (oldRaw === newRaw) continue;
      if (oldRaw == null && newRaw == null) continue;

      const label = FIELD_LABELS[field] ?? field;
      let action: string;

      if (field === 'description') {
        action = 'עדכון תיאור';
      } else if (field === 'tests_passed') {
        action = `תרחישי בדיקות: ${newRaw ? 'בוצעו ✓' : 'לא בוצעו'}`;
      } else if (field === 'env_dev' || field === 'env_preprod' || field === 'env_prod') {
        action = `${label}: ${newRaw ? 'הועלה ✓' : 'לא הועלה'}`;
      } else if (field === 'is_frozen') {
        action = newRaw ? 'משימה הוקפאה ❄️' : 'הקפאת משימה בוטלה';
      } else if (field === 'is_spec_locked') {
        action = newRaw ? 'אפיון סגור 🔒' : 'אפיון נפתח';
      } else if (field === 'is_design_locked') {
        action = newRaw ? 'עיצוב סגור 🔒' : 'עיצוב נפתח';
      } else if (field === 'flag') {
        const flagLabels: Record<number, string> = { 0: 'ללא דגל', 1: '🚩 דגל אחד', 2: '🚩🚩 שני דגלים' };
        action = `דגל: ${flagLabels[newRaw as number] ?? String(newRaw)}`;
      } else if (field === 'assignee_id' || field === 'backend_dev_id' || field === 'frontend_dev_id') {
        const oldName = await resolveUserName(oldRaw as number | null);
        const newName = await resolveUserName(newRaw as number | null);
        action = `${label}: ${oldName} → ${newName}`;
      } else {
        const oldStr = oldRaw != null ? String(oldRaw) : '—';
        const newStr = newRaw != null ? String(newRaw) : '—';
        action = `${label}: ${oldStr} → ${newStr}`;
      }

      await recordHistory(id, actorId, actorName, action);
    }

    // Propagate description to parent task if this is a child task
    if ('description' in updates && updated.parent_id) {
      await TaskModel.findByIdAndUpdate(
        updated.parent_id,
        { $set: { description: updates.description, updated_at: new Date().toISOString() } },
      );
    }

    const formatted = await formatTask(updated);
    return NextResponse.json(formatted);
  } catch (err) {
    console.error('[PATCH /api/tasks/[id]]', err);
    return NextResponse.json({ error: 'שגיאת שרת' }, { status: 500 });
  }
}

// ── DELETE ────────────────────────────────────────────────────────────────
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    await connectDB();
    const result = await TaskModel.deleteOne({ _id: id });
    if (result.deletedCount === 0) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    await TaskAttachmentModel.deleteMany({ task_id: id });
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[DELETE /api/tasks/[id]]', err);
    return NextResponse.json({ error: 'שגיאת שרת' }, { status: 500 });
  }
}
