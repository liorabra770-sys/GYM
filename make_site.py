# בונה תיקיית אתר עצמאית: index.html + סמלים + manifest, לאחסון באתר משלך
import json, os, shutil
from PIL import Image
OUT='GYM-site'
shutil.rmtree(OUT, ignore_errors=True); os.makedirs(OUT)
src=Image.open('src/icon-1024.png').convert('RGB')
for name,size in [('apple-touch-icon.png',180),('icon-192.png',192),('icon-512.png',512),('favicon.png',64)]:
    src.resize((size,size),Image.LANCZOS).save(os.path.join(OUT,name))
manifest={"name":"GYM","short_name":"GYM","lang":"he","dir":"rtl","start_url":"./","scope":"./","display":"standalone",
  "background_color":"#07080B","theme_color":"#07080B","orientation":"portrait",
  "icons":[{"src":"icon-192.png","sizes":"192x192","type":"image/png"},{"src":"icon-512.png","sizes":"512x512","type":"image/png","purpose":"any maskable"}]}
json.dump(manifest,open(os.path.join(OUT,'manifest.webmanifest'),'w'),ensure_ascii=False,indent=2)
html=open('index.html',encoding='utf-8').read()
head='''<link rel="apple-touch-icon" href="apple-touch-icon.png">
<link rel="icon" type="image/png" href="favicon.png">
<link rel="manifest" href="manifest.webmanifest">
<title>GYM</title>'''
assert '<title>GYM</title>' in html
html=html.replace('<title>GYM</title>',head,1)
open(os.path.join(OUT,'index.html'),'w',encoding='utf-8').write(html)
print(sorted(os.listdir(OUT)))
