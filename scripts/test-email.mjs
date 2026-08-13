import nodemailer from 'nodemailer';

// ← מלא כאן את פרטי ה-SMTP שלך
const config = {
  host: process.env.EMAIL_SMTP_HOST || 'smtp.office365.com',
  port: Number(process.env.EMAIL_SMTP_PORT) || 587,
  user: process.env.EMAIL_SMTP_USER || '',
  pass: process.env.EMAIL_SMTP_PASS || '',
  from: process.env.EMAIL_FROM   || '',
  to:   process.env.EMAIL_TO     || '',
};

if (!config.user || !config.pass) {
  console.error('❌ חסרים EMAIL_SMTP_USER ו-EMAIL_SMTP_PASS');
  console.error('הרץ כך:');
  console.error('  EMAIL_SMTP_USER=user@domain.com EMAIL_SMTP_PASS=xxx EMAIL_TO=test@mail.com node scripts/test-email.mjs');
  process.exit(1);
}

const transporter = nodemailer.createTransport({
  host: config.host,
  port: config.port,
  secure: config.port === 465,
  requireTLS: config.port !== 465,
  auth: { type: 'LOGIN', user: config.user, pass: config.pass },
  tls: { rejectUnauthorized: false },
});

console.log(`📧 בודק חיבור ל-${config.host}:${config.port}...`);
await transporter.verify();
console.log('✅ חיבור ל-SMTP הצליח!');

console.log(`📤 שולח מייל בדיקה אל ${config.to || config.user}...`);
const info = await transporter.sendMail({
  from: config.from || config.user,
  to:   config.to   || config.user,
  subject: '✅ בדיקת מייל — PM System',
  html: '<div dir="rtl"><h2>✅ המייל עובד!</h2><p>שליחת מיילים מוגדרת כראוי.</p></div>',
});

console.log('✅ מייל נשלח בהצלחה!');
console.log('   Message ID:', info.messageId);
