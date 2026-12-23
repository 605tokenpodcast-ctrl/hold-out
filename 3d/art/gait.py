"""How real people walk and run, for the survivor's legs, hips, back and arms.

Reads recordings from the Carnegie Mellon motion capture database (free for all uses, mocap.cs.cmu.edu), as FBX files from
https://archive.org/details/Huge_FBX_Mocap_Library, averages several goes into one even stride for a walk and a run, and writes
src/art/gait.json. Needs numpy.   python art/gait.py <folder of .fbx files>
"""
import json, os, re, sys
import numpy as np

KT=46186158000
def parse(f):
    s=open(f,encoding='latin1').read(); i=s.index('; Object connections'); par=dict(re.findall(r'Connect: "OO", "Model::([^"]+)", "Model::([^"]+)"',s[i:]))
    obj=s[:s.index('; Object connections')]; rest={}
    for m in re.finditer(r'\n\tModel: "Model::([^"]+)", "Limb" \{(.*?)\n\t\}',obj,re.S):
        b=m.group(2); g=lambda n:[float(x) for x in (re.search(r'"%s", "[^"]*", "[^"]*",([^\n]+)'%re.escape(n),b).group(1)).split(',')] if re.search(r'"%s"'%re.escape(n),b) else None
        if 'Lcl' in b: rest[m.group(1)]=(g('Lcl Translation'),g('Lcl Rotation'),g('PreRotation'),g('RotationActive'))
    tk=s[s.index('Takes:  {'):]; an={}
    for m in re.finditer(r'\n\t\tModel: "Model::([^"]+)" \{(.*?)\n\t\t\}',tk,re.S):
        t=m.group(2); d={}
        for ch in 'TR':
            q=t.find('Channel: "%s" {'%ch)
            if q<0: continue
            for ax in 'XYZ':
                a=t.index('Channel: "%s" {'%ax,q); e=t.find('Color:',a); n=t.find('Channel:',a+12); blk=t[a:n if n>0 else None]
                ks=re.findall(r'(-?\d+),(-?[\d.e+-]+),L',blk); df=float(re.search(r'Default: (\S+)',blk).group(1))
                d[ch+ax]=(np.array([[int(x),float(y)] for x,y in ks]) if ks else None,df)
        an[m.group(1)]=d
    return par,rest,an
def rot(e): # degrees Nx3 XYZ order -> Rz Ry Rx
    x,y,z=np.radians(e).T; cx,sx,cy,sy,cz,sz=np.cos(x),np.sin(x),np.cos(y),np.sin(y),np.cos(z),np.sin(z)
    return np.stack([np.stack([cy*cz,sx*sy*cz-cx*sz,cx*sy*cz+sx*sz],-1),np.stack([cy*sz,sx*sy*sz+cx*cz,cx*sy*sz-sx*cz],-1),np.stack([-sy,sx*cy,cx*cy],-1)],-2)
SKIP=re.compile('Thumb|Index|Mid|Ring|Pinky|Eye')
def world(f):
    par,rest,an=parse(f); N=max(len(v[0]) for d in an.values() for v in d.values() if v[0] is not None)
    get=lambda n,ch,k:np.stack([ (lambda c:(np.interp(np.arange(N),np.round(c[0][:,0]/KT*24),c[0][:,1]) if c and c[0] is not None else np.full(N,c[1] if c else rest[n][k][i])))(an.get(n,{}).get(ch+a)) for i,a in enumerate('XYZ')],-1)
    P,R={},{}
    def do(n):
        if n in P: return
        p=par.get(n); T=get(n,'T',0); E=get(n,'R',1)
        # angles from interp are already per frame
        r=rot(E)
        if p in rest: do(p); R[n]=R[p]@r; P[n]=P[p]+np.einsum('nij,nj->ni',R[p],T)
        else: R[n]=r; P[n]=T
    for n in rest:
        if not SKIP.search(n): do(n)
    return P,R
def euler_yxz(M): # M=Ry Rx Rz
    x=np.arcsin(np.clip(-M[...,1,2],-1,1)); y=np.arctan2(M[...,0,2],M[...,2,2]); z=np.arctan2(M[...,1,0],M[...,1,1]); return x,y,z
