import { NextRequest, NextResponse } from 'next/server';
import { connectDB, TaskModel, TaskAttachmentModel, getNextId, getUserBySession, recordHistory } from '@/db/mongodb';

type Params = { params: Promise<{ id: string }> };

// Vercel functions accept request bodies up to ~4.5MB, so files are capped below that.
const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024;

const ALLOWED: Record<string, string> = {
  pdf:  'application/pdf',
  doc:  'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

function fmt(a: { id: number; filename: string; mime: string; size: number; uploaded_by_name?: string | null; created_at: string }) {
  return {
    id: a.id, filename: a.filename, mime: a.mime, size: a.size,
    uploaded_by_name: a.uploaded_by_name ?? null, created_at: a.created_at,
  };
}

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    await connectDB();
    const list = await TaskAttachmentModel.find({ task_id: id }).select('-data').sort({ id: 1 });
    return NextResponse.json(list.map(fmt));
  } catch (err) {
    console.error('[GET attachments]', err);
    return NextResponse.json({ error: 'שגיאת שרת' }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    await connectDB();
    const task = await TaskModel.findById(id).select('_id');
    if (!task) return NextResponse.json({ error: 'המשימה לא נמצאה' }, { status: 404 });

    const form = await req.formData();
    const file = form.get('file') as File | null;
    if (!file) return NextResponse.json({ error: 'לא נבחר קובץ' }, { status: 400 });

    const ext = (file.name.split('.').pop() ?? '').toLowerCase();
    if (!ALLOWED[ext]) return NextResponse.json({ error: 'מותרים רק קובצי PDF או Word (doc, docx)' }, { status: 400 });
    if (file.size > MAX_ATTACHMENT_BYTES) {
      return NextResponse.json({ error: 'הקובץ גדול מדי (מקסימום 4MB)' }, { status: 413 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    // sanity check on content: PDF header / OLE (doc) / ZIP (docx)
    const head = buffer.subarray(0, 4).toString('hex');
    const ok = ext === 'pdf' ? buffer.subarray(0, 5).toString('latin1') === '%PDF-'
             : ext === 'docx' ? head === '504b0304'
             : head === 'd0cf11e0';
    if (!ok) return NextResponse.json({ error: 'תוכן הקובץ אינו תואם לסוג שלו' }, { status: 400 });

    const token = req.cookies.get('pm-session')?.value;
    const user = token ? await getUserBySession(token) : null;

    const attId = await getNextId('task_attachments');
    const created = await TaskAttachmentModel.create({
      id: attId,
      task_id: id,
      filename: file.name,
      mime: ALLOWED[ext],
      size: buffer.length,
      data: buffer,
      uploaded_by: user?.id ?? null,
      uploaded_by_name: user?.name ?? null,
    });
    await recordHistory(id, user?.id ?? null, user?.name ?? 'מישהו', `הוסף קובץ: ${file.name}`);
    return NextResponse.json(fmt(created), { status: 201 });
  } catch (err) {
    console.error('[POST attachments]', err);
    return NextResponse.json({ error: 'שגיאה בהעלאת הקובץ' }, { status: 500 });
  }
}
