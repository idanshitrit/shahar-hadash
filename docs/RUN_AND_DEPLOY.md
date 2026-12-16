# הרצה, בדיקה ופרסום
## מקומית (נתוני דוגמה בלבד)
Prerequisite: Node.js מודרני עם Web Crypto ו־Web APIs. נבדק v24.24.0. אין תלויות npm חיצוניות.
מתוך תיקיית project:
```sh
npm run build
node --check dist/server/index.js
node --test tests/*.test.mjs
npm run dev
```
פתח http://localhost:3000/ (דמו). dev-server.mjs יוצר fixtures בזיכרון, מזריק Bearer לחשבון preview בעל תפקיד admin ומפעיל את ה־Worker העשוי מהבנייה. אין להזין נתוני אמת; state משתנה ונעלם באתחול. השירות מאזין ל־0.0.0.0; לא לחשוף לרשת ציבורית. אין צורך ב־Secrets להדגמה. setup/recover של production מושבתים בעותק.
גרסה זו נבנתה בהצלחה; 52/52 בדיקות עברו. לא בוצעה בדיקת דפדפן/Entra או פעולה על ייצור. ניתן לשחזר את dist בכל build.

## מסד
database/schema.sql הוא schema מקורי בלבד. ליצור DB חדש ריק ולהריץ migrations לפי סדר. אין להחיל אותו שוב על DB קיים; ההצהרות אינן IF NOT EXISTS. היישום מצפה ל־env.DB שמספק prepare/first/bind/run.
ה־demo אינו D1 אמיתי. לסביבת אינטגרציה ניתן להגדיר Worker ו־D1 מקומיים באמצעות Wrangler, עם migrations תחת drizzle. אין קובץ wrangler.toml מקורי בפרויקט.
גיבוי/מיגרציה: עם הרשאות Cloudflare מתאימות והיתר אבטחת מידע, לייצא D1 דרך דף/CLI הרשמי (wrangler d1 export <DB_NAME> --remote --output <FILE>); לא לנסות עם מזהה לא ידוע. המקור מנוהל ע״י Sites, ולכן ייתכן שנדרשת תמיכת בעל התשתית כדי לקבל dump. אין להשתמש בקריאת API המציגה JSON מקוצץ בתור גיבוי.
לבצע backup מוצפן, לבנות staging, לייבא רק נתונים עסקיים נחוצים לאחר סינון users, sessions, salt/digest, usedRecovery, pushSubscriptions, pushReceipts, pushDeliveryLog. חשבונות חדשים דרך SSO בלבד; לא להעביר הרשאות ישנות ללא מיפוי מנהל. לאמת ספירות, כמויות, עקביות יומן ורכש, לשמור מזהים עסקיים ולבדוק rollback. אין להעלות dump לסוכן AI. ההרשמה מחדש ל־push תידרש ב־origin החדש.

## פרסום מחדש
### אם נשארים ב־ChatGPT Sites
אתר קיים מזוהה על ידי .openai/hosting.json. לא להשתמש ב־project_id הקיים לפריסה ניסיונית. יש ליצור פרויקט staging חדש/private עם DB נפרד, להגדיר binding DB ומיגרציות, לשמור source ב־Git מורשה, להריץ build, ולהעביר artifact הכולל dist/server/index.js ו־manifest מתאים. בפלטפורמה הנוכחית Sites מנהלת Git, Worker ו־D1, שמירת גרסה ו־deploy. אין להניח שלסוכן AI אחר יש הרשאת פרסום ב־Sites. יש להיעזר בממשק/כלי Sites מבעל החשבון ולהגדיר ערכי סודות דרך מנגנון הסודות, לא בקוד.
### מעבר לתשתית עצמאית (מומלץ רק לאחר אישור ארגוני)
Cloudflare Workers + D1 תואם API באופן טבעי; להקים פרויקט עצמאי, configure main=dist/server/index.js, compatibility_date בהתאם לפלטפורמה, D1 binding DB ל־staging ID, secret manager. הגדרת Wrangler זו חדשה ואינה חלק מהקוד המקורי; אין להשתמש ב־project_id של Sites. לחילופין Azure App Service/Container Apps + Azure SQL/PostgreSQL עם managed identity דורשים התאמת runtime ו־DB adapter; לא ניתן לפרסם את ה־Worker על שרת Node רגיל ללא התאמה.
אף מסלול אינו מוכח עדיין בסביבת הארגון. Entra ID לא הופך שירות צד ג' לאחסון מאושר. ודא אם מותר אחסון ענן חיצוני וחשיפה לאינטרנט; למידע רגיש השתמש בסביבה המאושרת, רשת פרטית/גישה מותנית.
אחרי יישום SSO: בדיקות אבטחה ו־staging, נתונים מדומים, אישור Entra admin, גיבוי נתונים, cutover מתואם, החלפת origin/trigger, ניטור, rollback. האתר המקורי נשאר ללא שינוי עד אישור מפורש.