def curves(f):
    P,R=world(f); P0={n:P[n][0] for n in P}; R0={n:R[n][0] for n in R}; P={n:P[n][1:] for n in P}; R={n:R[n][1:] for n in R}
    L=np.linalg.norm(P0['lThigh']-P0['lShin'])+np.linalg.norm(P0['lShin']-P0['lFoot'])
    hip=(P['lThigh']+P['rThigh'])/2; N=len(hip); t=np.arange(N)
    cx,cz=np.polyfit(t,hip[:,0],1),np.polyfit(t,hip[:,2],1); fwd=np.array([cx[0],0,cz[0]]); v=np.linalg.norm(fwd); fwd/=v; up=np.array([0,1,0.]); right=np.cross(fwd,up)
    # mocap world -> game: rows
    W=np.stack([right,up,-fwd]); flip=np.diag([-1,1,-1.]) # rest faces +z, right side is -x
    g=lambda p:p@W.T
    c={}; H=g(hip); base=np.stack([np.polyval(np.polyfit(t,H[:,0],1),t),0*t,np.polyval(np.polyfit(t,H[:,2],1),t)],-1); d=(H-base)/L
    c['hx'],c['hy'],c['hz']=d.T
    rot=lambda n:np.einsum('ij,njk,kl->nil',W,R[n]@R0[n].T,flip)   # rest(game frame)->now(game frame)
    for k,n in dict(pel='hip',abd='abdomen',che='chest',hed='head').items(): c[k+'p'],c[k+'y'],c[k+'r']=[np.unwrap(a) for a in euler_yxz(rot(n))]
    C=rot('chest')
    for s,S in (('l','L'),('r','R')):
        a=g(P[s+'Foot']-P[s+'Thigh'])/L; c['f'+S+'z']=a[:,2]; c['f'+S+'x']=a[:,0]; c['f'+S+'y']=(g(P[s+'Foot'])[:,1])/L
        c['f'+S+'p'],c['f'+S+'a'],_=[np.unwrap(q) for q in euler_yxz(rot(s+'Foot'))]
        c['f'+S+'wz']=g(P[s+'Foot'])[:,2]/L
        u=g(P[s+'ForeArm']-P[s+'Shldr']); u/=np.linalg.norm(u,axis=1)[:,None]; w=g(P[s+'Hand']-P[s+'ForeArm']); w/=np.linalg.norm(w,axis=1)[:,None]
        u=np.einsum('nji,nj->ni',C,u); w=np.einsum('nji,nj->ni',C,w); sg=1 if S=='R' else -1
        A=np.arcsin(np.clip(-u[:,2],-1,1)); o=np.arctan2(u[:,0],-u[:,1]); co,so=np.cos(-o),np.sin(-o); x=co*w[:,0]-so*w[:,1]; y=so*w[:,0]+co*w[:,1]; z=w[:,2]
        ca,sa=np.cos(-A),np.sin(-A); y,z=ca*y-sa*z,sa*y+ca*z
        c['a'+S+'s']=A; c['a'+S+'o']=o*sg; c['a'+S+'e']=np.arccos(np.clip(-y,-1,1)); c['a'+S+'i']=np.arctan2(-x,-z)*sg
    return c,v*24/L,L
def period(c): # best stride length in frames, by legs repeating
    K=np.stack([c['fLz'],c['fRz'],c['fLp']*.3,c['fRp']*.3,c['aLs']*.3,c['aRs']*.3],-1); N=len(K); best=(9,0)
    for T in np.arange(11,40,.1):
        if N-T<5: break
        i=np.arange(0,int(N-T)-0); q=np.stack([np.interp(i+T,np.arange(N),K[:,k]) for k in range(K.shape[1])],-1); e=np.sqrt(((q-K[i])**2).mean()); best=min(best,(e+T*2e-5,T))
    return best
S={'walk':['07_01','07_02','07_06','07_07','07_09','08_01','08_02','08_03'],'run':['09_01','09_02','09_03','09_05','09_06','09_07','09_08','09_11']}
K=5; G=np.arange(0,1,1/96)
def basis(ph): return np.stack([np.ones_like(ph)]+[f(2*np.pi*k*ph) for k in range(1,K+1) for f in (np.cos,np.sin)],-1)

