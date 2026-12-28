#!/bin/bash
# يبني APK لتطبيق «فيزياء كل يوم» من غير Gradle.
# محتاج: JDK (java), build-tools 34 (aapt2, d8, apksigner, zipalign), android.jar (API 34), ecj.jar
# روابط التنزيل لو البيئة اتفرمت:
#   https://dl.google.com/android/repository/build-tools_r34-linux.zip
#   https://dl.google.com/android/repository/platform-34-ext7_r03.zip
#   https://repo1.maven.org/maven2/org/eclipse/jdt/ecj/3.33.0/ecj-3.33.0.jar
#
# التوقيع: لازم نفس مفتاح التوقيع بتاع أول إصدار، وإلا التحديث مش هيتثبت فوق النسخة اللي مع الطالب.
#   KS      = مسار ملف الـkeystore   (افتراضي /workspace/physics-app/physics-release.jks)
#   KS_PASS = كلمة سر الـkeystore     (موجودة في الـvault: «Physics Daily Android signing»)
#   KS_ALIAS= اسم المفتاح جوه الـkeystore (افتراضي physics)
set -e
cd "$(dirname "$0")"
BT=${BT:-/tmp/sdk/android-14}
AJ=${AJ:-/tmp/sdk/android-34/android.jar}
ECJ=${ECJ:-/tmp/ecj.jar}
# رقم الإصدار: من ملف VERSION (سطر واحد: "<versionCode> <versionName>")
#   مثال: 10 1.9  — كل إصدار جديد لازم versionCode أكبر من اللي قبله
VC=${VC:-$(awk '{print $1}' VERSION)}
VN=${VN:-$(awk '{print $2}' VERSION)}
KS=${KS:-/workspace/physics-app/physics-release.jks}
KS_ALIAS=${KS_ALIAS:-physics}
OUT=build

rm -rf $OUT; mkdir -p $OUT/classes $OUT/dex $OUT/assets

# 1) الواجهة: الملفات اللي في جذر الريبو هي نفسها اللي جوه الـAPK
cp index.html app.js style.css $OUT/assets/
cp feed.json $OUT/assets/feed.json
# النسخة الأوفلاين بتتبني من index.json + lessons/ (المصدر الحقيقي دلوقتي)،
# ولو مش موجودين بترجع لـfeed.json القديم.
python3 - <<'PY'
import json, os
feed = None
if os.path.exists('index.json'):
    try:
        idx = json.load(open('index.json', encoding='utf-8'))
    except Exception:
        idx = None
    if idx and idx.get('lessons'):
        phys, eng = [], []
        for e in idx['lessons']:
            p = 'lessons/%s.json' % e['id']
            if not os.path.exists(p):
                continue
            d = json.load(open(p, encoding='utf-8'))
            d.setdefault('id', e['id'])
            if not d.get('title') and e.get('title'): d['title'] = e['title']
            if not d.get('chapter') and e.get('chapter'): d['chapter'] = e['chapter']
            if e.get('kind') == 'english' or str(e['id']).startswith('en-'): eng.append(d)
            else: phys.append(d)
        if phys or eng:
            feed = {'version': idx.get('version', 1), 'updated': idx.get('updated', ''),
                    'course': idx.get('course', {}), 'lessons': phys,
                    'english': {'lessons': eng}}
            print('fallback.js from index.json + lessons/ (%d physics, %d english)' % (len(phys), len(eng)))
if feed is None:
    feed = json.load(open('feed.json', encoding='utf-8'))
    print('fallback.js from feed.json (index.json missing or empty)')
open('build/assets/fallback.js', 'w', encoding='utf-8').write(
    "window.FALLBACK_FEED = " + json.dumps(feed, ensure_ascii=False, indent=2) + ";\n")
PY

# 2) الأيقونات (مش محفوظة في الريبو كـbinary)
python3 tools/make_icons.py src/res

# 3) تجميع الموارد
$BT/aapt2 compile --dir src/res -o $OUT/res.zip
# المانيفست بيتنسخ والنسخة بتتحط فيه (aapt2 بيتجاهل --version-code لو المانيفست فيه قيمة)
sed -E "s/android:versionCode=\"[^\"]*\"/android:versionCode=\"$VC\"/; s/android:versionName=\"[^\"]*\"/android:versionName=\"$VN\"/" \
  src/AndroidManifest.xml > $OUT/AndroidManifest.xml
$BT/aapt2 link -o $OUT/base.apk -I $AJ --manifest $OUT/AndroidManifest.xml -R $OUT/res.zip -A $OUT/assets \
  --min-sdk-version 21 --target-sdk-version 34 --version-code "$VC" --version-name "$VN" --auto-add-overlay

# 4) الجافا -> dex
java -jar $ECJ -source 1.8 -target 1.8 -bootclasspath $AJ -classpath $AJ -d $OUT/classes -nowarn \
  src/java/eg/physics/daily/MainActivity.java
$BT/d8 --lib $AJ --min-api 21 --output $OUT/dex $OUT/classes/eg/physics/daily/*.class
(cd $OUT/dex && zip -q -u ../base.apk classes.dex)

# 5) توقيع
(cd $OUT && $BT/zipalign -f 4 base.apk aligned.apk)
if [ -z "$KS_PASS" ]; then echo "لازم KS_PASS (من الـvault: Physics Daily Android signing)"; exit 1; fi
$BT/apksigner sign --ks "$KS" --ks-key-alias "$KS_ALIAS" --ks-pass "pass:$KS_PASS" --key-pass "pass:$KS_PASS" \
  --out $OUT/physics-daily.apk $OUT/aligned.apk
$BT/apksigner verify $OUT/physics-daily.apk
cp $OUT/physics-daily.apk /downloads/physics-daily.apk
echo "تم: /downloads/physics-daily.apk"
