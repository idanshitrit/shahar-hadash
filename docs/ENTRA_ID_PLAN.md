# תוכנית מעבר ל־Microsoft Entra ID — לא מיושמת בגרסה 127
## מטרה ועקרונות
גישה דרך חשבונות Microsoft 365 של tenant הארגון בלבד, עם הרשאת משתמש ספציפית לפי קבוצות. אין כניסה מקומית, חשבונות אישיים, הרשמה עצמית, או הענקת הרשאות לפי סיומת מייל בלבד. האימות וההרשאה נבדקים בצד השרת.
הדרישה הארגונית לאבטחת מידע קודמת לבחירת Cloudflare/Azure. יש לקבל אישור מנהל Entra ואבטחת מידע, לבדוק hosting, data residency, guest policy, MFA, חיבור לרשת פנימית, ורישוי להקצאת קבוצות ו־Conditional Access. אם התשתית אינה מורשית, לא להעלות את נתוני המשלחת.

## ארכיטקטורה מומלצת
Browser -> HTTPS Worker/backend (BFF) -> Microsoft Entra ID OIDC -> backend callback -> session server-side -> API authorization -> DB binding.
דפדפן אינו מתקשר ישירות ל־D1. אין client secret או token ב־JavaScript, sessionStorage או localStorage. Backend מנהל sessions; ה־cookie אטום, Secure, HttpOnly, SameSite=Lax עבור redirect של OIDC (ניתן להפריד cookie זמני מה־session), path=/, ללא domain רחב.
בחר ספריית OIDC מתוחזקת שתואמת runtime Workers (או backend ארגוני מוסמך). לא לכתוב JWT verifier ידני. לבצע prototype ב־staging. חלופה: אם הארגון מאשר Azure, Azure App Service + Entra auth/managed identity עם Azure SQL, דורש התאמת הקוד, יש להשוות תשתיות.

## 1. הגדרה ב־Entra Admin Center (מנהל ארגון)
1. ליצור App Registration חדש בסביבה ניסיונית; Supported account types: Accounts in this organizational directory only (single tenant). להשתמש ב־Tenant ID המפורש, לא common/consumers/organizations.
2. Web application (confidential client), HTTPS redirect URI מדויק: https://<staging-approved-host>/auth/callback; בייצור כתובת אחרת, App Registration נפרד אם המדיניות דורשת. קביעת post-logout redirect מאושר. לא להשתמש ב־wildcard.
3. Credential server-side ב־secret store; עדיפות certificate כשה־runtime והמדיניות תומכים. לקבוע rotation ותוקף.
4. Enterprise Applications -> Properties -> Assignment required = Yes. ליצור קבוצות security ייעודיות ולהקצותן ליישום. לא להקצות Everyone. הקצאת groups ל־Enterprise Applications תלויה ברישוי; לבדוק. לבחון משתמש רגיל ולא Global Admin.
5. להגדיר App Roles עם Allowed member types Users/Groups: Shahar.Admin, Shahar.Operator, Shahar.Reader (הצעה; לא קיימים כרגע). להקצות כל קבוצה ל־App Role המתאים. אם נדרש רק צוות מורשה — אין צורך לקרוא את כל הספרייה ב־Graph.
6. MFA ו־Conditional Access לפי מדיניות: מכשיר מנוהל, מיקום/רשת מורשים, דרישות MFA, הגבלת אורחי B2B. Single tenant יכול לכלול חשבונות guest; אם משתמשי אורח אינם מותרים, להוציאם מקבוצות וליישם בקרת guest מפורשת במדיניות/מקור זהות אמין. אין להסתמך רק על tid.
7. scopes מינימליים: openid profile (email רק אם לצורך הצגה). לא לבקש Mail.Read/Directory.Read.All ללא צורך מפורש. להגדיר consent בהתאם למדיניות.

