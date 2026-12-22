"""Makes ../src/art/music.bin: the quiet music at dawn, in a storm and at the end of a run. Written for this game;
the instruments are MuseScore General's (MIT, see CREDITS.md). The three share one melody: its first notes at dawn,
low and in the minor in the storm, and whole at the end.

    python3 art/music.py <MuseScore_General_Full.sf3> <a scratch folder>      (keeps .wav copies there to listen to)

Needs fluidsynth and ffmpeg, and pip's numpy, scipy, soundfile, mido and pedalboard. The sound set is Ubuntu's
package musescore-general-soundfont.
"""
import json, struct, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import mido, numpy as np, soundfile as sf
from pedalboard import Compressor
from scipy.ndimage import uniform_filter1d
from scipy.signal import butter, fftconvolve, sosfilt

SR=44100
FONT,WORK=sys.argv[1:3]
Path(WORK).mkdir(parents=True,exist_ok=True)

class T:
    """One instrument: notes in seconds (t, dur, pitch, vel), swell = [(t, 0..1)] loudness curve."""
    def __init__(s,name,bank,prog,notes,db,pan=0,wet=.35,swell=None,lp=None,hp=None,shift=0):
        s.__dict__.update(locals()); del s.__dict__['s']
def midi(t,path,rng):
    ev=[]
    for (a,d,p,v) in t.notes:
        a=max(0,a+rng.normal(0,.012)-t.shift); v=int(np.clip(v+rng.normal(0,3),1,127))
        ev+= [(a,1,mido.Message('note_on',note=p,velocity=v)),(a+d,0,mido.Message('note_off',note=p))]
    if t.swell:
        x,y=zip(*t.swell)
        for q in np.arange(0,max(x)+.1,.1): ev.append((q,-1,mido.Message('control_change',control=11,value=int(np.clip(127*np.interp(q,x,y),0,127)))))
    ev.sort(key=lambda e:(e[0],e[1]))
    m=mido.MidiFile(ticks_per_beat=1000); k=mido.MidiTrack(); m.tracks.append(k)
    k.append(mido.MetaMessage('set_tempo',tempo=1000000))
    k.append(mido.Message('control_change',control=0,value=t.bank)); k.append(mido.Message('program_change',program=t.prog))
    now=0
    for a,_,msg in ev:
        tk=round(a*1000); msg.time=tk-now; now=tk; k.append(msg)
    m.save(path)
def stem(a):
    t,cue,secs,seed=a; b=f'{WORK}/{cue}-{t.name}'
    midi(t,b+'.mid',np.random.default_rng(seed))
    subprocess.run(['fluidsynth','-ni','-q','-R','0','-C','0','-g','0.6','-r',str(SR),'-o','synth.midi-bank-select=gs','-F',b+'.wav',FONT,b+'.mid'],check=True,capture_output=True)
    x,_=sf.read(b+'.wav',always_2d=True); n=int(secs*SR); y=np.zeros((n,2)); y[:min(n,len(x))]=x[:n]
    for kind,f in (('low',t.lp),('high',t.hp)):
        if f: y=sosfilt(butter(1 if kind=='low' else 2,f,kind,fs=SR,output='sos'),y,axis=0)
    # Balance by ear is not possible here, so each part is set by its measured loudness where it plays.
    e=np.sqrt(np.maximum(uniform_filter1d((y**2).mean(1),SR),0)); lvl=np.percentile(e[e>e.max()*.1],80) if e.max()>0 else 1
    y*=10**(t.db/20)/lvl
    th=(t.pan+1)*np.pi/4; m=y.mean(1,keepdims=True); side=y-m
    return (m*np.array([np.cos(th),np.sin(th)])*1.414+side*.7), t.wet
def room(secs=5,rt=3.6,seed=5):
    r=np.random.default_rng(seed); n=int(secs*SR); t=np.arange(n)/SR; out=np.zeros((n,2))
    for lo,hi,k in ((120,400,1.1),(400,1200,1),(1200,3500,.72),(3500,8000,.4)):
        w=sosfilt(butter(2,(lo,hi),'band',fs=SR,output='sos'),r.normal(size=(n,2)),axis=0)
        out+=w*np.exp(-6.9*t/(rt*k))[:,None]*(1-np.exp(-t/.03))[:,None]
    out=np.vstack([np.zeros((int(.025*SR),2)),out]); return out/np.sqrt((out**2).sum(0)).mean()
def evenroom(rt):
    # A random room favours some notes by 6 dB or more; take the one that treats the notes of the key most alike.
    fr=np.array([440*2**((k-69+c/100)/12) for k in range(43,87) if k%12 in (0,1,2,4,5,6,7,9,10,11) for c in (-8,0,8)])
    best=(9e9,None)
    for seed in range(60):
        ir=room(rt=rt,seed=seed); N=2**18; H=np.abs(np.fft.rfft(ir,N,axis=0)); h=20*np.log10(H[np.round(fr*N/SR).astype(int)]+1e-9)
        h=h.max(1); bad=np.sort(h-np.median(h))[-12:].mean()
        if bad<best[0]: best=(bad,ir)
    return best[1]
