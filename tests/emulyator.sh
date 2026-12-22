#!/bin/bash
# Qoidalar va kirish serverini haqiqiy Firebase emulyatorlarida sinash (faqat shu kompyuterda, demo-ttj loyihasi): bash tests/emulyator.sh
# Java 21: ~/.local/jdk. Shu sabab firebase-tools 14 ishlatiladi (yangisi Java 25 soʻraydi).
cd "$(dirname "$0")/.." || exit 1
export JAVA_HOME="$(cat ~/.local/jdk/home)"; export PATH="$JAVA_HOME/bin:$PATH"
C=vaqtincha/firebase.emu.json; mkdir -p vaqtincha
echo '{ "emulators": { "auth": { "host": "127.0.0.1", "port": 9099 }, "firestore": { "host": "127.0.0.1", "port": 8085 }, "ui": { "enabled": false }, "singleProjectMode": true }, "firestore": { "rules": "../firestore.rules" } }' > $C
npx --cache ~/.npm-yangi -y firebase-tools@14 emulators:exec --only auth,firestore --project demo-ttj --config $C "node tests/qoidalar.mjs && node tests/kirish.mjs"
