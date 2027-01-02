import json,struct,numpy as np
pad=lambda k:(k+3)&~3
def read(p):
    """The packed models in a .bin: name -> positions, uv, normals, colours, triangles, and where its uv lies in the file."""
    b=bytearray(open(p,'rb').read()); n=struct.unpack('<I',b[:4])[0]; h=json.loads(b[4:4+n]); at=4+n; out={}
    for g in h['groups']:
        c=g['corners']; P=np.frombuffer(b,'<i2',c*3,at).reshape(-1,3)/32767*g['size']; at+=pad(c*6); ut=at; U=np.frombuffer(b,'<u2',c*2,at).reshape(-1,2)/65535; U=g['uv'][0]+U*(g['uv'][1]-g['uv'][0]); at+=pad(c*4); N=np.frombuffer(b,'i1',c*3,at).reshape(-1,3)/127; at+=pad(c*3)
        C=None
        if g['bright']: C=np.frombuffer(b,'u1',c*3,at).reshape(-1,3)/255*g['bright']; at+=pad(c*3)
        if g['tone']: at+=pad(c*3)
        at+=pad(c*3)*(g['stains'] or 0)
        if g['bones']: at+=2*pad(c*4)
        F=[]
        for q in g['parts']:
            for r in q['runs']: F.append(np.frombuffer(b,'<u2',r,at).reshape(-1,3)); at+=pad(r*2)
        out[g['name']]=dict(p=P.copy(),uv=U.copy(),n=N.copy(),c=C,f=F,uvat=ut,g=g)
    assert at==len(b) or any('morphs' in g for g in h['groups']),(at,len(b)); return out,b
def drop(p,names):
    """Takes models out of a .bin that have no morphs, and writes it again."""
    b=open(p,'rb').read(); n=struct.unpack('<I',b[:4])[0]; h=json.loads(b[4:4+n]); at=4+n; keep=[]; blobs=[]
    for g in h['groups']:
        assert 'morphs' not in g; c=g['corners']; l=pad(c*6)+pad(c*4)+pad(c*3)*(1+bool(g['bright'])+bool(g['tone'])+(g['stains'] or 0))+(2*pad(c*4) if g['bones'] else 0)+sum(pad(r*2) for q in g['parts'] for r in q['runs'])
        if g['name'] not in names: keep.append(g); blobs.append(b[at:at+l])
        at+=l
    assert at==len(b); t=json.dumps({**h,'groups':keep},separators=(',',':')).encode(); t+=b' '*(-len(t)%4); open(p,'wb').write(struct.pack('<I',len(t))+t+b''.join(blobs))
