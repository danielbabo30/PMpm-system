import { NextRequest, NextResponse } from 'next/server';
import { connectDB, TaskModel, UserModel, NotificationModel, formatTask, getUserBySession, recordHistory, getNextId, markTaskUnread } from '@/db/mongodb';
import { TEAM_LABELS, STATUS_LABELS } from '@/lib/constants';

type Params = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Params) {
  try {
    await connectDB();

    const { id } = await params;
    const body: { toTeam: string; toStatus: string } = await req.json();

    const existing = await TaskModel.findById(id);
    if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    // Sprint routing rule: when moving to Development, check by task ID if the task
    // is assigned to a sprint (sprint_plan). If yes → land there. If no → Awaiting Dev.
    const SPRINT_STATUSES = ['Current Sprint', 'Next Sprint', 'Sprint After Next'];
    let targetStatus = body.toStatus;
    if (body.toTeam === 'Development') {
      if (existing.sprint_plan && SPRINT_STATUSES.includes(existing.sprint_plan)) {
        targetStatus = existing.sprint_plan;
      } else {
        targetStatus = 'Awaiting Dev';
      }
    }

    const $setFields: Record<string, unknown> = {
      responsible_team: body.toTeam,
      status: targetStatus,
      updated_at: new Date().toISOString(),
    };
    // Only clear sprint_plan when the task actually moves to Development
    if (body.toTeam === 'Development') {
      $setFields.sprint_plan = null;
    }

    const updated = await TaskModel.findByIdAndUpdate(
      id,
      { $set: $setFields },
      { new: true },
    );

    if (!updated) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    // ── History ───────────────────────────────────────────────────────────
    const token = req.cookies.get('pm-session')?.value;
    const sessionUser = token ? await getUserBySession(token) : null;
    const actorId   = sessionUser?.id   ?? null;
    const actorName = sessionUser?.name ?? 'משתמש';

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const fromTeamLabel   = (TEAM_LABELS as any)[existing.responsible_team]  ?? existing.responsible_team;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const toTeamLabel     = (TEAM_LABELS as any)[body.toTeam]                ?? body.toTeam;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const toStatusLabel   = (STATUS_LABELS as any)[body.toStatus]            ?? body.toStatus;

    await recordHistory(
      id, actorId, actorName,
      `העברה: ${fromTeamLabel} → ${toTeamLabel} (${toStatusLabel})`,
    );

    // Mark task unread for all users except actor
    await markTaskUnread(id, actorId);

    // Notify dev team lead when task moves to Development
    if (body.toTeam === 'Development') {
      const leads = await UserModel.find({ role: 'ראש צוות פיתוח' });
      for (const lead of leads) {
        const notifId = await getNextId('notifications');
        await NotificationModel.create({
          id: notifId,
          user_id: lead.id,
          type: 'assignment',
          message: `משימה #${id} הועברה לפיתוח: ${existing.title}`,
          link: `/?task=${id}`,
        });
      }
    }

    const formatted = await formatTask(updated);
    return NextResponse.json(formatted);
  } catch (err) {
    console.error('[POST /api/tasks/[id]/transfer]', err);
    return NextResponse.json({ error: 'שגיאת שרת' }, { status: 500 });
  }
}
