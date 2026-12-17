import { NextRequest, NextResponse } from 'next/server';
import { connectDB, TaskAttachmentModel, getUserBySession, recordHistory } from '@/db/mongodb';

type Params = { params: Promise<{ id: string; attId: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { id, attId } = await params;
    await connectDB();
    const att = await TaskAttachmentModel.findOne({ id: Number(attId), task_id: id });
    if (!att) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const inline = att.mime === 'application/pdf';
    const name = encodeURIComponent(att.filename);
    return new NextResponse(new Uint8Array(att.data as Buffer), {
      headers: {
        'Content-Type': att.mime,
        'Content-Length': String(att.size),
        'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${name}`,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    console.error('[GET attachment]', err);
    return NextResponse.json({ error: 'שגיאת שרת' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const { id, attId } = await params;
    await connectDB();
    const att = await TaskAttachmentModel.findOneAndDelete({ id: Number(attId), task_id: id }).select('-data');
    if (!att) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const token = req.cookies.get('pm-session')?.value;
    const user = token ? await getUserBySession(token) : null;
    await recordHistory(id, user?.id ?? null, user?.name ?? 'מישהו', `הוסר קובץ: ${att.filename}`);
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[DELETE attachment]', err);
    return NextResponse.json({ error: 'שגיאת שרת' }, { status: 500 });
  }
}
