"""The survivor's head as a real one: "Infinite, 3D Head Scan by Lee Perry-Smith" (www.ir-ltd.net), CC BY 3.0, laid on the head face.py and models.mjs made.
Its skin, pores, brows and lips go into our pictures (face, face_n and, with a shaved jaw for the medics, face_shaven), and its shape into ours by about half (never by the eyes, the hat or the collar), so the
expressions, the beard and the hat go on as before and he's nobody in particular. The beard, the hair and the lines of age are still our own.

    python art/scanface.py <folder with LeePerrySmith.glb, Map-COL.jpg and Infinite-Level_02_Disp_NoSmoothUV-4096.jpg>

Those are in github.com/mrdoob/three.js, examples/models/gltf/LeePerrySmith. Needs numpy, scipy, pillow and numba. Run it once, after bulk.py: it marks
survivor.bin and won't do it twice. To do it over: git checkout 7ccc948 -- src/art/face.webp src/art/face_n.webp src/art/survivor.bin"""
import json, os, struct, sys
import numpy as np, numba as nb
from PIL import Image
from scipy.interpolate import RBFInterpolator
from scipy.ndimage import distance_transform_edt as edt, gaussian_filter as gf
from scipy.spatial import cKDTree
A=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../src/art/'); S=sys.argv[1].rstrip('/')+'/'; T=1536
pad=lambda k:k+3&~3
def groups(path=A+'survivor.bin'):
    b=open(path,'rb').read(); n=struct.unpack('<I',b[:4])[0]; h=json.loads(b[4:4+n]); at=4+n; out={}
    for g in h['groups']:
        c=g['corners']; o=dict(meta=g,at=at); f=lambda k,t:np.frombuffer(b,t,k,at)
        o['p']=f(c*3,'<i2').reshape(-1,3)/32767*g['size']; at+=pad(c*6)
        o['uvraw']=f(c*2,'<u2').reshape(-1,2); o['uv']=o['uvraw']/65535*(g['uv'][1]-g['uv'][0])+g['uv'][0]; at+=pad(c*4)
        o['n']=f(c*3,'i1').reshape(-1,3)/127; o['nat']=at; at+=pad(c*3)
        for k in (['bright'] if g['bright'] else [])+(['tone'] if g['tone'] else [])+['stain%d'%i for i in range(g.get('stains',0))]: o[k]=f(c*3,'u1').reshape(-1,3); o[k+'_at']=at; at+=pad(c*3)
        if g['bones']: o['j']=f(c*4,'u1').reshape(-1,4); at+=pad(c*4); o['w']=f(c*4,'u1').reshape(-1,4); at+=pad(c*4)
        o['runs']=[]
        for p in g['parts']:
            r=[]
            for k in p['runs']: r.append(np.frombuffer(b,'<u2',k,at).reshape(-1,3)); at+=pad(k*2)
            o['runs'].append(r)
        o['m']={}
        for m in g.get('morphs',[]):
            i=np.frombuffer(b,'<u2',m['corners'],at); at+=pad(m['corners']*2); dat=at; d=np.frombuffer(b,'<i2',m['corners']*3,at).reshape(-1,3)/32767*m['size']; at+=pad(m['corners']*6)
            q=dict(i=i,d=d,at=dat)
            if g.get('turns'): q['tat']=at; q['t']=np.frombuffer(b,'i1',m['corners']*3,at).reshape(-1,3)/127*2; at+=pad(m['corners']*3)
            o['m'][m['name']]=q
        out[g['name']]=o
    assert at==len(b); return b,h,out
def scan():
    d=open(S+'LeePerrySmith.glb','rb').read(); n=struct.unpack('<I',d[12:16])[0]; g=json.loads(d[20:20+n]); body=d[28+n:]
    def acc(i):
        a=g['accessors'][i]; v=g['bufferViews'][a['bufferView']]; t={5126:'<f4',5123:'<u2',5125:'<u4'}[a['componentType']]; k={'VEC3':3,'VEC2':2,'SCALAR':1}[a['type']]; assert not v.get('byteStride') or v['byteStride']==np.dtype(t).itemsize*k
        return np.frombuffer(body,t,a['count']*k,v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,k)
    p=g['meshes'][0]['primitives'][0]; q=p['attributes']; P=acc(q['POSITION']).astype(float); UV=acc(q['TEXCOORD_0']).astype(float); N=acc(q['NORMAL']).astype(float); F=acc(p['indices']).reshape(-1,3).astype(int)
    return P,np.stack([UV[:,0],1-UV[:,1]],1),N,F