def render(cue,tracks,secs,fade=5,rt=3.6):
    with ThreadPoolExecutor(2) as ex: st=list(ex.map(stem,[(t,cue,secs,i+1) for i,t in enumerate(tracks)]))
    dry=sum(s*(1-w*.5) for s,w in st); send=sum(s*w for s,w in st); ir=evenroom(rt)
    wet=np.stack([fftconvolve(send[:,c],ir[:,c])[:len(dry)] for c in (0,1)],1)
    y=dry+wet; n=int(fade*SR); y[-n:]*=(np.cos(np.linspace(0,np.pi,n))[:,None]+1)/2
    y=sosfilt(butter(2,32,'high',fs=SR,output='sos'),y,axis=0)
    # A phone's speaker can't use the deep end, so there's less of it.
    y-=.4*sosfilt(butter(1,150,'low',fs=SR,output='sos'),y,axis=0)
    y*=.7/np.abs(y).max()
    y=Compressor(threshold_db=-22,ratio=2.2,attack_ms=25,release_ms=450)(y.T.astype(np.float32),SR).T.astype(float)
    y*=.7/np.abs(y).max()
    return y

def dawn():
    s=10.5
    st=[(0,8,38,58),(0,8,45,55),(0,8,57,58),(.8,7.2,64,52),(3.7,4.3,66,56),(4,4,69,50)]
    pn=[(.7,2.5,69,48),(1.9,2.5,74,54),(3.1,2,76,50),(4.3,4.5,78,58)]
    hp=[(4.4+i*.3,3,p,40+i) for i,p in enumerate((50,57,62,66,69,74))]
    return render('dawn',[
      T('strings',0,49,st,-26,0,.45,[(0,.25),(2,.6),(4.8,1),(6.3,.6),(8,.08)],lp=4500,shift=.25),
      T('piano',8,0,pn,-23,-.1,.45,lp=2800),
      T('harp',0,46,hp,-32,.35,.5)],s,fade=2.5,rt=2.8)
def storm():
    s=28.5
    low=[(0,24,26,70),(0,24,38,60)]
    mid=[(1.5,7.5,45,60),(9,6,46,62),(15,9,45,64)]
    trem=[(4,5,64,45),(4,5,65,45),(12,8,64,56),(12,8,69,52),(12,8,70,50)]
    ce=[(2.5,1.8,45,64),(4.3,2.7,50,68),(7,1.9,52,66),(8.9,3.6,53,72),(12.5,1.6,55,74),(14.1,3.2,57,78),(17.3,1.8,53,70),(19.1,1.8,52,64),(20.9,3.6,50,58)]
    pn=[(1,7,26,50),(1,7,38,40),(9,6,34,54),(14,8,26,66),(14,8,38,56)]
    hn=[(10,4,50,52),(14,5.5,51,58)]
    tm=[(9,.3,38,26),(14,.3,38,40),(14.45,.3,38,33)]
    return render('storm',[
      T('bass',0,43,low,-28,.1,.35,[(0,.15),(3,.7),(8,.6),(15,1),(19,.6),(24,.05)],lp=900,shift=.1),
      T('lows',0,49,mid,-27,0,.5,[(1,.2),(5,.6),(9,.6),(15,1),(19,.55),(24,.04)],lp=2200,shift=.25),
      T('trem',0,44,trem,-32,.2,.65,[(3,.05),(7,.5),(9,.1),(11.5,.1),(15.5,1),(20,.05)],lp=3200),
      T('cello',0,42,ce,-22,-.2,.5,[(2,.45),(5,.75),(9,.85),(15,1),(18,.7),(21,.5),(24.5,.05)],lp=2600,shift=.08),
      T('piano',8,0,pn,-26,0,.65,lp=1200),
      T('horn',0,60,hn,-33,-.4,.85,[(10,.05),(15.5,1),(19.5,.05)],lp=900),
      T('timp',0,47,tm,-34,.3,.85,lp=700)],s,fade=3.5,rt=3.6)