## 2. Flow
GET /auth/login: יוצר state/nonce ו־PKCE S256 verifier אקראיים, מאחסן קצר־טווח בצד השרת/חשבון pre-auth, מפנה ל־authorization endpoint של tenant.
GET /auth/callback: מאמת state, מפחית replay ומחליף code עם PKCE+client authentication מול token endpoint. מאמת ID token מול discovery/JWKS חתימה, issuer מדויק, aud=client ID, tid, exp/nbf, nonce. ניהול keys עם rotation. משתמש: tenant ID + object ID (tid, oid), ולא email/UPN שניתנים לשינוי.
בדיקת roles מאומתות: deny if missing/unknown; להשתמש ב־allowlist roles, לא בקבוצות בשם תצוגה. ניתן לשלב group object IDs רק אם יש צורך; במקרה group overage לא לאפשר כברירת מחדל, אלא query Graph מאושרת עם minimum permissions ותשובה אמינה או fail closed. בדוק אם קבוצות מקוננות נתמכות עבור assignment (אל תניח).
מנפיק session אקראי עם identifier hash ב־DB, בעל TTL קצר (לדוגמה 8 שעות עם idle timeout 30 דקות בהתאם למדיניות). קושרים session ל־identity ול־roles, שומרים נתוני token רק כאשר נדרש ובאופן מוצפן. אין remember-me לשנה.
GET /auth/me מחזיר רק זהות ותפקידים נחוצים. POST /auth/logout מבטל session מקומי ומפנה ל־Entra end-session בהתאם להגדרות. הגן על login/callback, redirect targets ו־CSRF, ודחה sessions פגי תוקף.
בדיקת הרשאה מחדש בעת התחברות/רענון, session TTL קצר, אפשרות invalidate-all/revoke. להגדיר יעד מוסכם למשך הזמן שבו שינוי קבוצה נכנס לתוקף ולא להבטיח revocation מיידי בלי מנגנון לכך. אם בעתיד API מקבל access token עצמאי, יש לאמת signature/issuer/aud של API/tid/exp/scopes/roles; אין לקבל ID token או token ל־Graph כ־API bearer.

## 3. RBAC מוצע (לא מושלם עד אישור בעל המערכת)
| קבוצת Entra חדשה (שם מוצע) | App Role | הרשאות |
|---|---|---|
| Shahar-Hadash-Admins | Shahar.Admin | כל פעולות הניהול, קטלוג, ביקורת, הגדרות מאושרות |
| Shahar-Hadash-Operators | Shahar.Operator | מלאי, תנועות, ציוד, רכש וגריטה לפי מדיניות, סבבים |
| Shahar-Hadash-Readers | Shahar.Reader | צפייה בלבד בנתונים המאושרים |
| לא מוקצה | אין | 403, ללא נתונים |
אין להעניק admin אוטומטית בגלל תפקיד עבר. אם מידע רכש רגיש, להפריד role ייעודי. להגדיר גישה לכל route ולכל שדה כ־deny-by-default.
ב־server.js: החלף startSession/local auth middleware, הוסף auth routes, בנה authorize(action, role), החלף תנאים u.digest (active roster, תצוגות, מנויים) במושג account פעיל; שימור זהות עסקית דרך טבלת mapping ישן/חדש. שמור קישור לשיבוצים ולפעולות היסטוריות. פעולות הוספה/איפוס סיסמה מקומית ו־setup/recover/login הישנים חייבות להיחסם, לא רק להסיר כפתור. מיגרציה של הגדרות frontend, cookie, sessionStorage, CORS ישן ו־mapping.html. רק שירותים מאושרים רשאים לקרוא API. הגן על GET /round-notifications: עדיף Cron Trigger פנימי או service identity חתומה/מוכרת, POST אינטגרציה עם הרשאה נפרדת אם נדרש; לא שירות משתמש רגיל.
## 4. DB מאובטח
שלב ראשון: שמור D1 binding server-only אם מאושר, SQL parameterized, revision concurrency, בידוד staging/prod. מחק מהעותק החדש auth artifacts ישנים. נרמל לפחות auth identities ו־sessions בנפרד מ־warehouse payload, עם מיגרציה בפיקוח. מפתחות PK, unique(tid,oid), indexes, timestamps, audit append-only ללא tokens/sיסמאות. אפשרות לשמור old_user_id לצורכי audit ושיבוץ.
שלב שני: נרמל users/equipment/units/items/movements/scrap/rounds/procurement/purchases; העבר בצורה מדורגת עם אימות counts וסכומים, foreign keys, atomicity/idempotency ובדיקות rollback. DB credentials לא בדפדפן; אין חשיפת raw payload; least privilege, encryption at rest לפי תשתית מאושרת, HTTPS/רשת פרטית, גיבוי מוצפן, retention ו־audit.
אם נבחר Azure SQL, Managed Identity ושירותים ב־private network בהתאם למדיניות; שם משתמש/סיסמה DB אינם נדרשים כאשר managed identity מוגדרת. יש לבנות DB adapter מחדש, לבדוק transactions ולהימנע מ־raw TCP מתוך Workers.
## 5. שמות תצורה מוצעים (לא קיימים היום; ללא ערכים)
ENTRA_TENANT_ID
ENTRA_CLIENT_ID
ENTRA_CLIENT_SECRET
ENTRA_REDIRECT_URI
ENTRA_POST_LOGOUT_REDIRECT_URI
SESSION_ENCRYPTION_KEY
APP_BASE_URL
ENTRA_ALLOWED_ROLES
# אופציונלי רק אם בוחרים ב־group claims במקום app roles:
ENTRA_ADMIN_GROUP_ID
ENTRA_OPERATOR_GROUP_ID
ENTRA_READER_GROUP_ID
# אופציונלי רק אם משתמשים ב־external scheduler:
ROUND_TRIGGER_SECRET
DB (binding, לא משתנה string)
# חלופת Azure, רק אם נבחרה:
AZURE_SQL_SERVER
AZURE_SQL_DATABASE
AZURE_MANAGED_IDENTITY_CLIENT_ID