@nb.njit(cache=True)
def rast(xy,z,F,W,H):
    zb=np.full((H,W),1e30); tid=np.full((H,W),-1); bar=np.zeros((H,W,3))
    for t in range(len(F)):
        a,b,c=F[t]; ax,ay=xy[a]; bx,by=xy[b]; cx,cy=xy[c]; den=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy)
        if abs(den)<1e-12: continue
        x0=max(0,int(np.floor(min(ax,bx,cx)))); x1=min(W-1,int(np.ceil(max(ax,bx,cx)))); y0=max(0,int(np.floor(min(ay,by,cy)))); y1=min(H-1,int(np.ceil(max(ay,by,cy))))
        for y in range(y0,y1+1):
            for x in range(x0,x1+1):
                u=((by-cy)*(x-cx)+(cx-bx)*(y-cy))/den; v=((cy-ay)*(x-cx)+(ax-cx)*(y-cy))/den; w=1-u-v
                if u<-1e-6 or v<-1e-6 or w<-1e-6: continue
                d=u*z[a]+v*z[b]+w*z[c]
                if d<zb[y,x]: zb[y,x]=d; tid[y,x]=t; bar[y,x,0]=u; bar[y,x,1]=v; bar[y,x,2]=w
    return zb,tid,bar
def samp(im,uv):  # uv: v down; bilinear
    h,w=im.shape[:2]; x=np.clip(uv[:,0]*w-.5,0,w-1.001); y=np.clip(uv[:,1]*h-.5,0,h-1.001); i=x.astype(int); j=y.astype(int); a=(x-i)[:,None]; b=(y-j)[:,None]
    return im[j,i]*(1-a)*(1-b)+im[j,i+1]*a*(1-b)+im[j+1,i]*(1-a)*b+im[j+1,i+1]*a*b
def view(P,F,yaw,cy,half,S=600,pitch=0):
    """ours: y up, facing -z. Returns screen xy (y down) and depth."""
    c,s=np.cos(yaw),np.sin(yaw); x=-(P[:,0]*c+P[:,2]*s); z=-P[:,0]*s+P[:,2]*c; y=P[:,1]-cy
    cp,sp=np.cos(pitch),np.sin(pitch); y,z=y*cp-z*sp,y*sp+z*cp
    k=S/2/half; return np.stack([S/2+x*k,S/2-y*k],1),z
def smoothn(P,F,weld=True):
    key=np.round(P,6); u,inv=np.unique(key,axis=0,return_inverse=True); inv=inv.ravel(); fn=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); N=np.zeros((len(u),3))
    for k in range(3): np.add.at(N,inv[F[:,k]],fn)
    N/=np.linalg.norm(N,axis=1)[:,None]+1e-20; return N[inv]
# ---- 1. where each bit of the scan lies on our head: landmarks picked by eye, then closest points, eyes shut on both
raw,head,G=groups(); raw=bytearray(raw)
if head.get('scanned'): sys.exit('already done')
f=G['face']; F=f['runs'][0][0].astype(int); P0=f['p'].copy(); P=P0.copy()
for k in ('lidL','lidR'): P[f['m'][k]['i']]+=f['m'][k]['d']
SP,SU,SN,SF=scan(); K=.0443; Q=SP*[-1,1,-1]*K
def hit(P,F,yaw,pts,W=1400,half=.14,cy=0,back=False):
    xy,z=view(P,F,yaw,cy,half,W); _,tid,bar=rast(xy,z,F.astype(np.int64),W,W); out=[]
    for a,y in pts:
        X=int(round(W/2+a/100*W/2/half)); Y=int(round(W/2-(y-cy)*W/2/half)); t=tid[Y,X]; assert t>=0,(a,y); out.append((P[F[t]]*bar[Y,X][:,None]).sum(0))
    return np.array(out)
