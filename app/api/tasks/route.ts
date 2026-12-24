import { NextRequest, NextResponse } from 'next/server';
import { connectDB, TaskModel, formatTask, getNextTaskId, markTaskUnread, getUserBySession } from '@/db/mongodb';

const DEFAULT_STATUS: Record<string, string> = {
  Specification: 'Awaiting Spec',
  Design: 'Awaiting UX',
  Development: 'Awaiting Dev',
};

export async function GET(req: NextRequest) {
  try {
    await connectDB();

    const { searchParams } = new URL(req.url);
    const team = searchParams.get('team');

    let filter: Record<string, unknown> = { is_archived: 0 };
    if (searchParams.get('frozen') === '1') {
      filter = { is_archived: 0, is_frozen: 1 };
    } else if (team === 'Development') {
      // Also include non-Dev tasks that have been sprint-planned
      filter = { is_archived: 0, $or: [{ responsible_team: 'Development' }, { sprint_plan: { $ne: null } }] };
    } else if (team) {
      filter.responsible_team = team;
    }

    const tasks = await TaskModel.find(filter).sort({ sort_order: 1, sequence: 1 });

    const formatted = await Promise.all(tasks.map((t) => formatTask(t)));
    return NextResponse.json(formatted);
  } catch (err) {
    console.error('[GET /api/tasks]', err);
    return NextResponse.json({ error: 'שגיאת שרת' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await connectDB();

    const body = await req.json();

    // body.draft: task created from the board's "new task" button — title is typed in the modal afterwards
    if (!body.title?.trim() && !body.draft) {
      return NextResponse.json({ error: 'Title is required' }, { status: 400 });
    }

    const team: string = body.responsible_team || 'Specification';
    const status: string = body.status || DEFAULT_STATUS[team] || 'Awaiting Spec';

    const { id, sequence } = await getNextTaskId();

    const maxOrderDoc = await TaskModel.findOne(
      { responsible_team: team, status },
      { sort_order: 1 },
    ).sort({ sort_order: -1 });
    const maxOrder = maxOrderDoc?.sort_order ?? -1;

    const task = await TaskModel.create({
      _id: id,
      sequence,
      title: (body.title ?? '').trim(),
      description: body.description || null,
      responsible_team: team,
      status,
      priority: body.priority || 'Medium',
      assignee_id: body.assignee_id || null,
      backend_dev_id: body.backend_dev_id || null,
      frontend_dev_id: body.frontend_dev_id || null,
      backend_effort: body.backend_effort || null,
      frontend_effort: body.frontend_effort || null,
      backend_remaining: body.backend_effort || null,
      frontend_remaining: body.frontend_effort || null,
      tests_passed: body.tests_passed ? 1 : 0,
      sort_order: maxOrder + 1,
      mgmt_scope: ['internal', 'infra'].includes(body.mgmt_scope) ? body.mgmt_scope : 'limor',
      mgmt_tags: Array.isArray(body.mgmt_tags) ? body.mgmt_tags : [],
    });

    const token = req.cookies.get('pm-session')?.value;
    const creator = token ? await getUserBySession(token) : null;
    await markTaskUnread(id, creator?.id ?? null);

    const formatted = await formatTask(task);
    return NextResponse.json(formatted, { status: 201 });
  } catch (err) {
    console.error('[POST /api/tasks]', err);
    return NextResponse.json({ error: 'שגיאת שרת' }, { status: 500 });
  }
}
