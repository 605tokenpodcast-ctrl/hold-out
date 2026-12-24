"""Films the fire from gas.py from the front, crops it, makes it run round, and lays its frames on one picture (FILM in ../../src/fx.ts).

    python film.py <gas.npy> <out.webp> [frames] [gain]"""
import numpy as np, os, sys; from PIL import Image
F=np.load(sys.argv[1]); keep=int(sys.argv[3]) if len(sys.argv)>3 else 48; gain=float(sys.argv[4]) if len(sys.argv)>4 else 9.
n=F.shape[3]; dx=1.3/n; over=len(F)-keep; COLS,ROWS,CW,CH=8,keep//8,160,240; half=0.42; high=1.26
E=np.stack([(np.maximum(f.astype(np.float32)-0.1,0)**2.2).sum(1)*dx*gain for f in F])           # frames, up, across: light given off along each line of sight
# its last frames melt into the ones before its first, so it runs round without a jump
E=np.concatenate([E[k:k+1]*(k/over)+E[keep+k:keep+k+1]*(1-k/over) for k in range(over)]+[E[over:keep]])
x0=int(round((0.65-half)/dx)); z=min(int(round(high/dx)),E.shape[1]); E=E[:,:z,x0:n-x0]
S=np.zeros((ROWS*CH,COLS*CW),np.uint8)
yy=np.linspace(0,1,CH)[:,None]; xx=np.linspace(-1,1,CW)[None]; fade=np.clip((1-np.abs(xx))/0.12,0,1)*np.clip((1-yy)/0.1,0,1)
for k in range(keep):
    im=Image.fromarray(E[k][::-1].astype(np.float32)).resize((CW,CH),Image.LANCZOS); a=np.maximum(np.array(im)[::-1],0)*fade; a=np.sqrt(np.minimum(a/4,1))
    S[k//COLS*CH:(k//COLS+1)*CH,k%COLS*CW:(k%COLS+1)*CW]=(a[::-1]*255+.5).astype(np.uint8)
im=Image.fromarray(S); im.convert('RGB').save(sys.argv[2],'WEBP',quality=72,method=6)
print(S.shape,os.path.getsize(sys.argv[2])>>10,'KB')
