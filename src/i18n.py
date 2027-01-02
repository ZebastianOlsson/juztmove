"""Översättning vid bygget. Källan (index.src.html) är alltid på svenska.
src/en.json har den engelska texten för varje svensk text. build.py byter varje text i skriptet
mot (EN?"engelska":"svenska"), så båda språken ligger i samma fil.

Nycklar i en.json:
  "Spara"            gäller överallt
  "Lätt@@FEEL"       gäller bara i funktionen eller konstanten FEEL (vinner över den allmänna)
  värdet null        översätts inte (nycklar och värden som appen räknar med)
  {0}, {1} …         uttrycken ${…} i en mall, i ordning; de måste finnas kvar i översättningen
En text i en mall delas vid HTML-taggar. aria-label, placeholder, title och alt räknas som egna texter.
Objektnycklar, case och jämförelser (=== '…') översätts aldrig.

en.json har tre delar:
  text     byts in vid bygget enligt ovan
  data     svenska värden som sparas eller används som nycklar (muskelgrupper, passtitlar). De förblir svenska
           i koden och översätts av tx() när de visas. ${esc(x)} i löptext blir ${tesc(x)}, som använder tx().
  statisk  texterna i den fasta HTML-koden (menyn och vilotimern)

  python src/i18n.py            listar texter som saknar översättning
  python src/i18n.py --alla     listar alla texter
"""
import json, re, sys
from pathlib import Path

SRC = Path(__file__).resolve().parent
# Texter som redan finns på båda språken eller bara är sökord och data.
HOPPA = {'HOWTO', 'HOWTO_BY_ANIM', 'HOWTO_EN', 'EX_EN', 'LIK_TXT', 'LIK_TXT_EN', 'ovTolka',
         'THEMES', 'passTypeLabel',  # sparas i passen, översätts när de visas
         'AI_MUSKEL', 'aiRunFakta', 'aiProgFakta', 'halsaUnderlag', 'ptNu',
         'PT_VERK', 'ptLage', 'ptForut', 'ptDagRader', 'ptLoggTxt', 'PT_GJORT', 'ptByggOm'}  # skickas till AI-tjänsten, som arbetar på svenska
# Övningsnamn är nycklar och byggs aldrig om. exNamn() översätter dem när de visas.
BARA_NAMN = {'EXDB_RAW', 'EX_SYN', 'EQ_SYN', 'EXDB', 'ANIM_VAR', 'ANIM_NEW', 'ANIM_FIX', 'PAIN_ALT', 'HOME_VAR', 'SWAP_FIRST', 'BORTTAGNA', 'TEMPLATES', 'UPPL_PASS'}
ID = re.compile(r'[A-Za-z_$\u00c0-\uffff][\w$\u00c0-\uffff]*')
NUM = re.compile(r'\d[\w.]*')
RE_ORD = {'return', 'typeof', 'case', 'in', 'of', 'delete', 'void', 'throw', 'new', 'else', 'do'}
TOPP = re.compile(r'^(?:async )?(?:function\*? ?|const |let |var )([\w$\u00c0-\uffff]+)', re.M)


class Tok:
    __slots__ = ('kind', 'a', 'b', 'prev', 'prev2', 'next', 'delar', 'fn')

    def __init__(s, kind, a, b=0):
        s.kind, s.a, s.b, s.prev, s.prev2, s.next, s.delar, s.fn = kind, a, b, '', '', '', None, ''


