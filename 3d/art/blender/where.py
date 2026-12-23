"""Where the half-made pieces go (set WORK to change it), and the way to ../figure.py and ../beasts.py, whose joints and solids are used here."""
import os, sys
WORK = os.environ.get('WORK', '/tmp/hold-out-models')
for d in ('tex', 'glb'): os.makedirs(f'{WORK}/{d}', exist_ok=True)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