front=[ # own, scan(+), scan(-)
 ((1.55,1.6470),(.92,.0757),(-1.88,.0764)),((4.55,1.6468),(3.55,.0735),(-4.55,.0725)),((3.1,1.6415),(2.5,.0720),(-3.4,.0720)),((2.3,1.6425),(1.65,.0735),(-2.55,.0735)),((3.9,1.6424),(3.1,.0724),(-4.1,.0720)),
 ((3.1,1.6395),(2.5,.0702),(-3.4,.0702)),((2.3,1.6405),(1.65,.0717),(-2.55,.0717)),((3.9,1.6404),(3.1,.0706),(-4.1,.0702)),
 ((3.1,1.6545),(2.2,.0845),(-3.2,.0855)),((1.3,1.6575),(.25,.0885),(-1.2,.0875)),((3.6,1.6625),(2.6,.0895),(-3.5,.0912)),((5.5,1.6565),(4.3,.0815),(-5.45,.0815)),
 ((1.62,1.6088),(.95,.0465),(-2.0,.0465)),((1.1,1.6035),(.3,.0430),(-1.25,.0430)),((2.35,1.5768),(1.5,.0185),(-2.2,.0174)),((.6,1.5845),(.05,.0260),(-.85,.0262)),((1.5,1.5715),(.8,.0135),(-1.4,.0130))]
mid=[((0,1.5965),(-.45,.0392)),((0,1.5800),(-.4,.0205)),((0,1.5770),(-.4,.0188)),((0,1.5845),(-.4,.0258)),((0,1.5700),(-.35,.0118)),((0,1.5660),(-.35,.0075)),((0,1.5530),(-.3,-.0065)),((0,1.5430),(-.2,-.0200)),((0,1.6420),(-.45,.0740)),((0,1.6640),(-.45,.0920)),((0,1.7050),(-.4,.1330)),((0,1.6250),(-.48,.0600))]
oA=hit(P,F,0,[a for a,_,_ in front],cy=1.62); oB=hit(P,F,0,[(-a[0],a[1]) for a,_,_ in front],cy=1.62); oM=hit(P,F,0,[a for a,_ in mid],cy=1.62)
sA=hit(Q,SF,0,[c for _,c,_ in front]); sB=hit(Q,SF,0,[c for _,_,c in front]); sM=hit(Q,SF,0,[c for _,c in mid])
tip=lambda V,m:V[m][V[m][:,2].argmin()]
oT=tip(P,(np.abs(P[:,0])<.004)&(P[:,1]<1.63)&(P[:,1]>1.60)); sT=tip(Q,(np.abs(Q[:,0]-.005)<.006)&(Q[:,1]<.062)&(Q[:,1]>.043))
# ears, from the side: label = -z in cm
c=K/.0375; ear=[((-.9,1.6560),(.35*c,.0690*c)),((-2.15,1.6400),(-.45*c,.0600*c)),((-.6,1.6090),(1.25*c,.0290*c)),((-.2,1.6260),(1.25*c,.0440*c))]
S1=1.5708; oE=hit(P,F,S1,[a for a,_ in ear],cy=1.62); sE=hit(Q,SF,S1,[c_ for _,c_ in ear]); oE2=hit(P,F,-S1,[(-a[0],a[1]) for a,_ in ear],cy=1.62); sE2=hit(Q,SF,-S1,[(-c_[0],c_[1]) for _,c_ in ear])
O=np.concatenate([oA,oB,oM,oT[None],oE,oE2]); L_=np.concatenate([sA,sB,sM,sT[None],sE,sE2]); w=np.ones(len(O)); w[-8:]=.15
def procrustes(S,O,w):
    w=w/w.sum(); ms,mo=(S*w[:,None]).sum(0),(O*w[:,None]).sum(0); U,D,Vt=np.linalg.svd(((O-mo)*w[:,None]).T@(S-ms)); d=np.sign(np.linalg.det(U@Vt)); R=U@np.diag([1,1,d])@Vt; s=(D*[1,1,d]).sum()/((S-ms)**2*w[:,None]).sum(); return lambda x:(x-ms)@R.T*s+mo,s,R
