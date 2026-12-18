#!/usr/bin/env python3
"""Build content/*.json from LESSONS.md (structure) + content-src/*.txt (lesson text).

Usage:  python tools/build_content.py
Run from the repo root. Fails loudly when a ready lesson is missing or malformed.

content-src format (one or more lessons per file):

    err: code | Nhãn tiếng Việt            # error type, any file
    @lesson P1-01a
    title: Động từ to be: khẳng định       # optional, defaults to LESSONS.md title
    formula: I + am | He/She/It + is       # optional; use \\n for a new line
    theory:
    Markdown lines (paragraphs, - lists, **bold**) until the next key line.
    ex: English sentence | Nghĩa tiếng Việt
    q: Stem ___ . | opt A | *opt B | opt C | Giải thích | error_code
    q: Stem ___ . | =answer / other accepted | Giải thích | error_code
    q[P1-01]: ...                          # placement test: tag the topic
    a: ...                                  # same as q, goes to the alternate set
    write: Đề bài tự viết
    v: word | nghĩa | example sentence
"""
import json, re, sys, hashlib, pathlib, datetime, random

ROOT = pathlib.Path(__file__).resolve().parent.parent
READY_PHASES = {'P0', 'P1', 'P2'}
UNLOCK = {'P2': 'P1-12c', 'P3': 'P2-11c', 'P4': 'P3-11c'}
MIN_QUIZ = {'lesson': 8, 'test': 25, 'placement': 15}
MIN_ALT = {'lesson': 5, 'test': 0, 'placement': 0}

def fail(msg):
    print('ERROR:', msg); sys.exit(1)

def parse_structure():
    text = (ROOT / 'LESSONS.md').read_text(encoding='utf-8')
    phases, ph, tp = [], None, None
    for line in text.splitlines():
        m = re.match(r'^## (P\d)\. (.+?)(?: \(\d+ bài\))?$', line)
        if m:
            ph = {'id': m.group(1), 'title': m.group(2), 'ready': m.group(1) in READY_PHASES,
                  'unlockAfter': UNLOCK.get(m.group(1)), 'topics': []}
            phases.append(ph); tp = None
            if ph['id'] == 'P0':
                tp = {'id': 'P0-00', 'title': 'Kiểm tra đầu vào', 'lessons': []}; ph['topics'].append(tp)
            continue
        m = re.match(r'^### (P\d-\d\d) (.+?) \(\d+\)$', line)
        if m and ph:
            tp = {'id': m.group(1), 'title': m.group(2), 'lessons': []}; ph['topics'].append(tp); continue
        m = re.match(r'^- \[ \] `(P\d-\d\d[a-z]?)` (.+)$', line)
        if m and tp:
            lid, rest = m.group(1), m.group(2)
            ltype = 'placement' if lid == 'P0-00' else ('test' if 'Kiểm tra cuối' in rest else 'lesson')
            title = re.sub(r'\*\*', '', rest)
            title = re.split(r'(?<=\.) \*', title)[0]          # drop italic example
            title = re.sub(r'[:.]\s*$', '', title.split(': 30 câu')[0].split('. Cần')[0]).strip()
            if ltype == 'placement': title = 'Bài kiểm tra đầu vào'
            tp['lessons'].append({'id': lid, 'title': title, 'type': ltype})
    return phases

def parse_q(body, topic=None):
    parts = [p.strip() for p in body.split(' | ')]
    if len(parts) < 4: fail('question needs stem | options | explain | error: ' + body)
    stem, explain, err = parts[0], parts[-2], parts[-1]
    opts = parts[1:-2]
    q = {'question': stem, 'explain_vi': explain, 'errorType': err}
    if len(opts) == 1 and opts[0].startswith('='):
        q['kind'] = 'fill_blank'
        q['answers'] = [a.strip() for a in opts[0][1:].split(' / ') if a.strip()]
    else:
        q['kind'] = 'single_choice'
        ans = [i for i, o in enumerate(opts) if o.startswith('*')]
        if len(ans) != 1: fail('need exactly one *answer: ' + body)
        q['options'] = [o.lstrip('*').strip() for o in opts]
        q['answer'] = ans[0]
        if len(q['options']) < 2: fail('need >= 2 options: ' + body)
        if len(set(q['options'])) != len(q['options']): fail('duplicate options: ' + body)
    if topic: q['topic'] = topic
    return q

KEYS = ('title:', 'formula:', 'theory:', 'ex:', 'q:', 'q[', 'a:', 'write:', 'v:', '@lesson', 'err:', 'type:')

