#!/bin/sh
set -eu
cargo build --release --offline
app=Moneyboard.app/Contents
mkdir -p "$app/MacOS" "$app/Resources" target/Moneyboard.iconset
cp target/release/moneyboard "$app/MacOS/Moneyboard.new"
mv -f "$app/MacOS/Moneyboard.new" "$app/MacOS/Moneyboard"
for n in 16 32 128 256 512; do
 sips -z "$n" "$n" icons/icon.png --out "target/Moneyboard.iconset/icon_${n}x${n}.png" >/dev/null
 m=$((n*2))
 sips -z "$m" "$m" icons/icon.png --out "target/Moneyboard.iconset/icon_${n}x${n}@2x.png" >/dev/null
done
node make-icon.cjs
cat > "$app/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleName</key><string>Moneyboard</string>
<key>CFBundleIdentifier</key><string>local.moneyboard.desktop</string>
<key>CFBundleExecutable</key><string>Moneyboard</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleVersion</key><string>1</string>
<key>CFBundleShortVersionString</key><string>0.1.0</string>
<key>CFBundleIconFile</key><string>Moneyboard</string>
<key>NSHighResolutionCapable</key><true/>
</dict></plist>
PLIST
codesign --force --sign - Moneyboard.app
codesign --verify --deep --strict Moneyboard.app
