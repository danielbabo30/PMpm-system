import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import mongoose from 'mongoose';
import { connectDB } from '@/db/mongodb';

export const dynamic = 'force-dynamic';

// Daily backup source for Power Automate. Authenticates with BACKUP_TOKEN (header
// `x-backup-token` or `Authorization: Bearer …`), not with the session cookie.
//
//   GET /api/backup?list=1          → collections with doc counts / approx size (for checking)
//   GET /api/backup                 → first page; the response has `file` (name to save as) and `next`
//   GET /api/backup?cursor=<next>   → following page … until `next` is null / `done` is true
// Paging keeps every response small enough for the serverless response limit.
const EXCLUDE = new Set(['sessions']); // login tokens: never backed up
const MAX_DOCS = 2000;
const MAX_BYTES = 3_000_000; // stay under the ~4.5MB serverless response limit

function authorized(req: NextRequest): boolean {
  const expected = process.env.BACKUP_TOKEN;
  if (!expected || expected.length < 16) return false;
  const h = req.headers.get('x-backup-token') ?? (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const a = Buffer.from(h);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(req: NextRequest) {
  if (!process.env.BACKUP_TOKEN || process.env.BACKUP_TOKEN.length < 16) {
    return NextResponse.json({ error: 'backup not configured' }, { status: 503 });
  }
  if (!authorized(req)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  await connectDB();
  const db = mongoose.connection.db!;
  const { searchParams } = new URL(req.url);
  const { EJSON } = mongoose.mongo.BSON;

  if (searchParams.get('list')) {
    const infos = (await db.listCollections().toArray()).map(c => c.name).filter(n => !EXCLUDE.has(n) && !n.startsWith('system.'));
    const collections = await Promise.all(infos.map(async name => {
      const count = await db.collection(name).estimatedDocumentCount();
      let bytes: number | null = null;
      try { bytes = (await db.command({ collStats: name })).size ?? null; } catch { /* not available */ }
      return { name, count, bytes };
    }));
    return NextResponse.json({ db: db.databaseName, exportedAt: new Date().toISOString(), collections });
  }

  // Cursor walk over every collection: "" (start) → "idx:skip" → … → next=null when finished.
  const names = (await db.listCollections().toArray()).map(c => c.name)
    .filter(n => !EXCLUDE.has(n) && !n.startsWith('system.')).sort();
  const cur = (searchParams.get('cursor') ?? '').match(/^(\d+):(\d+)$/);
  const idx = cur ? Number(cur[1]) : 0;
  const skip = cur ? Number(cur[2]) : 0;
  if (idx >= names.length) return NextResponse.json({ error: 'invalid cursor' }, { status: 400 });

  const name = names[idx];
  const col = db.collection(name);
  const total = await col.estimatedDocumentCount();

  // Fill the page until the size budget is reached, so big documents (files/images) can't blow the response limit.
  const docs: unknown[] = [];
  let bytes = 0;
  const cursor = col.find({}).sort({ _id: 1 }).skip(skip).limit(MAX_DOCS);
  for await (const d of cursor) {
    const ser = EJSON.serialize(d, { relaxed: true });
    bytes += JSON.stringify(ser).length;
    docs.push(ser);
    if (bytes >= MAX_BYTES) break;
  }
  await cursor.close();

  const after = skip + docs.length;
  const next = after < total ? `${idx}:${after}` : idx + 1 < names.length ? `${idx + 1}:0` : null;

  // One file per page; the weekday in the name makes the same file get overwritten a week later (rolling 7 days).
  const day = new Date().toLocaleDateString('en-US', { weekday: 'long', timeZone: 'Asia/Jerusalem' });
  const file = `backup-${day}__${name}__${String(skip).padStart(6, '0')}.json`;

  return NextResponse.json(
    { file, collection: name, skip, total, count: docs.length, next, done: next === null, exportedAt: new Date().toISOString(), docs },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
