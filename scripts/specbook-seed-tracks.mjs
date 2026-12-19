// יצירת 14 האפיקים ההתחלתיים (מדלג על קיימים). לא רץ אוטומטית.
// שימוש:  MONGODB_URI=... [SPECBOOK_DB_NAME=pmdb] node scripts/specbook-seed-tracks.mjs
import mongoose from 'mongoose';
const uri = process.env.MONGODB_URI;
if (!uri) { console.error('חסר MONGODB_URI'); process.exit(1); }
const names = ['חשבוניות','חיימש','התחברות והרשמה','הסכמים והזמנות','הגשת חשבוניות שיקום','דשבורד','בינוי','ערבויות','עמודי מכרזים','עדכון פרטי ספק','ניהול משתמשים','מפעילים','מענה מקוון','מנהלן'];
const conn = await mongoose.createConnection(uri, { dbName: process.env.SPECBOOK_DB_NAME || 'pmdb' }).asPromise();
const col = conn.db.collection('spectracks');
let added = 0;
for (const name of names) {
  if (await col.findOne({ name })) continue;
  await col.insertOne({ name, createdAt: new Date(), updatedAt: new Date() }); added++;
}
console.log(`נוספו ${added} אפיקים`);
await conn.close();
