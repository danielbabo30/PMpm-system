// AZURE-DEV-BTN (experimental) — delete this file to revert
export async function createAzureUs(taskId: string, title: string): Promise<void> {
  if (!window.confirm(`ליצור US ב-Azure DevOps עבור:\n"${title}" ?`)) return;
  try {
    const res = await fetch('/api/azure/create-us', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { window.alert(data.error ?? 'יצירת הטיקט נכשלה'); return; }
    if (data.warning) window.alert(data.warning);
    window.location.reload();
  } catch {
    window.alert('יצירת הטיקט נכשלה (שגיאת רשת)');
  }
}

/** Create a US for every task in the list that has no ticket yet (skips linked ones). */
export async function createAzureUsForTasks(tasks: { id: string; title: string; us_link?: string | null }[], label: string): Promise<void> {
  const pending = tasks.filter(t => !t.us_link);
  const skipped = tasks.length - pending.length;
  if (pending.length === 0) { window.alert(`בכל המשימות ב-${label} כבר יש טיקט (${skipped}).`); return; }
  if (!window.confirm(`ליצור ${pending.length} טיקטים ב-Azure DevOps עבור ${label}?${skipped ? `\n${skipped} משימות עם טיקט קיים יידלגו.` : ''}`)) return;

  let created = 0, noIteration = 0;
  const failed: string[] = [];
  for (const t of pending) {
    try {
      const res = await fetch('/api/azure/create-us', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ taskId: t.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) { created++; if (data.warning) noIteration++; }
      else if (res.status !== 409) failed.push(`#${t.id}: ${data.error ?? res.status}`);
    } catch {
      failed.push(`#${t.id}: שגיאת רשת`);
    }
  }
  window.alert(
    `נוצרו ${created} טיקטים` +
    (skipped ? `, ${skipped} דולגו (כבר היה טיקט)` : '') +
    (noIteration ? `\n${noIteration} נוצרו בלי שיוך לספרינט` : '') +
    (failed.length ? `\nנכשלו ${failed.length}:\n${failed.slice(0, 5).join('\n')}` : ''),
  );
  window.location.reload();
}
