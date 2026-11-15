# رفع Design Studio إلى GitHub

1. فك ضغط `Design-Studio-Gemini-MCP-Ready.zip`.
2. افتح المجلد الداخلي `Design-Studio`.
3. ارفع محتويات المجلد إلى جذر مستودع GitHub جديد اسمه `design-studio`.
4. اجعل المستودع Private في البداية.

## يجب أن تكون موجودة في جذر المستودع

- `package.json` و`package-lock.json`
- `src/` و`public/` و`prisma/`
- `scripts/` و`docs/` و`tests/` إن وجدت
- `README.md` و`README-AR.md` و`LICENSE`
- `.gitignore` و`.env.example`
- `setup-design-studio.bat` و`run-design-studio.bat`

## لا ترفع

- `.env` أو `.env.local` أو أي ملف مفاتيح حقيقي.
- `.z-ai-config` أو رموز MCP أو كلمات مرور قاعدة البيانات.
- `node_modules/` أو `.next/` أو `coverage/` أو `test-results/`.
- مجلد قاعدة البيانات المحلية أو Docker volumes.
- الأرشيفات الستة لمحركات Rust داخل المستودع الرئيسي الآن؛ احتفظ بها كمراجع منفصلة.

ملف `.gitignore` يستثني معظم هذه الملفات بالفعل. راجع قائمة الملفات قبل أول Commit.
