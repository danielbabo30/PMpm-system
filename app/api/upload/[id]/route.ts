import { NextRequest, NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import { connectDB, UploadedImageModel } from '@/db/mongodb';

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    if (!isValidObjectId(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    await connectDB();
    const img = await UploadedImageModel.findById(id);
    if (!img) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return new NextResponse(new Uint8Array(img.data as Buffer), {
      headers: {
        'Content-Type': img.mime,
        'Content-Length': String(img.size),
        'Cache-Control': 'private, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (e) {
    console.error('[GET upload]', e);
    return NextResponse.json({ error: 'שגיאת שרת' }, { status: 500 });
  }
}
