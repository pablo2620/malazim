# ملزمتي — محرك بحث ملازم قناة t.me/FFXiFF

**الحالة:** الموقع ومحرك البحث والمفهرس جاهزون ومختبرون على بيانات اختبارية. القناة **لم تُفهرس بعد**، ولم يُختبر المفهرس على صفحتها الحقيقية.

## النشر المجاني على GitHub (لا يحتاج API ولا كلمة سر)
1. أنشئ مستودعاً **عاماً** جديداً في github.com.
2. ارفع **محتويات** هذا المجلد إليه على الفرع `main`، ومن ضمنها المجلد المخفي `.github`.
   أسهل طريقة: GitHub Desktop. الرفع من المتصفح قد يتجاهل المجلدات المخفية؛ عندها أنشئ الملف
   `.github/workflows/deploy.yml` من زر Add file والصق محتواه.
3. من Settings ← Pages ← Source اختر **GitHub Actions**.
4. من تبويب Actions شغّل `index-and-deploy` بزر Run workflow.
5. رابط الموقع يظهر في نتيجة التشغيل.

بعدها يعيد الفهرسة كاملة كل 3 ساعات تقريباً (قد يتأخر جدول GitHub): تظهر المنشورات الجديدة وتختفي المحذوفة.
GitHub يوقف الجدولة في المستودعات العامة بعد 60 يوماً بلا نشاط؛ أعد تفعيلها من تبويب Actions.

## القراءة عن طريق بوت (إذا حُجبت صفحة المعاينة عن GitHub)
أضف بوتاً مشرفاً في القناة، ثم أضف في Settings ← Secrets and variables ← Actions:
`API_ID` و `API_HASH` (من my.telegram.org) و `BOT_TOKEN` (من @BotFather).

## التشغيل على حاسوبك (Python 3.10+)
    pip install -r requirements.txt
    python indexer/index.py          # فهرسة كاملة
    python indexer/index.py --new    # الجديد فقط
    python -m http.server -d site    # ثم افتح http://localhost:8000

## إذا كانت المعاينة العامة https://t.me/s/FFXiFF لا تعمل
من Telegram Desktop: افتح القناة ← ⋮ ← Export chat history ← بصيغة JSON، ثم:

    python indexer/index.py --export path/to/result.json

هذه طريقة يدوية، والتحديث التلقائي لا يعمل معها (احذف خطوة الفهرسة من deploy.yml وارفع `site/data/index.json` بنفسك بعد إزالته من `.gitignore`).
البديل التلقائي هو Telegram API (يحتاج api_id و api_hash من my.telegram.org)، وهو غير مبني حالياً.

## تحسين النتائج
`site/lexicon.json`: أضف أسماء المدرسين وطرق كتابتها تحت `teachers`، ومرادفات المواد والأنواع.
المدرس الذي لا يسبقه لقب (الأستاذ، الست...) لا يُتعرف عليه إلا إذا كان في هذه القائمة، لكن البحث يجده في النص.

## قنوات أخرى
أضف اسم المعرّف في `channels.json`، مثلاً `["FFXiFF","OtherChannel"]`.

## حدود معروفة
- "الذكاء" هنا قواعد بحث ذكية (تطبيع، مرادفات، لهجة، تصحيح إملائي، ترتيب)، وليس نموذجاً لغوياً ولا embeddings. لا توجد مفاتيح API أصلاً.
- لا يقرأ محتوى ملفات PDF، فقط نص المنشور واسم الملف.
- قاعدة البيانات SQLite أثناء الفهرسة وملف JSON للموقع، بدل Supabase، حتى يبقى بلا خادم وبلا كلفة.
