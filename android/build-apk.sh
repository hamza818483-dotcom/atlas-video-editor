#!/usr/bin/env bash
# ATLAS Video Editor release APK — Gradle chara direct SDK tools diye.
# Keystore repo-r baire: ~/workspace/atlas-keys/ (public repo-te kokhono na).
# Future update-e eki keystore lagbe, na hole phone-e update install hobe na.
set -euo pipefail
cd "$(dirname "$0")"
JAVA_HOME="${JAVA_HOME:-$HOME/workspace/tools/android-build/jdk-17.0.21.1+2}"
ANDROID_HOME="${ANDROID_HOME:-$HOME/workspace/tools/android-build/sdk}"
BT="$ANDROID_HOME/build-tools/android-14"
AJAR="$ANDROID_HOME/platforms/android-34/android.jar"
KEYDIR="$HOME/workspace/atlas-keys"
KS="$KEYDIR/atlas-video-editor-release.jks"
OUT="${1:-$HOME/workspace/your_files/atlas-video-editor.apk}"
export PATH="$JAVA_HOME/bin:$PATH"

mkdir -p "$KEYDIR" build/gen build/classes build/dex "$(dirname "$OUT")"
if [ ! -f "$KS" ]; then
  PASS=$(head -c 24 /dev/urandom | base64 | tr -d '/+=' | head -c 24)
  printf '%s' "$PASS" > "$KEYDIR/atlas-video-editor-release.pass"
  chmod 600 "$KEYDIR/atlas-video-editor-release.pass"
  keytool -genkeypair -keystore "$KS" -alias atlas-video-editor \
    -keyalg RSA -keysize 2048 -validity 10950 \
    -storepass "$PASS" -keypass "$PASS" \
    -dname "CN=ATLAS Video Editor, O=ATLAS, C=BD" >/dev/null
  chmod 600 "$KS"
  echo "Notun release keystore banano holo: $KS"
fi
PASS=$(cat "$KEYDIR/atlas-video-editor-release.pass")

rm -rf build/res.zip build/gen/* build/classes/* build/dex/*
"$BT/aapt2" compile --dir app/src/main/res -o build/res.zip
"$BT/aapt2" link -o build/unsigned.apk -I "$AJAR" \
  --manifest app/src/main/AndroidManifest.xml \
  --java build/gen --auto-add-overlay build/res.zip
javac -encoding UTF-8 -source 8 -target 8 -bootclasspath "$AJAR" -d build/classes \
  $(find app/src/main/java build/gen -name '*.java') 2>/dev/null || \
javac -encoding UTF-8 --release 8 -cp "$AJAR" -d build/classes \
  $(find app/src/main/java build/gen -name '*.java')
"$BT/d8" --release --lib "$AJAR" --output build/dex \
  $(find build/classes -name '*.class')
cd build && zip -q unsigned.apk -j dex/classes.dex && cd ..
"$BT/zipalign" -f -p 4 build/unsigned.apk build/aligned.apk
"$BT/apksigner" sign --ks "$KS" --ks-key-alias atlas-video-editor \
  --ks-pass "pass:$PASS" --key-pass "pass:$PASS" \
  --out "$OUT" build/aligned.apk
"$BT/apksigner" verify --verbose "$OUT" | head -5
ls -lh "$OUT"
