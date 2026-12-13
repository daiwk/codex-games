"""Record 900 game frames and their mix with Godot Movie Maker, then encode H.264/AAC."""
from build import root, executable, godot, run
from tempfile import TemporaryDirectory
import sys

if __name__ == '__main__':
    ff = executable('FFMPEG',['ffmpeg',root.parent/'ChangbanFilm/cache/ffmpeg',
                              root.parent/'AgeOfSteelV3/tools/ffmpeg'])
    output = root/'media'
    output.mkdir(exist_ok=True)
    grove = '--grove' in sys.argv
    boss = '--boss' in sys.argv
    video = output/('Duel.mp4' if boss else ('Bamboo.mp4' if grove else 'InkWanderer.mp4'))
    run(godot(),'--headless','--import')
    with TemporaryDirectory(prefix='InkWanderer-') as d:
        raw = d+'/take.avi'
        override = root/'override.cfg'
        if override.exists():
            raise SystemExit('A custom override.cfg is already active. Recording stopped to preserve it.')
        try:
            override.write_text('[display]\nwindow/size/window_width_override=1920\n'
                                'window/size/window_height_override=1080\nwindow/size/borderless=true\n')
            run(godot(),'--disable-vsync','--fixed-fps','60','--write-movie',raw,'--quit-after','900',
                '--','--demo','--audit',*(['--grove'] if grove else []),*(['--boss'] if boss else []))
        finally:
            override.unlink(missing_ok=True)
        run(ff,'-y','-loglevel','error','-i',raw,'-vf','scale=in_range=full:out_range=tv,format=yuv420p',
            '-c:v','libx264','-crf','22','-preset','fast','-c:a','aac','-b:a','192k',
            '-af','afade=t=in:st=0:d=0.13,afade=t=out:st=14.28:d=0.49','-t','15',
            '-movflags','+faststart',video)
    print(video)
