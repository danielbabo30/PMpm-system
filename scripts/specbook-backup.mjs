// גיבוי מלא של ספר האפיון לפני הסרה: ישויות (JSON) + קבצי docx מקוריים + אפיקים.
// שימוש:  MONGODB_URI=... [SPECBOOK_DB_NAME=pmdb] node scripts/specbook-backup.mjs [outDir]
// קריאה בלבד — לא משנה כלום ב-DB.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';

const uri = process.env.MONGODB_URI;
if (!uri) { console.error('חסר MONGODB_URI'); process.exit(1); }
const dbName = process.env.SPECBOOK_DB_NAME || 'pmdb';
const out = process.argv[2] ?? `specbook-backup-${new Date().toISOString().slice(0, 10)}`;

const conn = await mongoose.createConnection(uri, { dbName }).asPromise();
await mkdir(path.join(out, 'files'), { recursive: true });
for (const name of ['specentities', 'spectracks', 'specinboxes']) {
  const docs = await conn.db.collection(name).find({}).toArray();
  await writeFile(path.join(out, `${name}.json`), JSON.stringify(docs, null, 2));
  console.log(`${name}: ${docs.length}`);
}
let n = 0;
for await (const f of conn.db.collection('specfiles').find({})) {
  const buf = f.data?.buffer ?? f.data;
  const ext = (f.name || '').split('.').pop() || 'bin';
  if (buf) await writeFile(path.join(out, 'files', `${f._id}.${ext}`), Buffer.from(buf));
  n++;
}
console.log(`specfiles: ${n}  →  ${out}/`);
await conn.close();
