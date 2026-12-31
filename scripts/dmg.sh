#!/bin/sh
# Run after package.sh in a clean, unconfigured checkout.
set -eu
test "$(uname -m)" = arm64
test ! -e ui/thrifty-firebase.json
codesign --verify --deep --strict Moneyboard.app
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
ditto --norsrc --noextattr Moneyboard.app "$stage/Moneyboard.app"
ln -s /Applications "$stage/Applications"
mkdir -p target
hdiutil create -volname Moneyboard -srcfolder "$stage" -fs HFS+ -format UDZO target/Moneyboard.dmg
hdiutil verify target/Moneyboard.dmg
