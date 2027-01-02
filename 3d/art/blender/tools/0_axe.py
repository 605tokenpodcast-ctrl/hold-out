import bpy,numpy as np,sys
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath='ph/wooden_axe_02/wooden_axe_02.gltf'); V,N,T,F=[],[],[],[]; n=0
for o in bpy.context.selected_objects:
    if o.type!='MESH': continue
    me=o.data; me.calc_loop_triangles(); R=np.array(o.matrix_world); uv=me.uv_layers[0].data; cn=me.corner_normals
    for t in me.loop_triangles:
        for l in t.loops: V.append(np.array(R)[:3]@np.array([*me.vertices[me.loops[l].vertex_index].co,1])); N.append(R[:3,:3]@np.array(cn[l].vector)); T.append(uv[l].uv[:])
V,N,T=map(np.array,(V,N,T)); k=np.round(np.hstack([V*1e5,N*100,T*1e4])); _,ix,inv=np.unique(k,axis=0,return_index=True,return_inverse=True); np.savez('axe0.npz',v=V[ix],n=N[ix],t=T[ix],f=inv.ravel().reshape(-1,3)); V=V[ix]; print(len(V),len(inv)//3,V.min(0).round(3),V.max(0).round(3))
ax=int(np.argmax(np.ptp(V,0))); lo,hi=V[:,ax].min(),V[:,ax].max()
for a in np.linspace(lo,hi,15)[:-1]: q=V[(V[:,ax]>=a)&(V[:,ax]<=a+.052)]; print(ax,round(a,3),q.min(0).round(3),q.max(0).round(3))
