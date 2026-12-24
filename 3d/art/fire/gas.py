"""A camp fire worked out as real gas: hot air rising off burning logs, drawing cool air in and tearing into tongues.
Needs numpy, scipy and numba; about ten minutes on four cores. The game's fire is

    python gas.py 156 60 gas.npy "buoy=4.,cool=3.1,expand=1,conf=0.16,feed=5,burn=2,nu=0.5,bed=0.22,air=.26,seed=9"
    python film.py gas.npy ../../src/art/flame.webp 48 9"""
import numpy as np, sys, time, math; from numba import njit, prange; from scipy import fft
n=int(sys.argv[1]); keep=int(sys.argv[2]); out=sys.argv[3]; P=dict(cool=2.1,buoy=17.,conf=0.28,burn=2.2,expand=2.6,sub=3,seed=4); P.update(eval('dict(%s)'%(sys.argv[4] if len(sys.argv)>4 else '')))
W=1.3; dx=W/n; nx=ny=n; nz=int(n*1.6)//8*8; fps=24; sub=P['sub']; dt=1/fps/sub
@njit(parallel=True,fastmath=True)
def adv(q,u,v,w,k,o,lo,hi):
    X,Y,Z=q.shape
    for i in prange(X):
        for j in range(Y):
            for l in range(Z):
                x=min(max(i-u[i,j,l]*k,0),X-1.001); y=min(max(j-v[i,j,l]*k,0),Y-1.001); z=min(max(l-w[i,j,l]*k,0),Z-1.001)
                a=int(x);b=int(y);c=int(z);x-=a;y-=b;z-=c
                m=9e9;M=-9e9;s=0.
                for da in range(2):
                    for db in range(2):
                        for dc in range(2):
                            t=q[a+da,b+db,c+dc]; s+=t*(x if da else 1-x)*(y if db else 1-y)*(z if dc else 1-z); m=min(m,t);M=max(M,t)
                o[i,j,l]=s; lo[i,j,l]=m; hi[i,j,l]=M
@njit(parallel=True,fastmath=True)
def fix(q,f,bk,lo,hi,o):
    X,Y,Z=q.shape
    for i in prange(X):
        for j in range(Y):
            for l in range(Z): o[i,j,l]=min(max(f[i,j,l]+0.5*(q[i,j,l]-bk[i,j,l]),lo[i,j,l]),hi[i,j,l])
z3=lambda: np.zeros((nx,ny,nz),np.float32)
A,B,L,Hh,L2,H2=[z3() for _ in range(6)]
def carry(q,u,v,w):
    k=np.float32(dt/dx); adv(q,u,v,w,k,A,L,Hh); adv(A,u,v,w,-k,B,L2,H2); o=np.empty_like(q); fix(q,A,B,L,Hh,o); return o
# Pressure on a grid with open sides and top: sines across, and up a cosine that starts at the ground.
kx=(np.arange(1,nx+1)*np.pi/(nx+1)); lx=(2*np.cos(kx)-2)[:,None,None]; kz=((np.arange(nz)+0.5)*np.pi/nz); lz=(2*np.cos(kz)-2)[None,None,:]; lam=(lx+lx.transpose(1,0,2)+lz).astype(np.float32)
def solve(d): t=fft.dstn(d,type=1,axes=(0,1),workers=4); t=fft.dct(t,type=4,axis=2,workers=4); t/=lam; t=fft.idct(t,type=4,axis=2,workers=4); return fft.idstn(t,type=1,axes=(0,1),workers=4).astype(np.float32)
g=lambda q,a: np.gradient(q,axis=a).astype(np.float32)
x,y,z=np.meshgrid((np.arange(nx)+.5)*dx-W/2,(np.arange(ny)+.5)*dx-W/2,(np.arange(nz)+.5)*dx,indexing='ij'); pts=np.stack([x,y,z],-1).astype(np.float32)
def rod(a,b,r): a,b=np.array(a,np.float32),np.array(b,np.float32); d=b-a; t=np.clip(((pts-a)@d)/(d@d),0,1); return np.linalg.norm(pts-a-t[...,None]*d,axis=-1)-r
src=np.minimum(np.hypot(x,y)-P.get('bed',0.17),9); src=np.maximum(src,z-0.07); logs=np.full_like(src,9)
for i in range(5):
    a=i*2.2+0.4; l=0.36; logs=np.minimum(logs,rod((math.cos(a)*l,math.sin(a)*l,0.05),(math.cos(a+2.9)*l*0.35,math.sin(a+2.9)*l*0.35,0.13+i*0.03),0.035))
S=np.clip(1-np.minimum(src,logs)/(1.5*dx),0,1)*np.exp(-(np.hypot(x,y)/0.3)**4); solid=np.clip(0.5-logs/dx,0,1); r=np.random.default_rng(P['seed'])
from scipy.ndimage import zoom, gaussian_filter
nk=5; NO=[gaussian_filter(r.normal(size=(10,10,64)),(0.7,0.7,1.6)) for _ in range(1)][0]; NO/=NO.std()
def gust(t): # where the logs burn hard, wandering
    q=(t*5.)%60; a=int(q); f=q-a; s=NO[:,:,a]*(1-f)+NO[:,:,a+1]*f; return zoom(s,(nx/10,ny/10),order=1)[:nx,:ny,None]
