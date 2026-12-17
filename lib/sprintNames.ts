import { SprintModel } from '@/db/mongodb';

const numeric = (n: unknown): number | null => {
  const s = String(n ?? '').trim();
  return /^\d+$/.test(s) ? Number(s) : null;
};

/** Highest numeric sprint name that exists anywhere (active or archived), or 0. */
export async function maxSprintNumber(): Promise<number> {
  const all = await SprintModel.find({}, { name: 1 });
  let max = 0;
  for (const s of all) {
    const n = numeric(s.name);
    if (n !== null && n > max) max = n;
  }
  return max;
}

/** Name for a newly opened sprint: one above the highest existing sprint number. */
export async function nextSprintName(): Promise<string> {
  return String((await maxSprintNumber()) + 1);
}

/**
 * Active sprints (current / next / after-next) must carry running numbers.
 * A sprint whose name isn't a number (e.g. the old "ספרינט חדש" placeholder) gets the number after
 * the sprint before it (the current sprint gets the number after the highest existing one).
 * Custom text names that a user typed on purpose are left alone only if the sprint before is also
 * non-numeric — numbering never overwrites a numeric name.
 */
export async function ensureSprintNames(): Promise<void> {
  const active = await SprintModel.find({ sprint_order: { $gte: 0 } }).sort({ sprint_order: 1 });
  let last: number | null = null;
  for (const s of active) {
    const n = numeric(s.name);
    if (n !== null) { last = n; continue; }
    // placeholder names only; a deliberately renamed sprint keeps its text
    if (String(s.name ?? '').trim() !== 'ספרינט חדש' && String(s.name ?? '').trim() !== '') continue;
    const base: number = last ?? (await maxSprintNumber());
    const name = String(base + 1);
    await SprintModel.updateOne({ id: s.id }, { $set: { name, updated_at: new Date().toISOString() } });
    last = base + 1;
  }
}
