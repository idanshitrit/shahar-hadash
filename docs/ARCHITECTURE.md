# תיעוד המצב הקיים (מאומת מול קוד המקור ו־Sites API)
## זהות ותשתית
- ChatGPT Sites, ספק אחסון Cloudflare. השרת הוא Cloudflare Worker מסוג ES module.
- Project ID: appgprj_6b05cf55277c8191adbac89ee718750e. גרסה 127, commit 47753bf8fa8d9b280757e0e1757583f6067a4c30.
- קובץ .openai/hosting.json מצהיר על project_id ועל D1 binding בשם DB; אין static deployment, אין R2 binding מוצהר.
- מצב הנגישות ברמת Sites הוא public. זו גישה לכתובת/מעטפת האתר, ולא ראיה שהמידע המוגן פתוח: בשרת נבדקת התחברות מקומית. אין אימות Entra כיום.
- אין חיבור MCP פרוס בגרסה זו. אין גישה לחשבון Cloudflare, למזהה D1 הפיזי, לאזור האחסון הגאוגרפי, למדיניות retention או לגיבויי התשתית. אין להסיק עמידה בדרישות ארגוניות מאחסון זה.

## מבנה
Frontend: HTML/CSS/JavaScript ללא framework. index.html הוא המעטפת המרכזית; theme.css, ניווט, מסך טעינה, עיצוב מודולים, SVG/PNG/WebP. mapping.html נשמר במקור כקובץ ממיפוי קודם, אך build.mjs אינו משלב אותו כעמוד עצמאי בגרסה זו.
Backend: server.js, default export עם fetch ו־handle; build.mjs מאגד HTML/CSS, קוד מודולים, קטלוגים ותמונות לקובץ Worker יחיד dist/server/index.js.
package.json: type=module, scripts build/dev; אין dependencies או lockfile במאגר. Node.js מובנה. בפועל נבדק עם Node v24.24.0.
dev-server.mjs: שרת Node מקומי עם DB מדומה וחשבון הדגמה; אינו backend production. לא להפעילו כשרת ציבורי.
drizzle/*.sql: migrations SQL; אין תלות מותקנת ב־Drizzle.
tests/: בדיקות node:test ו־fixtures.

## מפת רכיבים
| קבצים | פונקציה |
|---|---|
| index.html, theme.css, site-navigation.*, site-loading.* | מעטפת RTL, דשבורד, ניווט, כניסה, מסכים |
| server.js, setup.js | ניתוב API, אימות מקומי, הרשאות, CRUD, שמירת DB |
| equipment.js, equipment-client.js, equipment.css | כמויות ציוד לפי יחידות וקטגוריות, העברות, גריטה, תנועות, רכש |
| printer-supplies.js, printer-supplies-client.js, printer-supplies.json | התאמת מתכלים למדפסות, קטלוג, מינימום ומלאי |
| warehouse-orders.* | כמויות להזמנה, רשימת רכש ומעקב |
| amazon-purchases-* , amazon-mail-parser.mjs | ניתוח הזמנות מתיעוד דוא״ל, סיווג, סיכומים, סינונים מרובים, CSV, import snapshot |
| multi-filter-* | סינון מרובה בחירות |
| rounds.js, rounds-view.js, push.js | תורנויות, סבבי השחרות והלבנות, סטטוס ושיבוצים, התראות Web Push |
| service-worker.js, icon.svg | PWA ושירות התראות |
| shelf-relocation.js | תחזוקת מיקומי מדפים; בדיקה מוודאת שאין נתיב תחזוקה חי ב־Worker |
| product-art.js, desktop.svg, mission-*.png, team-portrait.webp, mapping-portraits.json | נכסים וייצוג חזותי |

## DB בפועל
D1 (SQLite-compatible) שמנוהל ע״י Sites/Cloudflare. Binding השרת: env.DB. בוצעה קריאת metadata בלבד ובדיקת שורה בעמוד ראשון מכל טבלה, ללא הכללת תוכן.

| טבלה | שדות לפי migration וממשק חי | מצב |
|---|---|---|
| warehouse | id INTEGER PRIMARY KEY, revision INTEGER NOT NULL, payload TEXT NOT NULL | שורה אחת קיימת; הקוד קורא id=1 |
| amazon_purchase_imports | id TEXT PRIMARY KEY NOT NULL, imported_at TEXT NOT NULL, payload TEXT NOT NULL | שורה אחת קיימת בעת הבדיקה |

הערכים בשתי העמודות payload קוצצו ע״י כלי הקריאה, ולכן לא מדובר בגיבוי מלא. אין ספירה מאומתת של רשומות עסקיות בתוך JSON ואין dump של מצב ייצור. מידע המופיע כאן לגבי שדות JSON הוא מן הקוד, לא בדיקה של כל נתוני הייצור.

warehouse.payload הוא מסמך JSON יחיד (לא אוסף טבלאות מנורמל). שדות שנקראים/נכתבים:
- users: id, username, name, role, salt, digest; phone ו־mustChangePassword אפשריים.
- sessions: token (hash), scope, user, exp, remember.
- items: id, name, kind, count או stock, serial, locations/location, reorderAt, equipmentTypeId, printerSupplyKey (לפי סוג).
- moves: יומן תנועות (id, item, serial, person, type, quantity, before/after, note, by, time; פרטי יחידה במודול ציוד).
- scrap: גריטות, פריט, כמות, יחידה/מספר סידורי, זמן, status, משתמשים.
- equipmentLedger: ledger versioned (version=1), קטלוג סוגי ציוד, יחידות וכמויות; תאימות למבנה offices/centralPrintDevices הישן.
- procurement: תכנון וקבלת רכש; id, key, name, quantity, received, status, time, by, updated, itemIds.
- printerSuppliesConfigured, printerSupplyPolicies, orderQuantities: קטלוג, מדיניות מינימום וכמויות רכש.
- weeklyRounds (מפתח תאריך ושעה), roundHistory: הקצאה, סטטוס ומעקב.
- pushSubscriptions, pushReceipts, pushDeliveryLog: הרשמות מכשירים, מניעת כפילויות, תוצאות שליחה.
- offices, centralPrintDevices, floorFeatures, mappingHistory: נתוני מיפוי קודמים/תאימות.
- usedRecovery: סימון שימוש בקוד שחזור.

בכל עדכון, SQL פרמטרי עם optimistic concurrency (revision); התנגשות מחזירה 409. מסמך אחד לכל פעילות גורם לסיכון להתנגשויות ולגידול payload. מומלץ לנרמל בצורה מדורגת, לא לעשות מיגרציה אוטומטית לפרודקשן.

amazon_purchase_imports.payload: snapshot מסוג version=1, source=amazon-email, readAt, orders, coverage.years. פרטי orders: id, date/dateSource, amountCents, currency, items, categories, events, refunds, status, confirmed. item: title, quantity, unitCents, category, detail, asin. סכומים בסנטים; חלק משדות הרכישה יכולים להיות null. id בטבלה הוא hash מסוג SHA-256 של snapshot. imported_at הוא readAt. אין ראיה לחיבור API חי לחשבון Amazon.
ה־Worker מקבל manifest וחלקי gzip-base64 מסודות, מאמת SHA-256 ותקינות, מייבא revision פעם אחת בעת קריאה מורשית; אם אין snapshot מחזיר תוצאה ריקה.

## אימות והרשאות כיום
יש מערכת משתמשים מקומית. סיסמה 12–128 תווים, PBKDF2-SHA256 (100,000 iterations, salt אקראי), digest נשמר ב־users. בעת login מונפק token אקראי; hash SHA-256 נשמר ב־sessions. Cookie warehouse_session הוא Secure, HttpOnly, SameSite=Strict, path=/; זמן רגיל 8 שעות, זכירה עד 365 ימים. בנוסף token מוחזר ללקוח ונשמר ב־sessionStorage לצורך Bearer API. logout מוחק סשן. קיימים שינוי סיסמה זמנית ואיפוס חשבונות; setup/recover באמצעות hash של קוד בקובץ setup.js (הערכים הושמטו בחבילת העברה).
תפקידים: admin ו־member. admin מנהל חשבונות, פרופילים, סיסמאות זמניות, פעולות קטלוג, התראת בדיקה לכל המכשירים; פעולות ליבה רבות זמינות לכל משתמש מאומת. אין RBAC מפורט/Entra ואין אימות קבוצות ארגוני. בדיקות צד שרת קיימות ב־server.js, לא להסתפק בהסתרת כפתורים. משתמשים ו־sessions נמצאים באותו blob כמו נתונים עסקיים; אין להעביר אותם כנתוני התחברות תקפים לסביבה החדשה.
בקשות POST מוגבלות ב־Origin ו־Content-Type. מומלץ בדיקת CSRF מלאה, ביטול bearer ב־sessionStorage, sessions קצרים, מניעת brute force, audit ותיקון גישה חיצונית טרם SSO.

## שירותים נוספים ותצורה
- אפליקציית מיפוי ישנה https://mission-mapping.df5c4fqvkj.chatgpt.site משמשת origin ל־CORS/מסלולי mapping ב־server.js. היא פרויקט נפרד, אינה חלק מהייצוא, ויש להחליט אם לנתק או להעביר בנפרד. חלק מנתיבי המיפוי המפורט מחזירים 410 בכוונה; הממשק הנוכחי מעדיף כמויות לפי יחידה.
- Web Push: push.js משתמש ב־VAPID, מנויים, הצפנת הודעה וקריאות HTTPS אל endpoints של דפדפנים. אין ראיה לשירות SMS/WhatsApp פעיל בקוד.
- GET /round-notifications מפעיל בדיקת התראות (קריאה זו יכולה לשנות state ולשלוח push). אין לקרוא לצורך QA כנגד הייצור. נתיב ללא התחברות בקוד ויש להגן עליו לפני פריסה ארגונית.
- אוטומציות מקושרות ב־Sites: ימי חול America/New_York ב־11:30/15:30, 12:00/15:00, 11:36/15:36, 12:06/15:06. הן אינן חלק מה־ZIP או מתהליך build. יש להחליף ב־scheduler מאובטח בסטייג'ינג, בלי כפילות שליחה.
- קישורי חיפוש/רכש Amazon ויצרני מדפסות משמשים קישורי עזר; לא מדובר בפעולת רכישה אוטומטית.

### שמות משתני סביבה שהוגדרו בייצור (כולם secret)
AMAZON_PURCHASE_IMPORT
AMAZON_PURCHASE_PART_0
AMAZON_PURCHASE_PART_1
AMAZON_PURCHASE_PART_2
AMAZON_PURCHASE_PART_3
AMAZON_PURCHASE_PART_4
AMAZON_PURCHASE_PART_5
AMAZON_PURCHASE_PART_6
MAPPING_BRIDGE
ROUND_PUSH

DB הוא binding, לא משתנה string. AMAZON_PURCHASE_* הם manifest ו־chunks; הקוד תומך במספר משתנה של חלקים; ROUND_PUSH מכיל הגדרת VAPID (שמות שדות: subject, publicKey, privateKey). MAPPING_BRIDGE מוגדר בייצור אך לא נמצא שימוש בו בקוד הנוכחי — אין להניח שנדרש. ערכי production לא נשלפו/הועתקו. הצהרת שמות בלבד.

## מה קיים ומה חסר
קיים בקוד ובבדיקות: ריכוז מלאי, תנועות ומיקומים, גריטה, ציוד לפי יחידה, העברות, תכנון/קליטת רכש, קטלוג מתכלים, תיעוד Amazon וסיכומים, לוח סבבים/תורנויות, שינוי אחראי וסטטוס, משתמשים וניהול, push ו־diagnostics. אין אימות חי שכל פיצ'ר מתפקד אצל כל המשתמשים או שמכשירים קיבלו push.
חסר/מצריך עבודה: Entra SSO, הרשאות קבוצתיות, מעבר נתונים מאושר, audit ואבטחת trigger, ביטול מסלולי local auth, ניטור עקבי, שיפור סכמת DB, בדיקות קבלה ואישור אבטחת מידע. אין גישה לאימות tenant, לרישוי Entra, לתשתית הפנימית הארגונית או ליצוא מלא של DB.
