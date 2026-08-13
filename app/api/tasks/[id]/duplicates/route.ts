import { NextRequest, NextResponse } from 'next/server';
import { connectDB, TaskModel, formatTask } from '@/db/mongodb';

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  const { id } = await params;
  await connectDB();
  const tasks = await TaskModel.find({ parent_id: id }).sort({ _id: 1 });
  const formatted = await Promise.all(tasks.map(formatTask));
  return NextResponse.json(formatted);
}
