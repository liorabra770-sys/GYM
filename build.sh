#!/bin/sh
set -e
cd "$(dirname "$0")"
tsc --ignoreConfig --strict --noUnusedLocals --target es2019 --lib es2019,dom,dom.iterable --outDir build src/data.ts src/app.ts
python3 - <<'PY'
t=open('src/template.html').read()
icons=open('src/icons.svg.html').read()
js=open('build/data.js').read()+"\n"+open('build/app.js').read()
js=js.replace('</script','<\\/script')
open('index.html','w').write(t.replace('{{ICONS}}',icons).replace('{{APP_JS}}',js))
PY
echo built
python3 make_site.py