## 6. Checklist בדיקות חובה
- [ ] חשבון ארגוני מוקצה עובר SSO; חשבון אישי/tenant זר ואורח לא מורשה נדחים.
- [ ] משתמש ארגוני לא מוקצה נדחה; כל תפקיד מקבל רק פעולות המותרות לו, גם בבקשת API ישירה.
- [ ] טוקן פג תוקף, חוסר roles, חתימה/issuer/audience שגויים, CSRF, replay, nonce/state שגויים נדחים.
- [ ] ביטול הקצאה/קבוצה וביטול session נבחנים, כולל קביעת זמן revocation.
- [ ] login ו־logout עובדים; אין auth bypass דרך נתיבי setup/recover/login/mapping ישנים.
- [ ] אין גישה לאובייקטים או נתונים עסקיים דרך DB או API לא מאומת.
- [ ] DB isolation, גיבוי ושחזור, מסמכי JSON תקינים, ספירות מלאי, יומן תנועות, מניעת כפילויות.
- [ ] trigger מוגן, תזמון, הרשמת push מחודשת, בדיקת מכשירים ו־time zone.
- [ ] הוכחת התאמה למדיניות אבטחת מידע, בדיקת סודיות לוגים והפרדת prod/staging.
- [ ] משתמשים אמיתיים בודקים UX ו־rollback מאושר לפני cutover.

## מקורות רשמיים לעיון
- Microsoft — access tokens and issuer validation: https://learn.microsoft.com/en-us/entra/identity-platform/access-tokens
- Microsoft — claims validation: https://learn.microsoft.com/en-us/entra/identity-platform/claims-validation
- Microsoft — group claims and app roles: https://learn.microsoft.com/security/zero-trust/develop/configure-tokens-group-claims-app-roles
- Microsoft — access token claims / group overage: https://learn.microsoft.com/en-us/entra/identity-platform/access-token-claims-reference
- Microsoft — app assignment: https://learn.microsoft.com/en-us/troubleshoot/entra/entra-id/app-integration/error-code-AADSTS50105-user-not-assigned-role
- Cloudflare — D1 export/import: https://developers.cloudflare.com/d1/best-practices/import-export-data/
