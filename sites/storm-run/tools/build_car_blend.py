"""Build the self-contained Storm GT studio from the game mesh, in Blender 5.

blender -b --factory-startup -Y -P tools/build_car_blend.py
blender -b -Y models/StormGT.blend -P tools/build_car_blend.py -- verify
blender -b --factory-startup -Y -P tools/build_car_blend.py -- variants proof

The source GLB is read-only. All geometry, shader inputs and lights in the
saved file are native Blender data. No add-ons, linked files or HDRIs.
"""
import bpy
import json
import math
import numpy as np
from mathutils import Vector
from pathlib import Path
import struct
import sys
import runpy

if 'variants' in sys.argv and 'edition' not in globals():
    for name in ('r','rs','x'):
        runpy.run_path(__file__,init_globals={'edition':name})
    sys.exit(0)

edition=globals().get('edition','car')
label='Storm '+('GT' if edition=='car' else edition.upper())
base = Path(__file__).resolve().parents[1]
dest = base / 'models'
dest.mkdir(parents=True,exist_ok=True)
blend = dest / (label.replace(' ','')+'.blend')
jpeg = blend.with_suffix('.jpg')

def verify():
    scene = bpy.context.scene
    assert Path(bpy.data.filepath).resolve() == blend
    assert scene.camera and scene.render.resolution_x >= 1440
    assert not bpy.data.libraries and not bpy.utils.blend_paths(absolute=True,packed=False)
    assert {label,'Studio'} == {c.name for c in scene.collection.children}
    assert all(bpy.data.objects['Wheel_'+i].type=='MESH' for i in ['FL','FR','RL','RR'])
    assert all(bpy.data.materials.get(i) for i in ['Paint','Glass','Brake','Headlight','Rim','Carbon'])
    parts = [o for o in bpy.data.collections[label].all_objects if o.type=='MESH']
    triangles = sum(len(o.data.loop_triangles) for o in parts)
    print('VERIFIED:',len(parts),'editable mesh objects,',triangles,'triangles')
    assert triangles == expected_triangles
    if 'render' in sys.argv:
        scene.render.filepath = str(jpeg)
        bpy.ops.render.render(write_still=True)

expected_triangles=42984
if 'verify' in sys.argv and edition=='car':
    verify()
    sys.exit(0)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
scene=bpy.context.scene
scene.name=label+'  •  Studio'
scene.unit_settings.system='METRIC'
scene.unit_settings.length_unit='METERS'

def group(name,parent):
    c=bpy.data.collections.new(name)
    parent.children.link(c)
    return c

car = group(label,scene.collection)
studio = group('Studio',scene.collection)
shell = group('01  Bodywork',car)
cabin = group('02  Canopy',car)
aero = group('03  Aero',car)
lights = group('04  Lighting',car)
details = group('05  Hardware',car)
wheels = group('06  Wheels',car)

def obj(name,data,collection,pos=(0,0,0)):
    o=bpy.data.objects.new(name,data)
    collection.objects.link(o)
    o.location=pos
    return o

root = obj(label+'  •  Master',None,car)
root.empty_display_size=.34
root['note']='车头朝 +Y。四轮使用独立轴心，沿局部 X 旋转。'
# Recover topology and source shaders without changing the game asset.
raw=(base/'assets'/(edition+'.glb')).read_bytes()
size=struct.unpack_from('<I',raw,12)[0]
doc=json.loads(raw[20:20+size])
binary=raw[28+size:]
expected_triangles=sum(doc['accessors'][prim['indices']]['count']//3 for node in doc['nodes']
                       for prim in doc['meshes'][node['mesh']]['primitives'])

def array(index):
    a=doc['accessors'][index]
    v=doc['bufferViews'][a['bufferView']]
    dtype = '<u2' if a['type']=='SCALAR' else '<f4'
    return np.frombuffer(binary,dtype,count=v['byteLength']//np.dtype(dtype).itemsize,
                         offset=v['byteOffset']).reshape(-1,3)

def material(name,color,metal,rough,coat=0,glow=None):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    m.diffuse_color=(*color,1)
    m.metallic=metal
    m.roughness=rough
    shader=m.node_tree.nodes.get('Principled BSDF')
    inputs=shader.inputs
    inputs['Base Color'].default_value=(*color,1)
    inputs['Roughness'].default_value=rough
    inputs['Metallic'].default_value=metal
    inputs['Coat Weight'].default_value=coat
    inputs['Coat Roughness'].default_value=.12
    if glow:
        inputs['Emission Color'].default_value=(*glow,1)
        inputs['Emission Strength'].default_value=2.5 if name in ('Brake','Headlight') else 1.
    return m

mats=[]
for src in doc['materials']:
    p=src['pbrMetallicRoughness']
    coat=src.get('extensions',{}).get('KHR_materials_clearcoat',{}).get('clearcoatFactor',0)
    mats.append(material(src['name'],p['baseColorFactor'][:3],p['metallicFactor'],
                         p['roughnessFactor'],coat,src.get('emissiveFactor')))