AIR=[(lambda q:(q-q.mean((0,1),keepdims=True))/q.std())(gaussian_filter(r.normal(size=(7,7,9,40)),(0.6,0.6,0.6,1.2))) for _ in range(2)]
def air(c,t):
    q=(t*4)%38; a=int(q); f=q-a; s=AIR[c][...,a]*(1-f)+AIR[c][...,a+1]*f; return zoom(s,(nx/7,ny/7,nz/9),order=1)[:nx,:ny,:nz].astype(np.float32)
u,v,w,T,Y=[z3() for _ in range(5)]; F=[]; t0=time.time(); warm=int(1.6*fps)
edge=np.clip(np.minimum(np.minimum(nx/2-np.abs(np.arange(nx)-nx/2+.5),9e9)[:,None],np.minimum(ny/2-np.abs(np.arange(ny)-ny/2+.5),9e9)[None,:])/6,0,1)[:,:,None]*np.clip((nz-1-np.arange(nz))/8,0,1)[None,None,:]
edge=edge.astype(np.float32)
for f in range(warm+keep):
    for q in range(sub):
        t=(f*sub+q)*dt; G=np.clip(0.75+0.55*gust(t),0.05,2)
        add=(S*G*P.get('feed',14)*dt).astype(np.float32); Y=np.minimum(Y+add,1.3)                    # gas off the wood
        rate=np.minimum(Y,P['burn']*dt*(0.35+Y)); Y=Y-rate; T=T+rate*P.get('heat',2.4); T=np.maximum(T-dt*(P['cool']*T+0.9*T**2+0.08),0).astype(np.float32) # it burns, and glows its heat away
        w=w+dt*P['buoy']*T
        if q==0: ax,ay=[air(c,t)*np.clip((z-0.1)/0.5,0,1).astype(np.float32) for c in (0,1)]
        E=dt*4*np.exp(-T*3); u=u+E*(P.get('air',.4)*ax-u); v=v+E*(P.get('air',.4)*ay-v)
        ox=g(w,1)-g(v,2); oy=g(u,2)-g(w,0); oz=g(v,0)-g(u,1); m=np.sqrt(ox*ox+oy*oy+oz*oz); a,b,c=g(m,0),g(m,1),g(m,2); l=np.sqrt(a*a+b*b+c*c)+1e-5; a/=l;b/=l;c/=l; k=P['conf']*dt/dx*3*dx*dx/dx*np.minimum(1,T*3)
        k=P['conf']*dt/dx*np.minimum(1,T*4+0.1); u=u+k*(b*oz-c*oy); v=v+k*(c*ox-a*oz); w=w+k*(a*oy-b*ox)
        nu=P.get('nu',0.12)
        def soft(q): e=np.pad(q,1,mode='edge'); return q+nu*((e[2:,1:-1,1:-1]+e[:-2,1:-1,1:-1]+e[1:-1,2:,1:-1]+e[1:-1,:-2,1:-1]+e[1:-1,1:-1,2:]+e[1:-1,1:-1,:-2])/6-q)
        u,v,w=soft(u),soft(v),soft(w)
        hold=1-solid; u=(u*hold).astype(np.float32); v=(v*hold).astype(np.float32); w=(w*hold).astype(np.float32)
        # Speeds sit on the cells' faces, so what flows in flows out to the last bit.
        d=(u+v+w).copy(); d[1:]-=u[:-1]; d[:,1:]-=v[:,:-1]; d[:,:,1:]-=w[:,:,:-1]; d-=rate*P['expand']*dx/dt*0.33
        p=solve(d); u[:-1]-=p[1:]-p[:-1]; u[-1]+=p[-1]; v[:,:-1]-=p[:,1:]-p[:,:-1]; v[:,-1]+=p[:,-1]; w[:,:,:-1]-=p[:,:,1:]-p[:,:,:-1]; w[:,:,-1]+=2*p[:,:,-1]
        U,V,Q=u.copy(),v.copy(),w.copy(); U[1:]+=u[:-1]; V[:,1:]+=v[:,:-1]; Q[:,:,1:]+=w[:,:,:-1]; U*=.5; V*=.5; Q*=.5
        u,v,w,T,Y=[carry(h.astype(np.float32),U,V,Q) for h in (u,v,w,T,Y)]
    if f>=warm: F.append(np.maximum(T,0).astype(np.float16))
    if f%20==0: print(f,'T',round(float(T.max()),2),'w',round(float(w.max()),2),round(time.time()-t0,1),flush=True)
np.save(out,np.stack(F).transpose(0,3,2,1)); print(np.stack(F).shape)
