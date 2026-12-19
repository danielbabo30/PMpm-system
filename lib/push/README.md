# התראות מערכת (Web Push) — תיעוד והסרה

התראת דחיפה לדפדפן/מחשב על **כל** התראה חדשה במערכת (תיוגים בתיאור משימה, הקצאות, צ'קליסט, אפיונים וכו'),
גם כשהלשונית סגורה (כל עוד הדפדפן רץ ברקע). כל שינוי בקוד מסומן בהערה `PUSH-NOTIF`
(`grep -rn PUSH-NOTIF .` מוצא את כולם).

## איך זה עובד
1. משתמש לוחץ על כפתור המחשב (`MonitorSmartphone`) בסרגל העליון ← הדפדפן מבקש אישור ← נרשם מנוי (`/api/push/subscribe`).
2. בכל יצירת התראה (`NotificationModel.create` בכל מקום בקוד) ה-hook ב-`db/mongodb.ts` קורא ל-`pushForNotification`.
3. השרת שולח Web Push (ספריית `web-push`, מפתחות VAPID) ל-Service Worker (`/sw.js`) שמציג התראת מערכת.
4. אם האפליקציה פתוחה ופעילה — לא מוצגת התראת מערכת (כבר יש טוסט בתוך האפליקציה). לחיצה על ההתראה פותחת את הקישור שלה.

אם `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` לא מוגדרים — הכל מושבת בשקט והכפתור לא מוצג.

## קבצים שנוספו (להסרה: מחיקה)
- `lib/push/db.ts` — מודל המנויים (אוסף `pushsubscriptions`)
- `lib/push/send.ts` — שליחת ה-Push
- `lib/push/PushToggle.tsx` — כפתור ההפעלה/כיבוי
- `lib/push/README.md`, `lib/push/.env.example` — התיעוד הזה ודוגמת הגדרות
- `app/api/push/key/route.ts` — המפתח הציבורי
- `app/api/push/subscribe/route.ts` — רישום/ביטול מנוי
- `app/sw.js/route.ts` — ה-Service Worker (מוגש כ-`/sw.js`)

## קבצים קיימים ששונו (להסרה: ביטול הקטעים המסומנים `PUSH-NOTIF`)
| קובץ | מה שונה |
|---|---|
| `db/mongodb.ts` | בלוק `NotificationSchema.post('save', …)` — בין `PUSH-NOTIF (התחלה)` ל-`PUSH-NOTIF (סוף)` |
| `components/ui/NavBar.tsx` | שורת `import PushToggle` ו-`<PushToggle />` ליד הפעמון |
| `middleware.ts` | `/^\/sw\.js$/` ברשימת `SPECBOOK_SELF_AUTH` (ה-Service Worker נגיש בלי התחברות) |
| `package.json`, `package-lock.json` | התלויות `web-push` ו-`@types/web-push` |
| `.env.local` (מקומי בלבד, לא ב-git) | בלוק `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` |

## הסרה מלאה
```bash
rm -r lib/push app/api/push app/sw.js
npm uninstall web-push @types/web-push
# ואז לבטל ידנית את הקטעים שבטבלה (db/mongodb.ts, NavBar.tsx, middleware.ts) ולמחוק את בלוק VAPID מ-.env.local
```
ב-DB: למחוק את האוסף `pushsubscriptions` (אופציונלי; אין לו שימוש אחרי ההסרה).
דפדפנים שכבר נרשמו ימשיכו להחזיק Service Worker רדום עד שיבוטל (`/sw.js` יחזיר 404 והדפדפן יסיר אותו בעדכון הבא).

## פרודקשן
- ליצור מפתחות משלכם: `npx web-push generate-vapid-keys` ולהגדיר ב-Vercel: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, ולבחירה `VAPID_SUBJECT=mailto:...`.
  **לא להחליף מפתחות אחרי שמשתמשים נרשמו** — המנויים הקיימים יפסיקו לעבוד.
- נדרש HTTPS (ב-localhost עובד כרגיל). ב-iPhone ההתראות עובדות רק אם האפליקציה מותקנת למסך הבית (PWA).
- בפיתוח מבודד (`SPECBOOK_DB_NAME`) המנויים נשמרים באותו בסיס נתונים נפרד (או `PUSH_DB_NAME`), לא בפרודקשן.