def end():
    b=60/62; s=63; o=8   # two bars of piano alone, then the theme
    mel=[(0,1,69),(1,2,74),(3,1,76),(4,3,78),(7,1,76),(8,2,74),(10,2,71),(12,4,69),
         (16,1,69),(17,2,74),(19,1,76),(20,2,78),(22,2,81),(24,1,79),(25,1,78),(26,2,76),(28,4,76),
         (32,1,71),(33,2,74),(35,1,76),(36,3,78),(39,1,74),(40,2,76),(42,2,73),(44,7,74)]
    ch=[(38,57,66),(35,54,62),(31,50,59),(33,50,57),(38,57,66),(35,54,62),(40,55,59),(33,52,57),(31,50,59),(30,50,57),(40,55,59),(38,57,66)]
    def tm(x): # ease into the last bars
        x=x+o; return .6+(x*b if x<=48 else 48*b+(x-48)*b*1.16)
    pn=[]
    for i,(q,d,p) in enumerate(mel): pn.append((tm(q),(d+.6)*b,p,58 if q<16 else 66 if q<40 else 54))
    for bar in range(-2,12):
        r,f,t=ch[bar] if bar>=0 else ch[0]
        for k,p in enumerate((r,f,t,f+12 if f+12<69 else t)):
            if bar==11 and k: continue
            pn.append((tm(bar*4+k),(4-k+.4)*b,p,(46,36,38,34)[k]))
    pn+=[(tm(44),8,50,40),(tm(45),7,57,34),(tm(46),6,66,34),(tm(49),6,81,28),(tm(50.5),6,86,24)]
    ce=[(16,4,50),(20,2,54),(22,2,50),(24,3,55),(27,1,54),(28,2,50),(30,2,49),(32,3,47),(35,1,50),(36,3,57),(39,1,54),(40,2,55),(42,2,52),(44,7,50)]
    ce=[(tm(q),tm(q+d)-tm(q)+.05,p,66) for q,d,p in ce]
    sc=[(38,57,62,66),(35,54,62,66),(43,55,59,67),(45,57,62,64),(43,55,62,71),(42,57,62,69),(40,55,59,67),(38,57,62,66)]
    ss=[]
    for i,c in enumerate(sc):
        q=16+i*4
        for p in c:
            if i==3 and p==62: ss+=[(tm(q),tm(q+2)-tm(q)+.1,62,56),(tm(q+2),tm(q+4)-tm(q+2)+.1,61,56)]
            elif i==6: 
                if p==67: ss+=[(tm(q),tm(q+2)-tm(q)+.1,67,56),(tm(q+2),tm(q+4)-tm(q+2)+.1,64,56)]
                elif p==40: ss+=[(tm(q),tm(q+2)-tm(q)+.1,40,56),(tm(q+2),tm(q+4)-tm(q+2)+.1,45,56)]
                elif p==59: ss+=[(tm(q),tm(q+2)-tm(q)+.1,59,56),(tm(q+2),tm(q+4)-tm(q+2)+.1,61,56)]
                else: ss.append((tm(q),tm(q+4)-tm(q)+.1,p if p!=55 else 57,56)) if p!=55 else ss.extend([(tm(q),tm(q+2)-tm(q)+.1,55,56),(tm(q+2),tm(q+4)-tm(q+2)+.1,57,56)])
            else: ss.append((tm(q),(tm(q+4)-tm(q) if i<7 else 10)+.1,p,56))
    hi=[(tm(32),tm(36)-tm(32),74,50),(tm(36),tm(40)-tm(36),78,50),(tm(40),tm(42)-tm(40),79,48),(tm(42),tm(44)-tm(42),76,48),(tm(44),9,74,44)]
    e=tm(44)
    return render('end',[
      T('piano',8,0,pn,-20,-.05,.4,lp=3000),
      T('cello',0,42,ce,-25,-.3,.5,[(tm(15),.4),(tm(20),.75),(tm(28),.7),(tm(37),1),(tm(43),.7),(e+3,.4),(e+8,.05)],lp=3000,shift=.08),
      T('strings',0,49,ss,-27,.1,.6,[(tm(16),.15),(tm(24),.6),(tm(28),.55),(tm(37),1),(tm(43),.7),(e+4,.4),(e+10,.03)],lp=4200,shift=.25),
      T('high',0,49,hi,-34,.3,.8,[(tm(32),.2),(tm(37),1),(tm(43),.6),(e+8,.03)],lp=6000,shift=.25)],s)

if __name__=='__main__':
    heads,blobs=[],[]
    for name,cue in (('dawn',dawn),('storm',storm),('end',end)):
        y=cue(); sf.write(f'{WORK}/{name}.wav',y,SR)
        mp3=subprocess.run(['ffmpeg','-v','error','-i',f'{WORK}/{name}.wav','-c:a','libmp3lame','-b:a','96k','-map_metadata','-1','-write_xing','0','-id3v2_version','0','-f','mp3','-'],check=True,capture_output=True).stdout
        heads.append({'name':name,'bytes':len(mp3)}); blobs.append(mp3); print(name,round(len(y)/SR,1),'s',len(mp3)//1024,'KB')
    head=json.dumps(heads).encode()
    (Path(__file__).parent/'../src/art/music.bin').write_bytes(struct.pack('<I',len(head))+head+b''.join(blobs))
