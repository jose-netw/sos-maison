#!/bin/sh
# Copie l'interface commune depuis l'app Android (D:\Claude\sos-maison\assets) et change la version du cache.
cd "$(dirname "$0")"
cp ../sos-maison/assets/index.html ../sos-maison/assets/app.css ../sos-maison/assets/app.js ../sos-maison/assets/jour.js ../sos-maison/assets/notice.js ../sos-maison/assets/data.js .
V=$(grep -o 'const VERSION = "[^"]*"' app.js | cut -d'"' -f2)
sed -i "s/^const VERSION = \"sosmaison-[^\"]*\";/const VERSION = \"sosmaison-$V-$(date +%Y%m%d%H%M)\";/" sw.js
grep '^const VERSION' sw.js
