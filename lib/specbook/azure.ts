// הגדרות Azure DevOps (משתמש באותם משתנים כמו כפתור "צור US" הקיים)
export const AZ = {
  org: () => (process.env.AZURE_DEVOPS_ORG_URL ?? 'https://dev.azure.com/eladdigitaldevops').replace(/\/$/, ''),
  project: () => process.env.AZURE_DEVOPS_PROJECT ?? 'MOD-Sapakim',
  pat: () => process.env.AZURE_DEVOPS_PAT,
  types: () => (process.env.SPECBOOK_AZURE_WI_TYPES ?? 'Product Backlog Item,Task,Bug').split(',').map(s => s.trim()).filter(Boolean),
  auth: () => 'Basic ' + Buffer.from(`:${process.env.AZURE_DEVOPS_PAT}`).toString('base64'),
};

/** כתובת בסיס של האפליקציה, לקישור חזרה מתוך המשימה */
export function appBase(origin: string): string {
  const env = process.env.APP_URL;
  return (env && !/localhost|127\.0\.0\.1/.test(env) ? env : origin).replace(/\/$/, '');
}

export const wiUrl = (id: number) => `${AZ.org()}/${encodeURIComponent(AZ.project())}/_workitems/edit/${id}`;
