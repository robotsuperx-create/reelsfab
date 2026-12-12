# Shared review tools for long Arabic episodes: one month-name system (Western: يناير…ديسمبر, never the Levantine
# كانون/شباط/آب…), lines rewritten with their vowelled voice text, anchors kept on words of their line, unused places dropped.
import json, re, sys

H = "[\u064B-\u0652\u0670\u0640]*"
LETTER = "\u0621-\u064A\u064B-\u0652\u0670\u0640"
strip = lambda s: re.sub("[\u064B-\u0652\u0670\u0640]", "", s)
bare = lambda s: strip(s).replace("أ", "ا").replace("إ", "ا").replace("آ", "ا")

MONTHS = [  # Levantine (as written) -> Western plain, Western vowelled
    ("كانون الثاني", "يناير", "يَنَايِرَ"), ("كانون الأول", "ديسمبر", "دِيسَمْبَرَ"),
    ("تشرين الثاني", "نوفمبر", "نُوفَمْبَرَ"), ("تشرين الأول", "أكتوبر", "أُكْتُوبَرَ"),
    ("شباط", "فبراير", "فِبْرَايِرَ"), ("آذار", "مارس", "مَارِسَ"), ("نيسان", "أبريل", "أَبْرِيلَ"),
    ("أيار", "مايو", "مَايُو"), ("حزيران", "يونيو", "يُونْيُو"), ("تموز", "يوليو", "يُولْيُو"),
    ("آب", "أغسطس", "أَغُسْطُسَ"), ("أيلول", "سبتمبر", "سِبْتَمْبَرَ"),
]

def loose(word):
    """A regex for `word` with any vowel marks, as a whole word."""
    parts = []
    for ch in strip(word):
        if ch == " ": parts.append(r"\s+")
        elif ch in "اأإآ": parts.append("[اأإآ]" + H)
        else: parts.append(re.escape(ch) + H)
    return re.compile(rf"(?<![{LETTER}])" + "".join(parts) + rf"(?![{LETTER}])")

def months(text, vowelled):
    for lev, west, west_v in MONTHS:
        text = loose(lev).sub(west_v if vowelled else west, text)
    return text

def deep_months(o):
    """Every visible string of a line (anchors, captions, labels, board, documents) in the same month names."""
    if isinstance(o, str): return months(o, False)
    if isinstance(o, list): return [deep_months(v) for v in o]
    if isinstance(o, dict): return {k: (v if k in ("src", "wiki", "code", "prompt") else deep_months(v)) for k, v in o.items()}
    return o

def anchors(o):
    if isinstance(o, dict):
        for k, v in o.items():
            if k == "at" and isinstance(v, str): yield o
            else: yield from anchors(v)
    elif isinstance(o, list):
        for v in o: yield from anchors(v)

def review(src, dst, fix=None, speak=None, after=None):
    sys.stdout.reconfigure(encoding="utf-8")
    d = json.load(open(src, encoding="utf-8-sig"))
    L = d["lines"]
    for i, l in enumerate(L):
        l["say"] = months(l["say"], False)
        if l.get("speak"): l["speak"] = months(l["speak"], True)
        for k in list(l.keys()):
            if k not in ("say", "speak"): l[k] = deep_months(l[k])
    def find(key):
        """A line by its index, or by a piece of its text (vowels ignored) when indexes may shift."""
        if isinstance(key, int): return key
        hits = [j for j, l in enumerate(L) if bare(key) in bare(l["say"])]
        if len(hits) != 1: raise SystemExit(f"fix key matches {len(hits)} lines: {key}")
        return hits[0]
    for key, (say, sp) in (fix or {}).items():
        i = find(key); L[i]["say"], L[i]["speak"] = say, sp
    for key, sp in (speak or {}).items():
        L[find(key)]["speak"] = sp
    if after: after(d)
    bad = []
    for i, l in enumerate(L):
        for a in anchors({k: v for k, v in l.items() if k not in ("say", "speak")}):
            if bare(a["at"]) not in bare(l["say"]): bad.append((i, a["at"]))
    used = {s["src"][5:] for l in L for s in l["shots"] if (s.get("src") or "").startswith("draw:")}
    before = len(d.get("backdrops", []))
    d["backdrops"] = [b for b in d.get("backdrops", []) if b["id"] in used]
    left = [i for i, l in enumerate(L) if re.search(r"الجزء التالي|الجزء القادم|الحلقة القادمة|الحلقة المقبلة", bare(l["say"]))]
    print("anchors off:", bad)
    print("next-part phrases left:", left)
    print("no voice text:", [i for i, l in enumerate(L) if not l.get("speak")])
    print("backdrops", before, "->", len(d["backdrops"]))
    json.dump(d, open(dst, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    return d
