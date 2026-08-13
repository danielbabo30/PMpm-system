import { NextRequest, NextResponse } from 'next/server';
import { connectDB, CommentModel } from '@/db/mongodb';

type Params = { params: Promise<{ id: string; commentId: string }> };

export async function PATCH(req: NextRequest, { params }: Params) {
  await connectDB();
  const { commentId } = await params;
  const body = await req.json();

  const images: string[] = Array.isArray(body.images) ? body.images.slice(0, 10) : [];

  if (body.body !== undefined && typeof body.body !== 'string') {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 });
  }

  const $set: Record<string, unknown> = {};
  if (body.body !== undefined) $set.body = body.body.trim();
  if (body.images !== undefined) $set.images = images;

  if (Object.keys($set).length === 0) {
    return NextResponse.json({ error: 'Nothing to update' }, { status: 400 });
  }

  const updated = await CommentModel.findOneAndUpdate(
    { id: Number(commentId) },
    { $set },
    { new: true },
  );

  if (!updated) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  return NextResponse.json({
    id: updated.id,
    body: updated.body,
    images: updated.images ?? [],
  });
}