def tokens(c, i=0, stopp=False, ut=None):
    """Hittar strängar och mallar. Mallens delar är ('t', a, b) för text och ('e', a, b) för uttryck."""
    ut = [] if ut is None else ut
    prev, prev2, vantar, djup, n = '', '', None, 0, len(c)
    paren, sista = [], ''

    def steg(tok):
        nonlocal prev, prev2, vantar
        if vantar is not None:
            vantar.next, vantar = tok, None
        prev2, prev = prev, tok
    while i < n:
        ch = c[i]
        if ch in ' \t\r\n':
            i += 1
        elif c.startswith('//', i):
            i = c.find('\n', i)
            if i < 0: break
        elif c.startswith('/*', i):
            i = c.index('*/', i) + 2
        elif ch in '\'"':
            j = i + 1
            while c[j] != ch: j += 2 if c[j] == '\\' else 1
            t = Tok('s', i, j + 1); t.prev, t.prev2 = prev, prev2
            steg('STR'); vantar = t; ut.append(t); i = j + 1
        elif ch == '`':
            t = Tok('t', i); t.prev, t.prev2, t.delar = prev, prev2, []
            steg('STR'); ut.append(t); j = a = i + 1
            while c[j] != '`':
                if c[j] == '\\': j += 2
                elif c.startswith('${', j):
                    t.delar.append(('t', a, j)); e = tokens(c, j + 2, True, ut)
                    t.delar.append(('e', j + 2, e)); j = a = e + 1
                else: j += 1
            t.delar.append(('t', a, j)); t.b = i = j + 1; vantar = t
        elif ch == '/' and (not prev or prev in RE_ORD or (prev == ')' and sista in ('if', 'while', 'for')) or (prev not in (')', ']', 'STR', 'ID', 'NUM') and not ID.fullmatch(prev))):
            j, kl = i + 1, False
            while c[j] != '/' or kl:
                if c[j] == '\\': j += 1
                elif c[j] == '[': kl = True
                elif c[j] == ']': kl = False
                j += 1
            j += 1
            while j < n and c[j].isalpha(): j += 1
            steg('STR'); i = j
        elif (m := ID.match(c, i)):
            steg(m.group()); i = m.end()
        elif (m := NUM.match(c, i)):
            steg('NUM'); i = m.end()
        else:
            if ch == '{': djup += 1
            if ch == '}':
                if stopp and djup == 0:
                    steg('}'); return i
                djup -= 1
            if ch == '(': paren.append(prev)
            if ch == ')': sista = paren.pop() if paren else ''
            m = re.compile(r'[!=]==?|=>|&&|\|\||\?\?|\?\.(?!\d)|[<>]=').match(c, i)
            op = m.group() if m else ch
            steg(op); i += len(op)
    return i if stopp else ut


# Strängar som är nycklar och inte text: go('idag'), tab='idag', id:'fisk', lista.includes('knä') och val i formulär.
# Där platsen i koden inte räcker skrivs /*nyckel*/ framför strängen i källan.
NYCKEL_FORE = re.compile(r"(\.(includes|indexOf|startsWith|endsWith|has|get|delete|closest)\(|\bgo\(|\btab=|[{,]\s*id:|\bobOpt\('\w+',|\bVANA\(|/\*nyckel\*/)$")
ATTR = re.compile(r'(\b(?:aria-label|placeholder|title|alt|data-tip)=")([^"<>]*)(")')
TAGG = re.compile(r'(<[a-zA-Z/!][^<>]*(?:>|$))')
P = re.compile('\x00(\\d+)\x00')


def dela(s):
    """Delar en sträng i (är_text, bit). Uttryck är redan utbytta mot \\0n\\0."""
    ut = []

    def tagg(t):
        a = 0
        for m in ATTR.finditer(t):
            ut.append((False, t[a:m.end(1)])); ut.append((True, m.group(2))); a = m.start(3)
        ut.append((False, t[a:]))
    m = re.match(r'[^<>]*"[^<>]*>', s)  # börjar mitt i en tagg
    if m and '=' in m.group(): tagg(m.group()); s = s[m.end():]
    for k, bit in enumerate(TAGG.split(s)):
        if k % 2 or (ATTR.search(bit)): tagg(bit)
        else: ut.append((True, bit))
    return ut


def meddelande(bit):
    """Yttre blanksteg hör inte till nyckeln. Uttrycken numreras om från 0 i varje text."""
    fore = re.match(r'\s*', bit).group(); mitt = bit[len(fore):]; karna = mitt.rstrip(); efter = mitt[len(karna):]
    nr = []

    def om(m): nr.append(int(m.group(1))); return '{%d}' % (len(nr) - 1)
    return fore, P.sub(om, karna), efter, nr


BOKSTAV = re.compile(r'[A-Za-zÅÄÖåäö]')