def component_name(pts,mat):
    lo,hi=pts.min(axis=0),pts.max(axis=0)
    x,y,z=(lo+hi)*.5
    dx,dy,dz=hi-lo
    side=' L' if x<0 else ' R'
    if dz>4:
        return (shell,'Body shell') if mat=='Paint' else (shell,'Inner arches') if abs(x)>.5 else (shell,'Underfloor')
    if abs(x)>.88 and y>.78 and -.76<z<-.42:
        return details,'Mirror'+side
    if mat=='Glass':
        if abs(x)>.5:
            return cabin,'Side window'+side
        return cabin, 'Windscreen' if z<0 else 'Rear glass'
    if mat=='Headlight':
        return lights,'Headlamp'+side
    if mat in ['Brake','Lens']:
        return lights, 'Centre brake lamps' if abs(x)<.14 else 'Tail lamp'+side
    if z>1.8 and lo[1]>.776:
        return aero,'Rear wing'
    if z>1.97:
        if mat=='Paint':
            return shell,'Rear bumper'
        if .36<abs(x)<.72 and .24<y<.46 and dx>.16 and dy>.13:
            return details,'Exhaust'+side
        if hi[0]<.26 and lo[0]>-.26:
            return details,'Emblem' if y>.5 else 'Number plate'
        return (aero,'Rear diffuser') if y<.34 else (details,'Rear grille')
    if z < -1.973 and lo[2]<-2.055:
        if mat=='Paint':
            return shell,'Front bumper'
        return (aero,'Front splitter') if y<.15 else (details,'Front grille')
    if mat=='Paint' and lo[1]>.69:
        return cabin,'Window rails'+side
    if y>.75:
        if abs(x)<.02 and dx>.71 and z>.77:
            return aero,'Deck louvres'
        if mat=='Carbon' and abs(x)<.5:
            return cabin,'Roof'
        if z< -1:
            return details,'Front vents'
        return cabin,'Window trim'
    if mat=='Paint' and abs(x)>.8 and abs(z)>1.05 and y<.5 and hi[1]<.5:
        return details,'Caliper '+('F' if z<0 else 'R')+side.strip()
    if mat=='Paint' and abs(z)>1.0:
        return shell,'Arch lips'
    if z>1.6 and y<.34:
        return aero,'Rear diffuser'
    if z< -1:
        return details,'Hood seams and vents'
    if y<.16:
        return aero,'Side skirt'+side
    return aero,'Side trim'+side

def groups(tris):
    # Vertices are appended in contiguous runs, one per original surface.
    bounds=np.maximum.accumulate(tris.max(axis=1))
    cuts=np.flatnonzero(tris[1:].min(axis=1)>bounds[:-1])+1
    return np.split(tris,cuts)

def quads(tris):
    # The procedural loft emits alternating triangle pairs per surface cell.
    # Keep fan caps as triangles to preserve the original winding.
    faces=[]
    i=0
    while i<len(tris):
        a,b,c=tris[i]
        if i+1<len(tris):
            u,v,d=tris[i+1]
            if a==u and c==v and abs(int(c)-int(b))>1 and d!=b:
                faces.append((a,b,c,d))
                i+=2
                continue
        faces.append((a,b,c))
        i+=1
    return faces

def convert(p):
    return np.asarray(p)[...,[0,2,1]]*[1,-1,1]

for node in doc['nodes']:
    wheel=node['name'].startswith('Wheel_')
    chunks={}
    scale=np.asarray(node['scale'])
    for prim in doc['meshes'][node['mesh']]['primitives']:
        pos=array(prim['attributes']['POSITION'])
        normals=array(prim['attributes']['NORMAL'])
        idx=array(prim['indices'])
        mid=prim['material']
        kit=not wheel and node['name']!='Chassis'
        for tri in ([idx] if kit else groups(idx)):
            sel,remap=np.unique(tri.ravel(),return_inverse=True)
            if kit:
                key=(aero,node['name'])
            elif wheel:
                key=(wheels,node['name'])
            else:
                key=component_name(pos[sel],mats[mid].name)
            chunks.setdefault(key,[]).append((mid,pos[sel],normals[sel],remap.reshape(-1,3)))
    for (collection,name),parts in chunks.items():
        verts,normals,faces,indices,slots=[],[],[],[],[]
        for mid,p,n,t in parts:
            if mid not in slots:
                slots.append(mid)
            polygons=quads(t+len(verts))
            if scale[0]<0:
                polygons=[tuple(reversed(f)) for f in polygons]
            faces.extend(polygons)
            verts.extend(convert(p*scale))
            normals.extend(convert(n*scale))
            indices.extend([slots.index(mid)]*len(polygons))
        mesh=bpy.data.meshes.new(name)
        center=np.zeros(3) if wheel else (np.max(verts,axis=0)+np.min(verts,axis=0))*.5
        mesh.from_pydata((np.array(verts)-center).tolist(),[],faces)
        for mid in slots:
            mesh.materials.append(mats[mid])
        mesh.polygons.foreach_set('material_index',np.asarray(indices,dtype=np.int32))
        mesh.polygons.foreach_set('use_smooth',np.ones(len(indices),dtype=bool))
        mesh.update()
        mesh.normals_split_custom_set_from_vertices(normals)
        o=obj(name,mesh,collection,center+convert(node['translation']))
        o.parent=root