sim,s,R=procrustes(L_,O,w); A0=sim(Q)
tps=RBFInterpolator(sim(L_),O-sim(L_),kernel='thin_plate_spline',smoothing=1e-6); W1=A0+tps(A0)
near=(W1[:,1]>1.47)&(W1[:,1]<1.80)
# closest points: let the warped scan settle on the skin, smoothly
def surf(P,F,n=300000,seed=1):
    r=np.random.default_rng(seed); a=np.linalg.norm(np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]),axis=1); t=r.choice(len(F),n,p=a/a.sum()); u=r.random((n,2)); q=u.sum(1)>1; u[q]=1-u[q]; bb=np.stack([1-u.sum(1),u[:,0],u[:,1]],1); return (P[F[t]]*bb[...,None]).sum(1),t,bb
on=smoothn(P,F); cuv=f['uv']; skin=~((cuv[F].mean(1)[:,1]>.77)&(cuv[F].mean(1)[:,0]>.62)); F2=F[skin]; pts,t,bb=surf(P,F2); pn=(on[F2[t]]*bb[...,None]).sum(1); tree=cKDTree(pts)
W=W1.copy(); lm=cKDTree(O[:-8])
idx=np.where(near)[0]; uu,inv=np.unique(np.round(SP[idx],5),axis=0,return_inverse=True); inv=inv.ravel(); rep=np.zeros(len(uu),int); rep[inv]=np.arange(len(idx)); ri=idx[rep]
for it,rad in enumerate((.02,.014,.010,.007,.005,.004)):
    X=W[ri]; sn=smoothn(W,SF)[ri]; d,j=tree.query(X,k=12); al=(pn[j]*sn[:,None]).sum(2); cost=d+np.where(al<.5,.03,0); q=cost.argmin(1); jj=j[np.arange(len(j)),q]; ok=(cost[np.arange(len(j)),q]<.02); dv=np.zeros_like(X); dv[ok]=((pts[jj]-X)*pn[jj]).sum(1)[ok,None]*pn[jj][ok]
    T=cKDTree(X); dd,nn=T.query(X,k=60); ww=np.exp(-(dd/rad)**2*2)*ok[nn]; sm=(dv[nn]*ww[...,None]).sum(1)/(ww.sum(1)[:,None]+1e-9); W[idx]+=sm[inv]
# ---- 2. its colour and its relief, dot by dot of our picture
T=1536; uv=f['uv']; Pc=P
SC=np.asarray(Image.open(S+'Map-COL.jpg').convert('RGB')).astype(np.float32)/255; HD=gf(np.asarray(Image.open(S+'Infinite-Level_02_Disp_NoSmoothUV-4096.jpg').convert('L')).astype(np.float32)/255,1.2)
big=lambda im,n:np.asarray(Image.fromarray(im).resize((n,n),Image.BICUBIC))
step=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
# every dot of our picture: where it is on the head, eyes shut
xy=uv*T-.5; _,tid,bar=rast(xy,np.zeros(len(uv)),F.astype(np.int64),T,T); has=tid>=0; yy,xx=np.nonzero(has); t=F[tid[has]]; bb=bar[has]; pp=(Pc[t]*bb[...,None]).sum(1); on=smoothn(Pc,F); pn=(on[t]*bb[...,None]).sum(1); pn/=np.linalg.norm(pn,axis=1)[:,None]
u,v=(xx+.5)/T,(yy+.5)/T; bag=(v>.772)&(u>.635)
# the scan's skin alone: not the insides of its eyes and mouth
c=SU[SF].mean(1); inside=((c[:,1]<.06)&((c[:,0]<.07)|(c[:,0]>.93)))|((c[:,1]>.90)&(c[:,0]>.33)&(c[:,0]<.67))|(np.hypot(np.abs(c[:,0]-.5)-.048,c[:,1]-.2955)<.0075); fs=SF[~inside]
r=np.random.default_rng(2); a=np.linalg.norm(np.cross(W[fs[:,1]]-W[fs[:,0]],W[fs[:,2]]-W[fs[:,0]]),axis=1); ctr=W[fs].mean(1); a=a*np.where((ctr[:,2]<-.03)&(ctr[:,1]>1.52)&(ctr[:,1]<1.72),4,1)*(ctr[:,1]>1.43); n=900000; q=r.choice(len(fs),n,p=a/a.sum()); w2=r.random((n,2)); m=w2.sum(1)>1; w2[m]=1-w2[m]; B=np.stack([1-w2.sum(1),w2[:,0],w2[:,1]],1); sp=(W[fs[q]]*B[...,None]).sum(1); suv=(SU[fs[q]]*B[...,None]).sum(1); wn=smoothn(W,SF); sn=(wn[fs[q]]*B[...,None]).sum(1)
tr=cKDTree(sp); d,j=tr.query(pp,k=16,workers=-1); al=(sn[j]*pn[:,None]).sum(2); ww=np.exp(-(d/(d[:,:1]*1.0+.0006))**2)*(al>.35)+1e-12
# one patch of the scan's picture at a time: no averaging across a seam
j0=j[np.arange(len(j)),(d+np.where(al<.35,.02,0)).argmin(1)]; same=np.linalg.norm(suv[j]-suv[j0][:,None],axis=2)<.02; ww=ww*same+1e-15; su=(suv[j]*ww[...,None]).sum(1)/ww.sum(1)[:,None]
def put(val,fill=True):
    k=val.shape[1] if val.ndim>1 else 1; im=np.zeros((T,T,k),np.float32); im[yy,xx]=val.reshape(len(val),k)
    if fill: i=edt(~has,return_distances=False,return_indices=True); im=im[i[0],i[1]]
    return im
