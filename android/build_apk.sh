#!/bin/bash
# Costruisce l'APK firmato del gioco: ./build_apk.sh <cartella three@0.160.0> <keystore.p12> <password>
set -e
cd "$(dirname "$0")"
T=tools; B=build; VC=${VERSION_CODE:-1}; VN=${VERSION_NAME:-1.0}
rm -rf $B; mkdir -p $B/classes $B/stub $B/signer
python3 make_www.py "$1"
$T/aapt2 compile --dir res -o $B/res.zip
$T/aapt2 link -o $B/base.apk -I $T/android-framework.jar --manifest AndroidManifest.xml \
  --min-sdk-version 24 --target-sdk-version 34 --version-code $VC --version-name $VN \
  -A $B/assets $B/res.zip
javac -nowarn --release 8 -d $B/stub stubsrc/android/webkit/JavascriptInterface.java
javac -nowarn --release 8 -cp $T/android-stubs.jar:$B/stub -d $B/classes src/com/balistica/gioco/*.java
java -cp $T/dx.jar com.android.dx.command.Main --dex --min-sdk-version=24 --output=$B/classes.dex $B/classes
python3 -c "import zipfile;z=zipfile.ZipFile('$B/base.apk','a',zipfile.ZIP_DEFLATED);z.write('$B/classes.dex','classes.dex');z.close()"
python3 zipalign.py $B/base.apk $B/aligned.apk
javac -nowarn -cp $T/bundletool.jar -d $B/signer Signer.java
java -cp $T/bundletool.jar:$B/signer Signer $B/aligned.apk $B/Balistica155.apk "$2" "$3"
$T/aapt2 dump badging $B/Balistica155.apk | head -12
ls -la $B/Balistica155.apk
