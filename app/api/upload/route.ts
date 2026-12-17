import { NextRequest, NextResponse } from 'next/server';
import { connectDB, UploadedImageModel } from '@/db/mongodb';

// Vercel limits request bodies to ~4.5MB
const MAX_BYTES = 4 * 1024 * 1024;

function sniff(b: Buffer): string | null {
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 6 && b.toString('ascii', 0, 3) === 'GIF') return 'image/gif';
  if (b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    if (!file) return NextResponse.json({ error: 'לא נשלח קובץ' }, { status: 400 });
    if (file.size > MAX_BYTES) return NextResponse.json({ error: 'התמונה גדולה מ-4MB' }, { status: 413 });

    const buffer = Buffer.from(await file.arrayBuffer());
    const mime = sniff(buffer);
    if (!mime) return NextResponse.json({ error: 'סוג תמונה לא נתמך (PNG / JPG / GIF / WEBP)' }, { status: 400 });

    await connectDB();
    const img = await UploadedImageModel.create({ mime, size: buffer.length, data: buffer });
    return NextResponse.json({ url: `/api/upload/${img._id}` });
  } catch (e) {
    console.error('Upload error:', e);
    return NextResponse.json({ error: 'שגיאת שרת בהעלאה' }, { status: 500 });
  }
}