lm=lambda x:x@np.array([.3,.59,.11],np.float32)
UVM=put(su); 
col=samp(SC,su); H=samp(HD[...,None],su)[:,0]; C=put(col); hh=put(H)[...,0]; PP=put(pp); bag=put(bag.astype(np.float32))[...,0]; MV=put((np.linalg.norm(Pc-P0,axis=1)[t]*bb).sum(1))[...,0]
# ---- 3. the picture
rd=lambda n:np.asarray(Image.open(A+n).convert('RGB').resize((T,T),Image.BICUBIC)).astype(np.float32)/255
OC,ON=rd('face.webp'),rd('face_n.webp'); step=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); lm=lambda x:x@np.array([.3,.59,.11],np.float32); g3=lambda im,s:np.dstack([gf(im[...,k],s) for k in range(3)])
v,u=[(q+.5)/T for q in np.mgrid[:T,:T]]; X,Y,Zz=np.abs(PP[...,0]),PP[...,1],PP[...,2]; Lo=lm(OC); px=T/1024
rs=np.random.default_rng(3); nz=gf(rs.normal(size=(T,T)),3*px); nz/=nz.std(); el=lambda x0,y0,rx,ry,p=4:np.exp(-(np.abs((X-x0)/rx)**p+np.abs((Y-y0+.0006*nz)/ry)**p))
clear=np.maximum.reduce([el(.030,1.652,.034,.018),el(.0105,1.6015,.0105,.0065),el(0,1.63,.016,.028)])*(Zz<-.045); lips=el(0,1.5757,.0245,.0072,2.6)*(Zz<-.06)
hair=step(.47,.33,gf(Lo,2.2*px))*(1-np.clip(clear*1.6,0,1))*(1-np.clip(lips*1.9-.3,0,1)); hair[bag>.5]=1; hair=np.clip(hair,0,1)
skin=1-hair; eye=np.exp(-(((X-.0308)/.0185)**4+((Y-1.6475)/.0105)**4))*(Zz<-.04)
# his own colours, evened out a little, browned by the weather
base=g3(C,26*px); flat=C-base; mean=np.array([.80,.62,.545],np.float32); L=lm(C)[...,None]; ml=lm(mean); hue=C/np.maximum(L,.02); mh=mean/ml; Lb=gf(L[...,0],26*px)[...,None]; L=L/Lb*(Lb*.6+ml*.4); c=L*(mh+(hue-mh)*.62); c=c*np.array([.95,.865,.785],np.float32)
cav=(gf(hh,.7*px)-gf(hh,3.5*px)); c=c*(1+np.clip(cav*9,-.22,.12))[...,None]
# the years in his face come from the old picture: lines at the eyes, on the brow and down the cheeks
old=np.clip((gf(Lo,.6*px)-gf(Lo,9*px))/np.maximum(gf(Lo,9*px),.05),-.3,.12)*skin*(1-eye)*(1-step(.02,.2,gf(hair,6*px))); browb=np.exp(-(((X-.034)/.028)**4+((Y-1.660)/.008)**4)); old*=1-browb*(Zz<-.04); c=c*(1+.75*old)[...,None]
nostril=(np.abs(X-.0105)<.0085)*(np.abs(Y-1.6025)<.0055)*(Zz<-.07); c*=(1-gf(nostril.astype(np.float32),2*px)*(1-np.clip(gf(Lo,1.*px)/.42,.25,1)))[...,None]
# the edge of the upper lid, dark with lashes
sx=[.0155,.0190,.0230,.0310,.0390,.0425,.0455]; sy=[1.6470,1.6445,1.6424,1.6409,1.6423,1.6443,1.6468]; dl=Y-np.interp(X,sx,sy); inx=step(.0145,.018,X)*step(.0465,.044,X)*(Zz<-.04); upper=step(.0012,.0030,MV); lash=inx*upper*step(.0015,.0004,np.abs(dl))*.8; c=c*(1-lash[...,None]*np.array([.80,.86,.88]))
lin=lambda q:np.where(q<=.04045,q/12.92,((np.clip(q,0,1)+.055)/1.055)**2.4); face=has&(skin>.97)&(X<.06)&(Y>1.60)&(Y<1.69)&(Zz<-.045)&(eye<.05)&(browb<.05)&(np.abs(Y-1.6025)>.006); a,b=lm(lin(OC[face])).mean(),lm(lin(c[face])).mean(); c=c*(a*.96/b)**(1/2.3)
out=c*skin[...,None]+OC*hair[...,None]; out=np.clip(out,0,1)
# and one with a shaved jaw, for the medics
jaw=hair*step(1.668,1.648,Y)*step(.022,.002,Zz)*(bag<.5); left=(hair-jaw)[...,None]; shaven=np.clip(c*(1-left)+OC*left,0,1)
# relief
gy,gx=np.gradient(PP,axis=(0,1)); mu,mv=np.linalg.norm(gx,axis=2)+1e-7,np.linalg.norm(gy,axis=2)+1e-7; m=np.clip(gf(np.sqrt(mu*mv),6*px),6e-5,1e-3)
AMP=.0042; h=(gf(hh,.6*px)-gf(hh,14*px))*AMP; hy,hx=np.gradient(h); sl=np.stack([-hx/m,hy/m],-1); sl=np.clip(sl,-.7,.7); on=ON*2-1; os_=on[...,:2]/np.maximum(on[...,2:],.3)
k=(skin+jaw*.4)*(1-eye)*.55*(1-browb*.7); sl=sl*((skin+jaw)*(1-.6*browb*(Zz<-.04)))[...,None]+os_*(k+hair-jaw)[...,None]; n=np.dstack([sl,np.ones((T,T))]); n/=np.linalg.norm(n,axis=2)[...,None]
pic=Image.fromarray((np.clip(out,0,1)*255+.5).astype(np.uint8)).resize((1024,1024),Image.LANCZOS); shaven=Image.fromarray((shaven*255+.5).astype(np.uint8)).resize((768,768),Image.LANCZOS); relief=Image.fromarray((np.clip(n*.5+.5,0,1)*255+.5).astype(np.uint8)).resize((1024,1024),Image.LANCZOS)
# ---- 4. the shape
c=SU[SF].mean(1); inside=((c[:,1]<.06)&((c[:,0]<.07)|(c[:,0]>.93)))|((c[:,1]>.90)&(c[:,0]>.33)&(c[:,0]<.67))|(np.hypot(np.abs(c[:,0]-.5)-.048,c[:,1]-.2955)<.0075); fs=SF[~inside]
r=np.random.default_rng(5); a=np.linalg.norm(np.cross(W[fs[:,1]]-W[fs[:,0]],W[fs[:,2]]-W[fs[:,0]]),axis=1)*(W[fs].mean(1)[:,1]>1.44); n=600000; q=r.choice(len(fs),n,p=a/a.sum()); w2=r.random((n,2)); m=w2.sum(1)>1; w2[m]=1-w2[m]; B=np.stack([1-w2.sum(1),w2[:,0],w2[:,1]],1); sp=(W[fs[q]]*B[...,None]).sum(1); s0=(A0[fs[q]]*B[...,None]).sum(1); sn=(smoothn(W,SF)[fs[q]]*B[...,None]).sum(1)
u,first,inv=np.unique(np.round(Pc,6),axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); X=Pc[first]; N=smoothn(Pc,F)[first]; d,j=cKDTree(sp).query(X,k=12); cost=d+np.where((sn[j]*N[:,None]).sum(2)<.3,.02,0); jj=j[np.arange(len(j)),cost.argmin(1)]; ok=cost.min(1)<.004; D=np.where(ok[:,None],s0[jj]-sp[jj],0)
bag=(uv[first][:,1]>.772)&(uv[first][:,0]>.635)
# even left and right, for the hat, the eyes and the beard were made on an even head: half of what's uneven stays, as on anyone
T=cKDTree(X[~bag]*[-1,1,1]); dd,k=T.query(X); Dm=D[~bag][k]*[-1,1,1]; D=np.where((dd<.004)[:,None],(D*.65+Dm*.35),D)
T=cKDTree(X); 
for _ in range(2): dd,nn=T.query(X,k=14); ww=np.exp(-(dd/.0035)**2)*ok[nn]*(~bag)[nn]; D=(D[nn]*ww[...,None]).sum(1)/(ww.sum(1)[:,None]+1e-6)
sxs=[.0155,.0190,.0230,.0310,.0390,.0425,.0455]; sys_=[1.6470,1.6445,1.6424,1.6409,1.6423,1.6443,1.6468]; slit=np.array([[x,np.interp(x,sxs,sys_)] for x in np.linspace(.0145,.0465,40)]); ed=np.linalg.norm(np.stack([np.abs(X[:,0]),X[:,1]],1)[:,None]-slit[None],axis=2).min(1)
mouth=np.hypot(X[:,0]/.026,(X[:,1]-1.577)/.0055)
k=0.55*np.where(X[:,2]<0,step(.0065,.016,ed),1)*step(1.700,1.660,X[:,1])*np.where(X[:,1]>1.64,1-step(.050,.066,np.abs(X[:,0]))*step(1.64,1.66,X[:,1]),1)*step(1.515,1.55,X[:,1])*step(.05,.0,X[:,2])*(1-.75*np.exp(-mouth**4))*np.where(np.hypot(np.abs(X[:,0])-.080,X[:,1]-1.632)<.03,step(.066,.05,np.abs(X[:,0]))*0+.25,1); k[bag]=0; D=D*k[:,None]; ln=np.linalg.norm(D,axis=1); D*=np.minimum(1,.006/np.maximum(ln,1e-9))[:,None]
new=f['p']+D[inv]
fronts=~bag; tr=cKDTree(X[fronts]); Df=D[fronts]
def carry(p):
    d,j=tr.query(p,k=10); w=np.exp(-(d/.004)**2)+1e-9*np.exp(-d[:, :1]/.01); w/=w.sum(1)[:,None]; return (Df[j]*w[...,None]).sum(1)*step(.035,.012,d[:,0])[:,None]
