"""Bygger index.html (det som GitHub Pages visar) från src/index.src.html.
Kör från repots rot:  python src/build.py
Passbiblioteket byggs aldrig in – det laddas från användarens eget Supabase-konto."""
import hashlib, json, re
from pathlib import Path
from i18n import oversatt
root = Path(__file__).resolve().parent.parent
src = (root / 'src' / 'index.src.html').read_text(encoding='utf-8')
head = '''<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" type="image/png" href="icons/favicon-32.png?v=8">
<link rel="apple-touch-icon" href="apple-touch-icon.png?v=8">
<link rel="apple-touch-icon" sizes="180x180" href="apple-touch-icon.png?v=8">
<meta name="apple-mobile-web-app-title" content="JuztMove">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="description" content="Styrka, löpning och vardagsrörelse på ditt sätt. Svara på några frågor och få ett schema.">
<meta property="og:type" content="website">
<meta property="og:title" content="JuztMove – träning på ditt sätt">
<meta property="og:description" content="Styrka, löpning och vardagsrörelse på ditt sätt. Svara på några frågor och få ett schema.">
<meta property="og:image" content="icons/icon-512.png">'''
src, tolk = oversatt(src)  # engelskan ur src/en.json, se src/i18n.py
if tolk.fel: raise SystemExit('Fel antal {n} i en.json: ' + '; '.join(k for k, _ in tolk.fel))
# Större text: varje font-size i px följer --ts (se :root[data-text]). Ritade bilder (canvas) och svg-attribut berörs inte.
src = re.sub(r'font-size:(\d+(?:\.\d+)?)px', r'font-size:calc(\1px*var(--ts))', src)
out = (src.replace('__PUBLIC_HEAD__', head)
          .replace('__LIBRARY__', '{"programs":[],"workouts":[]}')
          .replace('__BUILD__', 'public'))
# Versionssträngen är en kontrollsumma av den byggda sidan. Appen jämför den mot version.json för att se om det finns en ny version.
ver = hashlib.sha1(out.encode('utf-8')).hexdigest()[:10]
out = out.replace('__VERSION__', ver)
(root / 'index.html').write_text(out, encoding='utf-8')
(root / 'version.json').write_text(json.dumps({'v': ver}) + '\n', encoding='utf-8')
print('index.html byggd,', len(out), 'tecken, version', ver)
