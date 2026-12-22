// ספר אפיון חי — מודלים של MongoDB.
// חיבור נפרד כדי שאפשר יהיה לבודד את הנתונים (SPECBOOK_DB_NAME) מבסיס הנתונים של הפרודקשן בפיתוח.
import mongoose, { Schema, Connection } from 'mongoose';

const g = globalThis as unknown as { __specbookConn?: Connection };

function getConn(): Connection {
  if (!g.__specbookConn) {
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new Error('MONGODB_URI is not defined');
    g.__specbookConn = mongoose.createConnection(uri, { dbName: process.env.SPECBOOK_DB_NAME || 'pmdb' });
  }
  return g.__specbookConn;
}

export const ENTITY_TYPES = ['feature', 'job', 'api', 'glossary'] as const;
export const STATUSES = ['active', 'frozen', 'pending', 'done'] as const; // בעבודה / מוקפא / ממתין לאישור / הסתיים
// ערכים ישנים — מומרים אוטומטית (migrateStatuses) ונשארים ב-enum רק לתאימות
export const LEGACY_STATUS: Record<string, typeof STATUSES[number]> = { draft: 'active', in_dev: 'active', in_review: 'pending', prod: 'done', deprecated: 'frozen' };
export type EntityType = typeof ENTITY_TYPES[number];
export type SpecStatus = typeof STATUSES[number];

const VersionSchema = new Schema({
  versionNumber:  { type: Number, required: true },
  docxFileId:     { type: String, default: '' }, // מזהה הקובץ המקורי (SpecFile) — בלי שינוי, להורדה
  originalName:   String,
  htmlContent:    { type: String, default: '' },     // HTML נאמן למקור (עם [[slug]] גולמי, מומר בזמן הצגה)
  markdownContent:{ type: String, default: '' },     // Markdown רזה ל-AI
  changelogNote:  { type: String, default: '' },
  extraNote:      { type: String, default: '' },     // הערה ידנית אופציונלית
  changeHeadline: String,                            // למשל "שונו 2, נוספו 1"
  changedSections:{ type: [String], default: undefined }, // כותרות הסעיפים ששונו (undefined = גרסה ישנה ללא מידע מובנה)
  kind:           { type: String, enum: ['upload', 'edit', 'blank'], default: 'upload' }, // upload = קובץ Word חדש, edit = עריכה באתר
  sourceVersion:  Number,                           // גרסת ההעלאה שממנה נלקח קובץ ה-Word (בגרסאות שנערכו באתר)
  uploadedBy:     { type: String, default: '' },
  createdAt:      { type: Date, default: Date.now },
}, { _id: false });

const AzureItemSchema = new Schema({
  id: Number, title: String, state: String, url: String,
}, { _id: false });

// שאלות על האפיון (בסגנון הערות ב-Word): מעוגנות לטקסט, עם סימון "הושלם"
const MentionSchema = new Schema({ id: Number, name: String }, { _id: false });
const ReplySchema = new Schema({
  text: { type: String, required: true }, createdBy: String, createdAt: { type: Date, default: Date.now },
  mentions: { type: [MentionSchema], default: [] },
});
const QuestionSchema = new Schema({
  text:      { type: String, required: true },
  quote:     { type: String, default: '' },   // הטקסט שאליו השאלה מעוגנת
  occurrence:{ type: Number, default: 0 },    // המופע (0,1,2…) של הציטוט במסמך — כדי לעגן למקום המדויק כשהטקסט חוזר
  section:   { type: String, default: '' },   // הכותרת הקרובה שמעל המיקום (גיבוי למעבר אם הטקסט שונה)
  createdBy: String,
  createdAt: { type: Date, default: Date.now },
  mentions:  { type: [MentionSchema], default: [] }, // אנשים שתויגו (@)
  replies:   { type: [ReplySchema], default: [] },
  done:      { type: Boolean, default: false },
  doneBy:    String,
  doneAt:    Date,
});

const EntitySchema = new Schema({
  slug:   { type: String, required: true, unique: true, index: true },
  title:  { type: String, required: true },
  type:   { type: String, enum: ENTITY_TYPES, default: 'feature' },
  extraTracks: { type: [String], default: [] }, // אפיקים נוספים (track = האפיק הראשי)
  track:  { type: String, default: '' },   // אפיק — חובה לישות מסוג feature (נאכף ב-API)
  status: { type: String, enum: [...STATUSES, ...Object.keys(LEGACY_STATUS)], default: 'active' },
  owner:  { type: String, default: '' },
  dependsOn: { type: [String], default: [], index: true },
  azureWorkItems: { type: [AzureItemSchema], default: [] },
  needsSpecReview: { type: Boolean, default: false },
  reviewReason:    { type: String, default: '' },
  lastReviewedBy:  { type: String, default: '' },
  lastReviewedAt:  { type: Date },
  currentVersion:  { type: Number, default: 0 },
  versions:        { type: [VersionSchema], default: [] },
  questions:       { type: [QuestionSchema], default: [] },
  reviewEvents:    { type: [new Schema({ at: Date, by: String, note: String }, { _id: false })], default: [] }, // "סומן כעדכני"
}, { timestamps: true });

// קבצים בינאריים: ה-.docx המקורי ותמונות שחולצו מהמסמך (אין דיסק קבוע ב-Vercel, לכן נשמר ב-DB)
const FileSchema = new Schema({
  mime: String, name: String, size: Number, data: Buffer,
  createdAt: { type: Date, default: Date.now },
});

// תור משימות ב-Azure ללא אפיון משויך
const InboxSchema = new Schema({
  workItemId: { type: Number, required: true, unique: true },
  title: String, state: String, type: String, url: String,
  dismissed: { type: Boolean, default: false },
}, { timestamps: true });

// רשימת האפיקים המנוהלת (בוחרים מתוכה; מקימים ומנהלים במסך ניהול אפיקים)
const TrackSchema = new Schema({ name: { type: String, required: true, unique: true, trim: true } }, { timestamps: true });

export function models() {
  const c = getConn();
  return {
    Entity: c.models.SpecEntity || c.model('SpecEntity', EntitySchema),
    File:   c.models.SpecFile   || c.model('SpecFile', FileSchema),
    Track:  c.models.SpecTrack  || c.model('SpecTrack', TrackSchema),
    Inbox:  c.models.SpecInbox  || c.model('SpecInbox', InboxSchema),
  };
}
