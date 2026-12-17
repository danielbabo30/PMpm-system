import { NextRequest, NextResponse } from 'next/server';
import { connectDB, TaskModel } from '@/db/mongodb';

// Persist the manual order of cards inside a team-lead-view column.
// Body: { orders: [{ id: string, order: number }] }. Does not touch updated_at (not a content change).
export async function POST(req: NextRequest) {
  try {
    await connectDB();
    const body = await req.json();
    const orders = Array.isArray(body?.orders) ? body.orders : [];
    const ops = orders
      .filter((o: { id?: unknown; order?: unknown }) => typeof o.id === 'string' && Number.isFinite(Number(o.order)))
      .map((o: { id: string; order: number }) => ({
        updateOne: { filter: { _id: o.id }, update: { $set: { lead_order: Number(o.order) } } },
      }));
    if (ops.length === 0) return NextResponse.json({ ok: true, modified: 0 });
    const res = await TaskModel.bulkWrite(ops);
    return NextResponse.json({ ok: true, modified: res.modifiedCount });
  } catch (err) {
    console.error('[POST /api/tasks/lead-order]', err);
    return NextResponse.json({ error: 'שגיאת שרת' }, { status: 500 });
  }
}
