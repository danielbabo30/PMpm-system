// PUSH-NOTIF — מנויי Web Push (מכשיר/דפדפן של משתמש). חיבור נפרד כדי לאפשר בידוד בפיתוח.
import mongoose, { Schema, Connection } from 'mongoose';

const g = globalThis as unknown as { __pushConn?: Connection };

function conn(): Connection {
  if (!g.__pushConn) {
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new Error('MONGODB_URI is not defined');
    // ברירת מחדל: אותו בסיס נתונים של ההתראות (pmdb); בפיתוח מבודד — SPECBOOK_DB_NAME / PUSH_DB_NAME
    g.__pushConn = mongoose.createConnection(uri, { dbName: process.env.PUSH_DB_NAME || process.env.SPECBOOK_DB_NAME || 'pmdb' });
  }
  return g.__pushConn;
}

const SubSchema = new Schema({
  user_id:   { type: Number, required: true, index: true },
  endpoint:  { type: String, required: true, unique: true },
  p256dh:    { type: String, required: true },
  auth:      { type: String, required: true },
  userAgent: String,
  createdAt: { type: Date, default: Date.now },
});

export function PushSub() {
  const c = conn();
  return c.models.PushSubscription || c.model('PushSubscription', SubSchema);
}
