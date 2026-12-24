"""Breytir götum í þjappaða textaskrá fyrir Family 360. (c) OpenStreetMap contributors, ODbL.

Lína: reitur|hámarkshraði (0 = óþekktur)|flokkur|nafn|lat,lng,dlat,dlng,... í 1e-5 gráðum.
Reitur er floor(lat*50)_floor(lng*25), um 2 km á kant. Gata sem fer um fleiri reiti er skráð í hverjum þeirra."""
import collections, gzip, json, math, sys

KLASS = {'motorway': 5, 'trunk': 5, 'primary': 4, 'secondary': 4, 'tertiary': 3, 'unclassified': 2, 'residential': 2, 'living_street': 2, 'service': 1}


def limit(tags):
    v = (tags.get('maxspeed') or '').strip()
    if v.isdigit() and 5 <= int(v) <= 90:
        return int(v)
    return {'IS:urban': 50, 'IS:rural': 90}.get(v, 0)


def cells(pts):
    out = set()
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        n = max(1, int(max(abs(y1 - y0) / .002, abs(x1 - x0) / .004)) + 1)
        for i in range(n + 1):
            out.add((math.floor((y0 + (y1 - y0) * i / n) * 50), math.floor((x0 + (x1 - x0) * i / n) * 25)))
    return out


rows, stat, km = [], collections.Counter(), collections.Counter()
for line in open(sys.argv[1], encoding='utf-8'):
    f = json.loads(line)
    t, g = f['properties'], f['geometry']['coordinates']
    kind = t.get('highway', '').replace('_link', '')
    if kind not in KLASS or t.get('service') in ('driveway', 'parking_aisle') or t.get('area') == 'yes':
        continue
    lim, name = limit(t), (t.get('name') or t.get('ref') or '').replace('|', ' ').replace('\n', ' ')
    stat[kind, bool(lim)] += 1
    for a in range(0, max(1, len(g) - 1), 40):
        part = g[a:a + 41]
        if len(part) < 2:
            continue
        ints = [(round(y * 1e5), round(x * 1e5)) for x, y in part]
        flat = [*ints[0]] + [v for p, q in zip(ints, ints[1:]) for v in (q[0] - p[0], q[1] - p[1])]
        km[kind, bool(lim)] += sum(math.hypot((q[0] - p[0]) * 1.113, (q[1] - p[1]) * .486) for p, q in zip(ints, ints[1:])) / 1000
        for c in cells(part):
            rows.append(f"{c[0]}_{c[1]}|{lim}|{KLASS[kind]}|{name}|{','.join(map(str, flat))}")
if len(rows) < 10000:
    sys.exit(f'Of fáar götur ({len(rows)}), skrifa ekki')
rows.sort()
with open(sys.argv[2], 'wb') as raw, gzip.GzipFile(filename='', fileobj=raw, mode='wb', mtime=0) as z:
    z.write(('\n'.join(rows) + '\n').encode())
print(len(rows), 'línur')
for k in KLASS:
    a, b = km[k, True], km[k, False]
    print(f'{k:14} {a:8.0f} km með hámarkshraða, {b:8.0f} km án')
