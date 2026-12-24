#!/bin/bash
# Qoidalar va kirish serverini haqiqiy Firebase emulyatorlarida sinash (faqat shu kompyuterda, demo-ttj loyihasi): bash tests/emulyator.sh
# Java 21: ~/.local/jdk. Shu sabab firebase-tools 14 ishlatiladi (yangisi Java 25 soʻraydi).
cd "$(dirname "$0")/.." || exit 1
if [ -f ~/.local/jdk/home ]; then export JAVA_HOME="$(cat ~/.local/jdk/home)"; export PATH="$JAVA_HOME/bin:$PATH"; fi
C=firebase.emulyator.json
# «bash tests/emulyator.sh buzish»: qoidalar ataylab buzilganda sinov sezadimi
S="node tests/qoidalar.mjs && node tests/kirish.mjs"; [ "$1" = buzish ] && S="node tests/buzish.mjs"
npx --cache ~/.npm-yangi -y firebase-tools@14 emulators:exec --only auth,firestore --project demo-ttj --config $C "$S"
