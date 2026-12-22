// AZURE-DEV-BTN (experimental) — shared: fetch child work items of a US
const ORG_URL = process.env.AZURE_DEVOPS_ORG_URL ?? 'https://dev.azure.com/eladdigitaldevops';
const PROJECT = process.env.AZURE_DEVOPS_PROJECT ?? 'MOD-Sapakim';

export interface AzureChild { id: number; title: string; state: string; type: string; remaining: number | null; assignee: string | null; url: string }

export function parseUsId(task: { us_link?: string | null; us_text?: string | null }): string | null {
  return /\/edit\/(\d+)/.exec(task.us_link ?? '')?.[1] ?? (/^\d+$/.test((task.us_text ?? '').trim()) ? task.us_text!.trim() : null);
}

export async function fetchAzureChildren(usId: string, pat: string): Promise<{ usTitle: string; items: AzureChild[] }> {
  const headers = { Authorization: 'Basic ' + Buffer.from(`:${pat}`).toString('base64') };
  const base = `${ORG_URL}/${encodeURIComponent(PROJECT)}/_apis/wit`;
  const parentRes = await fetch(`${base}/workitems/${usId}?$expand=relations&api-version=7.1`, { headers, cache: 'no-store' });
  if (!parentRes.ok) throw new Error(`Azure DevOps: שגיאה ${parentRes.status}`);
  const parent = await parentRes.json();
  const ids: number[] = (parent.relations ?? [])
    .filter((r: { rel: string }) => r.rel === 'System.LinkTypes.Hierarchy-Forward')
    .map((r: { url: string }) => Number(r.url.split('/').pop()))
    .filter(Boolean);
  let items: AzureChild[] = [];
  if (ids.length) {
    const fields = 'System.Title,System.State,System.WorkItemType,System.AssignedTo,Microsoft.VSTS.Scheduling.RemainingWork';
    const r = await fetch(`${base}/workitems?ids=${ids.join(',')}&fields=${fields}&api-version=7.1`, { headers, cache: 'no-store' });
    if (!r.ok) throw new Error(`Azure DevOps: שגיאה ${r.status}`);
    const data = await r.json();
    items = (data.value ?? []).map((w: { id: number; fields: Record<string, any> }) => ({
      id: w.id,
      title: w.fields['System.Title'] ?? '',
      state: w.fields['System.State'] ?? '',
      type: w.fields['System.WorkItemType'] ?? '',
      remaining: w.fields['Microsoft.VSTS.Scheduling.RemainingWork'] ?? null,
      assignee: w.fields['System.AssignedTo']?.displayName ?? null,
      url: `${ORG_URL}/${encodeURIComponent(PROJECT)}/_workitems/edit/${w.id}`,
    }));
  }
  return { usTitle: parent.fields?.['System.Title'] ?? '', items };
}
