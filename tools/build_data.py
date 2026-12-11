"""يبني ملف نص السورة للموقع من بيانات Tanzil (عبر api.alquran.cloud).

الاستخدام:
  curl -s https://api.alquran.cloud/v1/surah/2/quran-uthmani      > uthmani.json
  curl -s https://api.alquran.cloud/v1/surah/2/quran-simple-clean > simple.json
  python3 tools/build_data.py uthmani.json simple.json > data/baqarah.js

كل كلمة تنحفظ بشكلين: الرسم العثماني (للعرض) والرسم الإملائي (للمقارنة مع الصوت).
"""
import json, re, sys

LETTERS = re.compile('[ء-يٱ-ۓ]')
BASMALA_WORDS = 4


def tokens(text):
    """يقسم الآية لكلمات، ويلصق علامات الوقف (ۖ ۗ ۚ ...) بالكلمة اللي قبلها."""
    out, lead = [], ''
    for t in text.split():
        if LETTERS.search(t):
            out.append([t, '']); continue
        if out:
            out[-1][1] += t
        else:
            lead += t          # مثل ۞ في بداية الآية
    return out, lead


def main(u_path, s_path):
    u = json.load(open(u_path, encoding='utf-8'))['data']
    s = json.load(open(s_path, encoding='utf-8'))['data']
    ayahs = []
    for a, b in zip(u['ayahs'], s['ayahs']):
        uw, lead = tokens(a['text'])
        sw = [w for w, _ in tokens(b['text'])[0]]
        if a['numberInSurah'] == 1 and u['number'] not in (1, 9):
            uw, sw = uw[BASMALA_WORDS:], sw[BASMALA_WORDS:]
        if len(sw) != len(uw):
            # الرسم العثماني يكتب "يا" ملصوقة بالكلمة اللي بعدها (يَٰٓأَيُّهَا = يا أيها)
            merged, j = [], 0
            while j < len(sw):
                if sw[j] == 'يا' and j + 1 < len(sw):
                    merged.append(sw[j] + ' ' + sw[j + 1]); j += 2
                else:
                    merged.append(sw[j]); j += 1
            sw = merged
        assert len(sw) == len(uw), (a['numberInSurah'], uw, sw)
        ayahs.append({
            'n': a['numberInSurah'],
            'h': lead,
            'u': [w + ('|' + m if m else '') for w, m in uw],
            's': sw,
        })
    data = {'number': u['number'], 'name': 'البقرة', 'source': 'Tanzil Project (tanzil.net) via api.alquran.cloud', 'ayahs': ayahs}
    sys.stdout.write('window.SURAH_DATA = ' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