def parse_sources():
    lessons, errs = {}, {}
    for f in sorted((ROOT / 'content-src').glob('*.txt')):
        cur, in_theory = None, False
        for raw in f.read_text(encoding='utf-8').splitlines():
            line = raw.rstrip()
            s = line.strip()
            if s.startswith('#') and not in_theory: continue
            is_key = s.startswith(KEYS)
            if in_theory and not is_key:
                cur['theory'].append(line.strip()); continue
            in_theory = False
            if not s: continue
            if s.startswith('err:'):
                code, label = [x.strip() for x in s[4:].split('|', 1)]; errs[code] = label; continue
            if s.startswith('@lesson'):
                lid = s.split()[1]
                if lid in lessons: fail(f'duplicate lesson {lid} in {f.name}')
                cur = lessons[lid] = {'id': lid, 'theory': [], 'examples': [], 'quiz': [], 'quiz_alt': [], 'vocab': [], 'src': f.name}
                continue
            if cur is None: fail(f'{f.name}: content before @lesson: {s}')
            if s.startswith('title:'): cur['title'] = s[6:].strip()
            elif s.startswith('formula:'): cur['formula'] = s[8:].strip().replace('\\n', '\n')
            elif s.startswith('theory:'):
                in_theory = True
                if s[7:].strip(): cur['theory'].append(s[7:].strip())
            elif s.startswith('ex:'):
                en, vi = [x.strip() for x in s[3:].split(' | ', 1)]; cur['examples'].append({'en': en, 'vi': vi})
            elif s.startswith('q['):
                m = re.match(r'q\[(P\d-\d\d)\]:\s*(.+)$', s); cur['quiz'].append(parse_q(m.group(2), m.group(1)))
            elif s.startswith('q:'): cur['quiz'].append(parse_q(s[2:].strip()))
            elif s.startswith('a:'): cur['quiz_alt'].append(parse_q(s[2:].strip()))
            elif s.startswith('write:'): cur['writing_prompt_vi'] = s[6:].strip()
            elif s.startswith('v:'):
                p = [x.strip() for x in s[2:].split(' | ')]
                cur['vocab'].append({'en': p[0], 'vi': p[1], 'example': p[2] if len(p) > 2 else ''})
            else: fail(f'{f.name}: unknown line: {s}')
    # Detailed theory: content-src/theory-*.md, blocks separated by lines "=== <lesson id>".
    # A block replaces the short "theory:" text of that lesson.
    for f in sorted((ROOT / 'content-src').glob('theory-*.md')):
        cur_id, buf = None, []
        def flush():
            if cur_id:
                if cur_id not in lessons: fail(f'{f.name}: theory for unknown lesson {cur_id}')
                lessons[cur_id]['theory'] = [l.rstrip() for l in buf]
                lessons[cur_id]['theory_detailed'] = True
        for line in f.read_text(encoding='utf-8').splitlines():
            m = re.match(r'^=== (P\d-\d\d[a-z]?)\s*$', line)
            if m:
                flush(); cur_id, buf = m.group(1), []
            elif cur_id:
                buf.append(line)
        flush()
    return lessons, errs

def main():
    phases = parse_structure()
    src, errs = parse_sources()
    out_dir = ROOT / 'content'
    out_dir.mkdir(exist_ok=True)
    for old in out_dir.glob('*.json'): old.unlink()
    total, written, problems = 0, 0, []
    for ph in phases:
        for tp in ph['topics']:
            for l in tp['lessons']:
                total += 1
                if not ph['ready']: continue
                s = src.get(l['id'])
                if not s: problems.append(f"missing content for {l['id']}"); continue
                t = l['type']
                for key, arr in (('quiz', s['quiz']), ('quiz_alt', s['quiz_alt'])):
                    for i, q in enumerate(arr, 1):
                        q['id'] = f"{l['id']}-{'q' if key == 'quiz' else 'a'}{i}"
                        if q['kind'] == 'single_choice':
                            # deterministic shuffle so the right answer is not always in the same slot
                            right = q['options'][q['answer']]
                            rnd = random.Random(q['id'])
                            rnd.shuffle(q['options'])
                            q['answer'] = q['options'].index(right)
                        if q['errorType'] not in errs: problems.append(f"{q['id']}: unknown error type {q['errorType']}")
                if len(s['quiz']) < MIN_QUIZ[t]: problems.append(f"{l['id']}: only {len(s['quiz'])} quiz questions")
                if len(s['quiz_alt']) < MIN_ALT[t]: problems.append(f"{l['id']}: only {len(s['quiz_alt'])} alt questions")
                if t == 'lesson' and (not s['theory'] or len(s['examples']) < 3 or len(s['vocab']) < 3):
                    problems.append(f"{l['id']}: theory/examples/vocab too thin")
                if s.get('title'): l['title'] = s['title']
                doc = {'id': l['id'], 'phase': ph['id'], 'topic': tp['id'], 'title': l['title'], 'type': t,
                       'theory_md': '\n'.join(s['theory']), 'formula': s.get('formula', ''),
                       'examples': s['examples'], 'quiz': s['quiz'], 'quiz_alt': s['quiz_alt'],
                       'writing_prompt_vi': s.get('writing_prompt_vi', ''), 'vocab': s['vocab']}
                (out_dir / f"{l['id']}.json").write_text(json.dumps(doc, ensure_ascii=False, indent=1), encoding='utf-8')
                written += 1
    extra = set(src) - {l['id'] for ph in phases for tp in ph['topics'] for l in tp['lessons']}
    if extra: problems.append('content for unknown lessons: ' + ', '.join(sorted(extra)))
    shell = [ROOT / n for n in ('index.html', 'app.js', 'style.css', 'manifest.json')]
    digest = hashlib.sha1(b''.join(p.read_bytes() for p in sorted(out_dir.glob('*.json')) + shell)).hexdigest()[:8]
    version = datetime.date.today().isoformat() + '-' + digest
    index = {'version': version, 'totalLessons': total, 'errorTypes': errs, 'phases': phases}
    (out_dir / 'index.json').write_text(json.dumps(index, ensure_ascii=False, indent=1), encoding='utf-8')
    sw = ROOT / 'sw.js'
    sw.write_text(re.sub(r"const VERSION = '[^']*';", f"const VERSION = '{version}';", sw.read_text(encoding='utf-8')), encoding='utf-8')
    thin = sorted(k for k, v in src.items() if not v.get('theory_detailed') and v.get('theory'))
    print(f'lessons in roadmap: {total} · written: {written} · version {version}')
    if thin: print('lessons without detailed theory:', len(thin))
    if problems:
        print('\n'.join('PROBLEM: ' + p for p in problems)); sys.exit(2)

if __name__ == '__main__':
    main()
