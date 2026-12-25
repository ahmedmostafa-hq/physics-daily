# تطبيق فيزياء كل يوم — البناء والصيانة

## الريبو ده فيه إيه
- `feed.json` — **المحتوى الحقيقي**. التطبيق بيقرأه من
  `https://raw.githubusercontent.com/ahmedmostafa-hq/physics-daily/main/feed.json`
  وأي درس جديد هنا بيظهر لوحده بعد دقيقتين لخمسة (كاش GitHub)، من غير APK جديد ولا إعادة تثبيت.
- `index.html` + `app.js` + `style.css` — واجهة التطبيق نفسها. دي الملفات اللي بتتحط جوه الـAPK.
- `src/` — الجزء الأندرويد: `AndroidManifest.xml`، و`java/eg/physics/daily/MainActivity.java` (شاشة WebView واحدة بتحمّل `index.html` من assets)، و`src/res/values/strings.xml`.
- `tools/make_icons.py` — يولّد أيقونات التطبيق (مش محفوظة كملفات binary هنا).
- `build.sh` — يبني APK من غير Gradle.

## البناء
```bash
KS_PASS=... bash build.sh
```
محتاج: JDK، build-tools 34 (`aapt2`, `d8`, `apksigner`, `zipalign`)، `android.jar` API 34، و`ecj.jar`.
الروابط في أول `build.sh`. الناتج بيتحط في `/downloads/physics-daily.apk`.

## التوقيع — مهم
كل إصدار جديد لازم يتوقّع بنفس المفتاح، وإلا مش هيتثبت فوق النسخة اللي مع الطالب.
- المفتاح: `/workspace/physics-app/physics-release.jks` (مش محفوظ في الريبو، ولا المفروض).
- كلمة السر والـalias: في الـvault تحت اسم **«Physics Daily Android signing»**.
- `build.sh` بياخد `KS_PASS` من البيئة، و`KS`/`KS_ALIAS` لو حبيت تغيّرهم.

## إضافة درس
عدّل `feed.json` بس:
- فيزياء: ضيف عنصر في `lessons`.
- إنجليزي: ضيف عنصر في `english.lessons` والـ`id` يبدأ بـ`en-`.
- الحقول: `id, day, chapter, title, duration, video, video_title, links[{label,url}], summary[], formulas[], questions[{q, choices[], answer, explain}]`.
- للإنجليزي: `words[{en,ar,ex}]` بدل الفيديو/الملخص.
- غيّر `updated`.

## ملاحظة عن النسخة الأوفلاين
`fallback.js` (نسخة المحتوى اللي جوه الـAPK عشان يفتح من غير نت) بيتولّد تلقائيًا من `feed.json` وقت البناء.
