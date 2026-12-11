"""يبني data/baqarah-timing.js: وقت بداية كل كلمة بتلاوة العفاسي (من quran.com).

الاستخدام:
  python3 tools/build_timing.py <مجلد ملفات JSON> data/baqarah.js data/baqarah-timing.js

ملفات JSON من:
  https://api.quran.com/api/v4/recitations/7/by_chapter/2?per_page=50&page=N&fields=segments
كل آية: بداية كل كلمة + نهاية آخر كلمة، بوحدة ١٠ ملي ثانية.
الصوت: https://verses.quran.com/Alafasy/mp3/002NNN.mp3
"""
import glob
import json
import os
import sys


def main(seg_dir, data_js, out_js):
    files = sorted(glob.glob(os.path.join(seg_dir, '*.json')))
    audio = []
    for f in files:
        with open(f, encoding='utf8') as fh:
            audio += json.load(fh)['audio_files']
    src = open(data_js, encoding='utf8').read()
    data = json.loads(src[src.index('{'):src.rindex('}') + 1])
    words = {a['n']: a['s'] for a in data['ayahs']}
    by_n = {int(a['verse_key'].split(':')[1]): a for a in audio}
    assert sorted(by_n) == sorted(words), 'missing ayahs'

    out = []
    for n in sorted(words):
        a = by_n[n]
        assert a['url'] == 'Alafasy/mp3/002%03d.mp3' % n, a['url']
        L = len(words[n])
        starts = [None] * L
        end = 0
        for seg in a['segments']:
            w0, w1, t0, t1 = seg
            assert 0 <= w0 < w1 <= L, (n, seg)
            # مقطع فيه أكثر من كلمة: نقسم الوقت على طول الكلمات
            lens = [max(1, len(words[n][k])) for k in range(w0, w1)]
            tot = sum(lens)
            t = t0
            for k, ln in zip(range(w0, w1), lens):
                starts[k] = t
                t += (t1 - t0) * ln / tot
            end = max(end, t1)
        assert all(s is not None for s in starts), n
        assert all(starts[k] <= starts[k + 1] for k in range(L - 1)), n
        out.append([round(s / 10) for s in starts] + [round(end / 10)])

    js = ('window.SURAH_TIMING={audio:"https://verses.quran.com/Alafasy/mp3/002",'
          'unit:10,source:"quran.com recitation 7 (Alafasy) word segments",'
          't:' + json.dumps(out, separators=(',', ':')) + '};\n')
    with open(out_js, 'w', encoding='utf8') as fh:
        fh.write(js)
    print('ayahs', len(out), 'words', sum(len(x) - 1 for x in out), 'bytes', len(js.encode()))


if __name__ == '__main__':
    main(*sys.argv[1:4])