def write(g,p):
    big=max(g['meta']['size'],np.abs(p).max()*1.0001); g['meta']['size']=float(big); a=np.round(p/big*32767).astype('<i2').tobytes(); raw[g['at']:g['at']+len(a)]=a
# which way it faces, turned as the shape turned
n0,n1=smoothn(f['p'],F),smoothn(new,F); nn_=f['n']+(n1-n0); nn_/=np.linalg.norm(nn_,axis=1)[:,None]+1e-9; raw[f['nat']:f['nat']+len(nn_)*3]=np.round(nn_*127).astype('i1').tobytes(); write(f,new)
be=G['beard']; dB=carry(be['p']); write(be,be['p']+dB)
# and its plain colours, for far off and before the picture's in
small=np.asarray(pic.resize((1024,1024))).astype(float); gx,gy=(np.clip((f['uv'][:,k]*1024).astype(int),2,1021) for k in (0,1)); tone=sum(small[gy+j,gx+i] for j in range(-2,3) for i in range(-2,3))/25; raw[f['tone_at']:f['tone_at']+len(tone)*3]=np.round(tone).astype('u1').tobytes()
head['scanned']=True; H=json.dumps(head,separators=(',',':')).encode(); H+=b' '*(-len(H)%4); n=struct.unpack('<I',raw[:4])[0]; open(A+'survivor.bin','wb').write(struct.pack('<I',len(H))+H+bytes(raw[4+n:]))
pic.save(A+'face.webp','WEBP',quality=84,method=6); shaven.save(A+'face_shaven.webp','WEBP',quality=80,method=6); relief.save(A+'face_n.webp','WEBP',quality=80,method=6)