scene.render.engine='CYCLES'
scene.cycles.samples=48
scene.cycles.use_denoising=True
scene.cycles.max_bounces=6
scene.cycles.adaptive_threshold=.028
scene.render.resolution_x=1920
scene.render.resolution_y=1080
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='JPEG'
scene.render.image_settings.quality=96
scene.render.filepath='//'+jpeg.name
scene.world=bpy.data.worlds.new('Slate')
scene.world.use_nodes=True
background=scene.world.node_tree.nodes['Background']
background.inputs[0].default_value=(.31,.365,.46,1)
background.inputs[1].default_value=.42
scene.view_settings.look='AgX - Medium High Contrast'

cam=obj('Camera  •  Chase',bpy.data.cameras.new('Studio lens'),studio,(6.8,-7.7,2.84))
cam.data.lens=64
cam.data.passepartout_alpha=1
cam.rotation_euler=(Vector((0,-.28,.57))-cam.location).to_track_quat('-Z','Y').to_euler()
scene.camera=cam

# Broad curved seamless backdrop. Camera and sweep share the same axis.
back=Vector((-cam.location.x,-cam.location.y,0)).normalized()
right=Vector((back.y,-back.x,0))
curve=[(-14,-.002),(0,-.002),(3.45,-.002)]
for t in np.linspace(0,math.pi/2,34)[1:]:
    curve.append((3.45+3.25*math.sin(t),3.248-3.25*math.cos(t)))
curve.append((6.7,14))
pts=[tuple(back*r+right*w+Vector((0,0,h))) for r,h in curve for w in [-18,18]]
floor=bpy.data.meshes.new('Infinity cove')
floor.from_pydata(pts,[],[(i,i+1,i+3,i+2) for i in range(0,len(pts)-2,2)])
floor.polygons.foreach_set('use_smooth',np.ones(len(floor.polygons),dtype=bool))
floor.materials.append(material('Cove  •  graphite',(.048,.057,.072),.21,.33))
obj('Cyclorama',floor,studio)

def softbox(name,pos,look,energy,w,h,tint):
    data=bpy.data.lights.new(name,'AREA')
    data.energy=energy
    data.shape='RECTANGLE'
    data.size=w
    data.size_y=h
    data.color=tint
    light=obj(name,data,studio,pos)
    light.rotation_euler=(Vector(look)-light.location).to_track_quat('-Z','Y').to_euler()

softbox('01  Key',(3.8,-1.7,5.3),(0,-.25,.4),510,5.5,1.25,(1,.94,.88))
softbox('02  Edge',(-3.7,-1.8,3.2),(0,-.5,.4),450,4.5,.41,(.81,.89,1))
softbox('03  Strip',(1.95,4.3,2.4),(0,.6,.4),375,4.5,.53,(1,.81,.62))
softbox('04  Overhead',(-.8,1.5,5.75),(0,.4,.7),575,5.25,2.2,(.91,.96,1))
softbox('05  Rear fill',(.2,-5.4,1.95),(0,-1,.6),156,3,.71,(1,.91,.82))
softbox('06  Cove',tuple(back*3.05+Vector((0,0,3.9))),
        tuple(back*6.5+Vector((0,0,1.92))),850,4.6,1.45,(.61,.76,1))

for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type!='VIEW_3D':
            continue
        view=area.spaces.active
        view.overlay.show_overlays=False
        view.shading.type='SOLID'
        view.shading.color_type='MATERIAL'
        view.shading.show_cavity=True
        view.shading.cavity_type='WORLD'
        view.shading.show_specular_highlight=True
        region=view.region_3d
        region.view_distance=7.15
        region.view_location=(0,0,.55)
        region.view_rotation=cam.rotation_euler.to_quaternion()
        region.view_perspective='CAMERA'
        region.view_camera_zoom=15
bpy.context.view_layer.objects.active=bpy.data.objects['Body shell']
bpy.context.view_layer.objects.active.select_set(True)
bpy.context.view_layer.update()
print('PARTS:',[(o.name,len(o.data.polygons)) for o in car.all_objects if o.type=='MESH'])
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)
if edition!='car':
    bpy.ops.wm.open_mainfile(filepath=str(blend),load_ui=False,use_scripts=False)
    scene=bpy.context.scene
    verify()
if 'proof' in sys.argv:
    scene.render.resolution_percentage=55
    scene.cycles.samples=6
    scene.render.filepath='/private/tmp/'+blend.stem+'-proof.jpg'
    bpy.ops.render.render(write_still=True)
