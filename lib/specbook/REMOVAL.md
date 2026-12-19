# תוכנית הסרה — ספר אפיון (Specbook) + Web Push

שתי יכולות נפרדות, ניתנות להסרה בנפרד:
1. **Web Push** — קומיט נפרד ("Web Push"), מסומן `PUSH-NOTIF` בקוד.
2. **ספר אפיון** — קומיט נפרד ("Specbook"), מסומן `SPECBOOK` בקוד.

## שלב 0 — גיבוי (תמיד קודם)
```bash
MONGODB_URI=... node scripts/specbook-backup.mjs ./specbook-backup   # ישויות JSON + docx מקוריים
SPECBOOK_URL=https://<app> SPECBOOK_AI_TOKEN=... node scripts/specbook-export.mjs   # גם Markdown נקי
```

## שלב 1 — כיבוי מהיר ללא מחיקת קוד
הסר את הטאב: ב-`components/ui/NavBar.tsx` מחק את השורה עם `href: '/specbook'` (הדף נשאר אך לא מקושר).
כדי לחסום גם גישה ישירה: הסר גם את מפתח ההרשאה `can_see_spec` מהמשתמשים.

## שלב 2 — מחיקת Web Push בלבד
```bash
git log --oneline | grep "Web Push"        # מצא את הקומיט
git revert <sha>
```
או ידנית: מחק `lib/push/`, `app/api/push/`, `app/sw.js/`; מ-`db/mongodb.ts` את בלוק `PUSH-NOTIF` (9 שורות, שמור CRLF);
מ-`NavBar.tsx` את `PushToggle`; מ-`middleware.ts` את `/^\/sw\.js$/`; `npm uninstall web-push @types/web-push`.
משתני סביבה למחיקה: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`. אוסף `pushsubscriptions` אפשר למחוק (`PUSH_DB_NAME`/`pmdb`).

## שלב 3 — מחיקת ספר האפיון
1. **Azure DevOps**: מחק את ה-Service Hook (Project Settings → Service hooks) שמצביע על `/api/webhooks/azure-devops`.
2. קומיט הסרה:
```bash
git log --oneline | grep "Specbook"
git revert <sha>     # אם נמזג כ-merge: git revert -m 1 <merge-sha>
```
3. מחיקה ידנית (חלופה): `lib/specbook/`, `app/specbook/`, `app/api/specbook/`, `app/api/webhooks/`, `scripts/specbook-*.mjs`;
   מ-`middleware.ts` את `SPECBOOK_SELF_AUTH` (כולל `/api/ai/...` ו-webhook); מ-`next.config.mjs` את `rewrites()` של `/api/ai/*`;
   מ-`NavBar.tsx` את טאב `ספר אפיון`.
4. **חבילות**: `mammoth`, `turndown`, `@types/turndown`, `@tiptap/extension-table|image|text-style|highlight|list`.
   **אל תסיר** `@tiptap/react`, `starter-kit`, `core`, `pm` — עורך תיאור המשימות הקיים משתמש בהם.
5. **DB** (ב-`pmdb`, כי `SPECBOOK_DB_NAME` לא מוגדר בפרוד) — רק אחרי גיבוי:
   `specentities`, `specfiles`, `specinboxes`, `spectracks`.
6. **משתני סביבה**: `SPECBOOK_WEBHOOK_SECRET`, `SPECBOOK_AI_TOKEN`, `SPECBOOK_DB_NAME`, `SPECBOOK_AZURE_WI_TYPES`, `SPECBOOK_NOTIFY_ALL`.

## מה יישאר "יתום" אחרי ההסרה
- קישורים בתוך Azure DevOps work items שמצביעים לדפי `/specbook/...`.
- התראות קיימות שנוצרו מתיוג (@mention) ושמצביעות לאפיון — יובילו ל-404.
- כל כלי AI/Claude Code שקורא ל-`/api/ai/index` ו-`/api/ai/spec/:slug` (הנתיב `/api/ai/spec/export` הקיים אינו מושפע).

## בדיקה אחרי ההסרה
`npx tsc --noEmit`, `npm run build`, ווידוא ש-`/`, `/login` ו-ההתראות (פעמון) עובדים.