class Oversattare:
    def __init__(s, kat):
        s.kat, s.data = kat.get('text', {}), kat.get('data', {})
        s.saknas, s.anvand, s.alla, s.fel = [], set(), [], []

    def sla(s, msg, fn, vag=None):
        for k in (msg + '@@' + fn, msg):
            if k in s.kat:
                s.anvand.add(k); v = s.kat[k]
                if v is not None and sorted(re.findall(r'\{\d+\}', v)) != sorted(re.findall(r'\{\d+\}', msg)):
                    s.fel.append((k, v))
                return v
        if msg not in s.data and fn not in BARA_NAMN and BOKSTAV.search(re.sub(r'\{\d+\}', '', msg)): s.saknas.append((fn, msg))
        return None

    def bitar(s, text, fn, esc):
        """Ger den engelska strängen, eller None om inget ändras."""
        ut, andrad = [], False
        for ar, bit in dela(text):
            if not ar: ut.append(bit); continue
            f, msg, e, nr = meddelande(bit)
            if not msg: ut.append(bit); continue
            if BOKSTAV.search(re.sub(r'\{\d+\}', '', msg)): s.alla.append((fn, msg))
            en = s.sla(msg, fn)
            if en is None: ut.append(bit); continue
            andrad = True
            ut.append(f + re.sub(r'\{(\d+)\}', lambda m: '\x00%d\x00' % nr[int(m.group(1))], esc(en)) + e)
        return ''.join(ut) if andrad else None

    def skript(s, c):
        T = tokens(c); topp = [(m.start(), m.group(1)) for m in TOPP.finditer(c)]
        k, namn = 0, ''
        for t in sorted(T, key=lambda t: t.a):
            while k < len(topp) and topp[k][0] <= t.a: namn = topp[k][1]; k += 1
            t.fn = namn
        per = {t.a: t for t in T}

        def visa(kod, fore):
            """esc() i löptext visar ett värde för användaren och blir tesc(). Efter en sträng som '<b data-x="' är
            det ett attribut, alltså en nyckel, och lämnas."""
            attribut = re.search(r'[=:|]["\']?["\'`]$', fore)
            return re.sub(r'(?<![\w$.])esc\(', lambda m: m.group() if attribut and kod[:m.start()].strip() == '+' else 'tesc(', kod)

        def ut(a, b, synlig=False):
            """Källtexten a–b med alla strängar i intervallet översatta. synlig: uttrycket står i löptext."""
            r = []; i = a; fore = ''
            for st in sorted(x for x in per if a <= x < b):
                if st < i: continue
                t = per[st]; r.append(visa(c[i:st], fore) if synlig else c[i:st]); r.append(en(t)); i = t.b; fore = c[t.a:t.b]
            r.append(visa(c[i:b], fore) if synlig else c[i:b]); return ''.join(r)

        def en(t):
            ratt = c[t.a:t.b]
            if t.kind == 's':
                nyckel = t.next == ':' and t.prev in ('{', ',') or t.prev in ('case', '===', '!==', '==', '!=') or t.next in ('===', '!==', '==', '!=')
                if t.fn in HOPPA or nyckel or NYCKEL_FORE.search(c[max(0, t.a - 40):t.a]): return ratt
                q = ratt[0]; r = s.bitar(ratt[1:-1].replace('\\' + q, q), t.fn, lambda x: x)
                if r is None: return ratt
                return '(EN?' + json.dumps(r.replace('\\n', '\n'), ensure_ascii=False) + ':' + ratt + ')'
            text, spann = '', []
            for slag, a, b in t.delar:
                if slag == 't': text += c[a:b]
                else: text += '\x00%d\x00' % len(spann); spann.append((a, b))
            fyll = lambda x, synlig: P.sub(lambda m: '${' + ut(*spann[int(m.group(1))], synlig) + '}', x)
            if t.fn in HOPPA or t.prev in ('===', '!==') or t.next in ('===', '!=='): return '`' + fyll(text, False) + '`'
            ny = []
            for ar, bit in dela(text):
                r = s.bitar(bit, t.fn, lambda x: x.replace('`', '\\`')) if ar else None
                if r is None: ny.append(fyll(bit, ar))
                else: ny.append('${EN?`' + fyll(r, True) + '`:`' + fyll(bit, True) + '`}')
            return '`' + ''.join(ny) + '`'
        return ut(0, len(c))


def katalog():
    f = SRC / 'en.json'
    return json.loads(f.read_text(encoding='utf-8')) if f.exists() else {}


def oversatt(src):
    """Översätter huvudskriptet i sidan. Ger (sida, översättare)."""
    kat = katalog(); o = Oversattare(kat)
    a = src.rindex('<script>') + len('<script>'); b = src.rindex('</script>')
    js = o.skript(src[a:b])
    # Datum, tusental och decimaltecken följer språket.
    js = re.sub(r"(toLocale(?:Date|Time)?String\()'sv-SE'", r'\1LOC', js).replace("replace('.',',')", "replace('.',DEC)")
    for namn in ('data', 'statisk'):
        js = js.replace('__EN_%s__' % namn.upper(), json.dumps(kat.get(namn, {}), ensure_ascii=False, separators=(',', ':')))
    return src[:a] + js + src[b:], o


if __name__ == '__main__':
    _, o = oversatt((SRC / 'index.src.html').read_text(encoding='utf-8'))
    sedda = set()
    for fn, msg in (o.alla if '--alla' in sys.argv else o.saknas):
        if (fn, msg) not in sedda: sedda.add((fn, msg)); print(json.dumps([fn, msg], ensure_ascii=False))
    for k, v in o.fel: print('FEL UTTRYCK', k, '→', v, file=sys.stderr)
    for k in o.kat:
        if k not in o.anvand and '--oanvanda' in sys.argv: print('OANVÄND', k, file=sys.stderr)
