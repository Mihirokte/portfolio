import json,struct,sys,math
import numpy as np
b=open(sys.argv[1],'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); bin_=b[20+n+8:]
def acc(i,dt,nc):
    a=j['accessors'][i]; bv=j['bufferViews'][a['bufferView']]; o=bv.get('byteOffset',0)+a.get('byteOffset',0)
    st=bv.get('byteStride',0); isz=np.dtype(dt).itemsize
    if st and st!=isz*nc:
        raw=np.frombuffer(bin_,dtype=np.uint8,count=st*(a['count']-1)+isz*nc,offset=o)
        return np.stack([np.frombuffer(raw[k*st:k*st+isz*nc].tobytes(),dtype=dt) for k in range(a['count'])])
    return np.frombuffer(bin_,dtype=dt,count=a['count']*nc,offset=o).reshape(-1,nc) if nc>1 else np.frombuffer(bin_,dtype=dt,count=a['count'],offset=o)
for m in j['meshes']:
  for p in m['primitives']:
    P=acc(p['attributes']['POSITION'],np.float32,3)
    ia=j['accessors'][p['indices']]; I=acc(p['indices'],{5125:np.uint32,5123:np.uint16}[ia['componentType']],1).reshape(-1,3)
    # weld
    key=np.round(P/1e-5).astype(np.int64); _,inv=np.unique(key,axis=0,return_inverse=True); T=inv.reshape(-1)[I]
    a,b2,c=P[I[:,0]],P[I[:,1]],P[I[:,2]]; fn=np.cross(b2-a,c-a); fn/=np.linalg.norm(fn,axis=1,keepdims=True)+1e-12
    em={}
    for f,t in enumerate(T):
      for e in range(3):
        k=tuple(sorted((t[e],t[(e+1)%3]))); em.setdefault(k,[]).append(f)
    tot=sh=0
    for fs in em.values():
      if len(fs)==2:
        tot+=1
        if np.dot(fn[fs[0]],fn[fs[1]])<math.cos(math.radians(20)): sh+=1
    print(sys.argv[1], 'tris',len(I),'edges',tot,'>20deg',sh, f'{100*sh/tot:.2f}%')
