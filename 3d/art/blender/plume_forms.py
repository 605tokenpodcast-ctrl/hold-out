"""How each bird's plumage is drawn by plume.py. `dots`: how many of the picture's 2048 dots go to a millimetre; `close`: how near one feather lies to the next, of its length;
`barbs`: how many on each side of a shaft; `loose`: how far they come apart at their ends;
`whole`: the kinds that hold together right to the rim, as the boldly barred ones on a grouse's breast do;
`bold`: how strongly the pattern stands out. The loon has none: the checks on its back are clean-edged, and bird2.py draws them so."""
DOTS = dict(owl=1.85, grouse=2.85, jay=4.93); OWN = dict(owl=dict(loose=0.6, bold=1.9), jay=dict(barbs=48, loose=1.6), grouse=dict(barbs=44, loose=0.3, whole=('banded',)))
def plumage_of(name): return {**dict(dots=DOTS[name], even=60, deep=0.1, fine=0.06, lean=0.6, close=0.17, barbs=64, loose=1.0, whole=(), bold=1.0), **OWN.get(name, {})}
