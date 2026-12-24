import type { Metadata } from 'next';
import MasterView from '@/components/board/MasterView';
import { connectDB, TaskModel } from '@/db/mongodb';

// תצוגה מקדימה של קישור (Teams/Slack/WhatsApp): בתיאור יופיע שם המשימה במקום הטקסט הכללי
export async function generateMetadata(
  { searchParams }: { searchParams: Promise<{ task?: string }> },
): Promise<Metadata> {
  const { task } = await searchParams;
  const id = Number(task);
  if (!task || !Number.isInteger(id) || id <= 0) return {};
  try {
    await connectDB();
    const t = await TaskModel.findById(id, { title: 1 }).lean<{ title?: string }>();
    const title = t?.title?.trim();
    if (!title) return {};
    return { description: title, openGraph: { title: 'מערכת ניהול פרויקטים', description: title } };
  } catch {
    return {};
  }
}

export default function MasterPage() {
  return <MasterView />;
}
