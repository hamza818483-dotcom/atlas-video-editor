# ATLAS Video Editor — Android APK

Professional release APK shell: live editor WebView-e chole
(https://atlas-video-editor.pages.dev/), Send Gemini/ChatGPT/Claude
native bridge (`window.AtlasNative.sendToApp`) diye direct oi app-e
audio attached + prompt lekha obosthay jay.

- Package: `com.atlas.videoeditor`, version 1.0 (code 1), target SDK 34, min SDK 26
- Build: `bash android/build-apk.sh` (JDK 17 + Android SDK build-tools 34 lagbe)
- Release keystore repo-r baire: `~/workspace/atlas-keys/atlas-video-editor-release.jks`
  (+ `.pass` file, chmod 600). **Future update-e eki keystore lagbe** —
  hariye gele phone-e update install hobe na, uninstall kore notun lagbe.
  Public repo-te keystore/password kokhono commit na.
- Final APK: `~/workspace/your_files/atlas-video-editor.apk`, site-eo
  `/atlas-video-editor.apk` (footer "Download app").
