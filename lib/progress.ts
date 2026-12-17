interface ProgressTask {
  progress?: number | null;
  backend_progress?: number | null;
  frontend_progress?: number | null;
  dev_side?: string | null;
  backend_dev_id?: number | null;
  frontend_dev_id?: number | null;
}

export type DevSide = 'backend' | 'frontend';

// Sides that count toward the task. With dev_side 'both', only assigned sides count
// (when at least one developer is assigned).
export function taskSides(t: ProgressTask): { be: boolean; fe: boolean } {
  const side = t.dev_side ?? 'both';
  let be = side !== 'frontend';
  let fe = side !== 'backend';
  if (be && fe && (t.backend_dev_id || t.frontend_dev_id)) {
    be = !!t.backend_dev_id;
    fe = !!t.frontend_dev_id;
  }
  return { be, fe };
}

// Tasks created before per-side progress existed fall back to the overall value
export function sideProgress(t: ProgressTask, side: DevSide): number {
  const v = side === 'backend' ? t.backend_progress : t.frontend_progress;
  return clampPct(v ?? t.progress ?? 0);
}

export function overallProgress(t: ProgressTask): number {
  const { be, fe } = taskSides(t);
  const b = sideProgress(t, 'backend');
  const f = sideProgress(t, 'frontend');
  if (be && fe) return Math.round((b + f) / 2);
  if (be) return b;
  if (fe) return f;
  return Math.max(b, f);
}

export function clampPct(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}