def fit(names):
    acc=[];vs=[];Ts=[]
    for n in names:
        c,v,L=curves(f'{sys.argv[1]}/{n}.fbx'); e,T=period(c); N=len(c['hx']); t=np.arange(N)/T
        # drift out of sway & the like: straight line removed already
        r={}
        for k,a in c.items():
            if k.endswith('wz'): a=a+ v/24*np.arange(N)
            co,*_=np.linalg.lstsq(basis(t),a,rcond=None); r[k]=co
        d=r['fLz']-r['fRz']; ph0=np.arctan2(d[2],d[1])/(2*np.pi) # phase of the fundamental
        g=G+ph0; acc.append({k:basis(g)@co for k,co in r.items()}); vs.append(v*.85);Ts.append(T/24)
    m={k:np.mean([a[k] for a in acc],0) for k in acc[0]}; sd={k:np.mean(np.std([a[k]-a[k].mean() for a in acc],0)) for k in acc[0]}
    # even out left and right: what the right does, the left does half a stride later
    h=lambda a:np.roll(a,48); s={}
    for k in ('hy','hz','pelp','abdp','chep','hedp'): s[k]=(m[k]+h(m[k]))/2
    for k in ('hx','pely','pelr','abdy','abdr','chey','cher','hedy','hedr'): s[k]=(m[k]-h(m[k]))/2
    for a in ('fLz','fLy','fLp','fLwz','aLs','aLo','aLe','aLi','fLx','fLa'):
        b=a.replace('L','R'); sg=-1 if a in('fLx','fLa') else 1; s[a.replace('L','')]=(m[a]+sg*h(m[b]))/2
    return s,np.mean(vs),np.mean(Ts),sd

if __name__ == '__main__':
    out = {}
    for g, names in S.items():
        s, v, T, _ = fit(names)
        i0, i1 = (44, 104) if g == 'walk' else (48, 81)  # the left foot lands, and leaves the ground (96ths of a stride)
        roll = lambda a, n=24: [round(float(x), 4) for x in np.roll(a, -i0)[::96 // n]]
        body = dict(hipX=roll(s['hx']), hipY=roll(s['hy'] - s['hy'].mean()), hipYaw=roll(s['pely']), hipRoll=roll(s['pelr']), hipPitch=roll(s['pelp'] - s['pelp'].mean()),
                    lean=roll(-s['chep']), twist=roll(s['chey']), roll=roll(s['cher']), swing=roll(s['as']), out=roll(s['ao']), elbow=roll(s['ae']), turnIn=roll(s['ai']))
        # The foot, off its ball (which stays put as the heel comes up), over the length of the leg.
        mid = np.arange(i0 + 8, i0 + 20) % 96; heel = -(s['fp'] - s['fp'][mid].mean()); y0 = s['fy'][mid].mean(); up = np.maximum(heel, 0); tz, ty = -0.155, -0.10
        Z = s['fz'] + ty * np.sin(-up) + tz * np.cos(up) - tz; Y = s['fy'] - y0 + ty * np.cos(up) - tz * np.sin(-up) - ty
        at = lambda a, lo, hi, n: np.interp(np.linspace(lo, hi, n), np.arange(192), np.tile(a, 2))
        z, y, q = at(Z, i1, i0 + 96, 17), at(Y, i1, i0 + 96, 17), np.linspace(0, 1, 17)
        r = lambda a: [round(float(x), 4) for x in a]
        out[g] = dict(speed=round(v, 2), stride=round(T, 3), down=round((i1 - i0) / 96, 3), **body, heelDown=r(at(heel, i0, i1, 9)), heelUp=r(at(heel, i1, i0 + 96, 17)),
                      swingZ=r(z - (z[0] + (z[-1] - z[0]) * q)), swingY=r(np.maximum(0, y - (y[0] + (y[-1] - y[0]) * q))))
    here = os.path.dirname(os.path.abspath(__file__))
    open(os.path.join(here, '../src/art/gait.json'), 'w').write('{\n' + ',\n'.join(f'"{g}": {json.dumps(d, separators=(",", ":"))}' for g, d in out.items()) + '\n}\n')
