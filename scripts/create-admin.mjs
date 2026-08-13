import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const MONGODB_URI = process.env.MONGODB_URI; // run: node --env-file=.env.local scripts/create-admin.mjs
if (!MONGODB_URI) { console.error('MONGODB_URI is not set'); process.exit(1); }

const UserSchema = new mongoose.Schema({
  name:        { type: String, required: true },
  email:       { type: String, required: true, unique: true },
  password:    { type: String, required: true },
  role:        { type: String, default: 'admin' },
  team:        { type: String, default: 'Management' },
  is_active:   { type: Number, default: 1 },
  can_see_qa:  { type: Number, default: 1 },
  avatar_color:{ type: String, default: '#6366f1' },
}, { timestamps: true });

const User = mongoose.models.User || mongoose.model('User', UserSchema);

async function main() {
  console.log('מתחבר ל-MongoDB...');
  await mongoose.connect(MONGODB_URI);
  console.log('מחובר!');

  const existing = await User.findOne({ email: 'admin@pm-mod.com' });
  if (existing) {
    console.log('משתמש admin כבר קיים!');
    process.exit(0);
  }

  const hashed = await bcrypt.hash('Admin1234!', 12);
  await User.create({
    name:     'Admin',
    email:    'admin@pm-mod.com',
    password: hashed,
    role:     'admin',
    team:     'Management',
  });

  console.log('✅ משתמש Admin נוצר בהצלחה!');
  console.log('   אימייל:  admin@pm-mod.com');
  console.log('   סיסמה:   Admin1234!');
  await mongoose.disconnect();
}

main().catch(err => { console.error(err); process.exit(1); });
