#!/usr/bin/env python3
"""The films as they are given away: a title card (role, job, version, date), the film at 30 frames a second, and its last picture held for two seconds.
python3 finish.py <folder with the films> <out> "January 1, 2027"      needs Pillow and ffmpeg"""
import json, pathlib, re, subprocess, sys, tempfile, textwrap
from PIL import Image, ImageDraw, ImageFont

HERE = pathlib.Path(__file__).resolve().parent
APP = HERE.parent.parent
films, out, day = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]), sys.argv[3]
W, H = 886, 1926
version = json.loads((APP / 'app.json').read_text())['expo']['version']
titles = re.findall(r"^  (\w+): \{ title: '([^']+)'", (HERE / 'jobs.mjs').read_text(), re.M)
font = lambda size, weight='ExtraBold': ImageFont.truetype(str(APP / f'assets/fonts/PlusJakartaSans-{weight}.ttf'), size)
out.mkdir(parents=True, exist_ok=True)
for n, (role, title) in enumerate(titles, 1):
    film = films / f'{role}.mp4'
    if not film.exists():
        print('no film of', role); continue
    card = Image.new('RGB', (W, H), '#0b0b0b'); d = ImageDraw.Draw(card)
    d.text((70, 560), 'AdRunners', font=font(54), fill='#2f95dc')
    d.text((70, 660), role.capitalize(), font=font(100), fill='white')
    d.multiline_text((70, 820), '\n'.join(textwrap.wrap(title, 22)), font=font(58, 'Bold'), fill='white', spacing=16)
    d.multiline_text((70, 1120), f'iPhone app, version {version}\n{day}\nMade-up people and amounts', font=font(36, 'Bold'), fill='#a9b0b7', spacing=14)
    with tempfile.NamedTemporaryFile(suffix='.png') as png:
        card.save(png.name)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-loop', '1', '-t', '2.5', '-r', '30', '-i', png.name, '-i', str(film), '-filter_complex',
            f'[0]format=yuv420p,setsar=1[a];[1]fps=30,scale={W}:{H},setsar=1,format=yuv420p,tpad=stop_mode=clone:stop_duration=2[b];[a][b]concat=n=2:v=1',
            '-c:v', 'libx264', '-crf', '21', '-preset', 'slow', '-movflags', '+faststart', str(out / f'{n}-{role}.mp4')], check=True)
