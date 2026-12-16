#!/usr/bin/env python3
"""Inline the JS sources into one self-contained HTML file."""
import pathlib
root = pathlib.Path(__file__).parent
order = ['a_core.js', 'b_track.js', 'c_kit.js', 'd_vehicles.js', 'e_sim.js', 'f_scene.js', 'g_audio.js', 'solver_core.js', 'h_main.js']
js = '\n'.join((root / 'src' / f).read_text() for f in order)
html = (root / 'src' / 'index.template.html').read_text().replace('/*__GAME_JS__*/', js)
for name in ('inglenook.html', 'index.html'):  # index.html is what GitHub Pages serves
    (root / name).write_text(html)
print('wrote inglenook.html and index.html', len(html), 'bytes')
