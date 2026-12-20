"""Blender Cycles light study of the same first villa as #suite.

Run tools/export_villa.mjs first. Add -- --draft for a quick check.
"""
import json
import sys
from pathlib import Path
from math import cos, sin, pi, tau
from random import Random
import bmesh
import bpy
from mathutils import Vector
import numpy as np

out = Path(__file__).resolve().parents[2]/'outputs'
art = Path(__file__).resolve().parents[1]/'data/art'
study = json.loads((out/'villa-scene.json').read_text())
draft = '--draft' in sys.argv

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.render.engine = 'CYCLES'
scene.render.image_settings.file_format = 'JPEG'
scene.render.image_settings.quality = 97
scene.render.resolution_x,scene.render.resolution_y = (920,575) if draft else (1600,1000)
scene.render.resolution_percentage = 100
scene.cycles.samples = 5 if draft else 24
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 6
scene.cycles.diffuse_bounces = 3
scene.cycles.glossy_bounces = 3
scene.cycles.sample_clamp_indirect = 4
scene.cycles.adaptive_threshold = .062
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.view_settings.exposure = .28
scene.world = bpy.data.worlds.new('Afternoon sky')
scene.world.use_nodes = True
sky = scene.world.node_tree
env = sky.nodes.new('ShaderNodeTexEnvironment')
env.image = bpy.data.images.load(str(art/'sky_day.hdr'))
env.location = -410,150
sky.links.new(env.outputs[0],sky.nodes['Background'].inputs[0])
sky.nodes['Background'].inputs[1].default_value = .47

layers = {}
def put(name, ob, zone):
    if zone not in layers:
        layers[zone] = bpy.data.collections.new(zone)
        scene.collection.children.link(layers[zone])
    obj = bpy.data.objects.new(name,ob)
    layers[zone].objects.link(obj)
    return obj

def fabric(key):
    w,h = (1024,256) if key=='Jacquard' else (512,512)
    y,x = np.mgrid[0:h,0:w]
    u,v = x/w,y/h
    img = np.ones((h,w,4),dtype='float32')
    img[:,:,:3] = (.12,.277,.31)
    if key=='Jacquard':
        d = abs(((u-.5)*12+.5)%1-.5)+abs(((v-.5)*2.16+.5)%1-.5)
        edge = np.minimum(v,1-v)
        pale = ((np.abs(d-.37)<.036)|(np.abs(d-.244)<.026))&(edge>.213)
        pale |= (np.abs(edge-.033)<.011)|(np.abs(edge-.205)<.011)
        gold = (np.abs(edge-.08)<.018)|(np.abs(edge-.139-.078*np.abs((u*49)%1-.5))<.011)
        gold |= (d<.094)&(edge>.21)
    else:
        d = abs((u*4+.5)%1-.5)+abs((v*3+.5)%1-.5)
        pale = (abs(d-.32)<.026)|(abs(abs(v-.5)-.406)<.009)
        gold = d<.12
    img[pale,:3] = (.92,.83,.69)
    img[gold,:3] = (.91,.627,.279)
    img[:,:,:3] *= np.random.default_rng(553).normal(1,.062,(h,w,1))
    image = bpy.data.images.new(key+' threads',width=w,height=h,alpha=False)
    image.pixels.foreach_set(img.ravel())
    image.pack()
    return image

def material(key,info):
    rgb = info['color']
    mat = bpy.data.materials.new(key)
    mat.use_nodes = True
    nodes,links = mat.node_tree.nodes,mat.node_tree.links
    surface = nodes.get('Principled BSDF')
    inp = surface.inputs
    mat.diffuse_color = (*rgb,1)
    inp['Base Color'].default_value = (*rgb,1)
    inp['Roughness'].default_value = info.get('rough',.79)
    inp['Metallic'].default_value = info.get('metal',0)
    if 'texture' in info:
        pattern = key in ['Jacquard','weave']
        tex = nodes.new('ShaderNodeTexImage')
        tex.location = -740,290
        tex.image = fabric(key) if pattern else bpy.data.images.load(str(art/info['texture']),check_existing=True)
        mult = nodes.new('ShaderNodeMixRGB')
        mult.location = -360,350
        mult.blend_type = 'MULTIPLY'
        mult.inputs[0].default_value = 1
        mult.inputs[2].default_value = (1,1,1,1) if pattern else (*rgb,1)
        links.new(tex.outputs[0],mult.inputs[1])
        links.new(mult.outputs[0],inp['Base Color'])
        bump = nodes.new('ShaderNodeBump')
        bump.location = -380,60
        bump.inputs['Distance'].default_value = .012 if key in ['deck','stone','timber','beam'] else .0025
        bump.inputs['Strength'].default_value = .47
        links.new(tex.outputs[0],bump.inputs['Height'])
        links.new(bump.outputs[0],inp['Normal'])
    if key in ['Paper','light']:
        inp['Emission Color'].default_value = (1,.436,.135,1)
        inp['Emission Strength'].default_value = 4.57
    if key=='pane':
        glass = nodes.new('ShaderNodeBsdfTransparent')
        glass.inputs[0].default_value = (.971,.98,.98,1)
        mix = nodes.new('ShaderNodeMixShader')
        mix.inputs[0].default_value = .942
        links.new(surface.outputs[0],mix.inputs[1])
        links.new(glass.outputs[0],mix.inputs[2])
        links.new(mix.outputs[0],nodes['Material Output'].inputs['Surface'])
        inp['Metallic'].default_value = .87
        inp['Roughness'].default_value = .096
    return mat

materials = {key:material(key,info) for key,info in study['materials'].items()}
def shape(name,vertices,faces,zone,mat):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices,[],faces)
    mesh.update()
    mesh.materials.append(mat)
    return put(name,mesh,zone)

for part in study['pieces']:
    key,zone = part['key'],part['zone']
    vertices = np.array(part['coords']).reshape(-1,3)
    ix = np.rint(part['indices']).astype('int32').reshape(-1,3)
    obj = shape(key,vertices.tolist(),ix.tolist(),zone,materials[key])
    mesh = obj.data
    mapping = mesh.uv_layers.new()
    mapping.data.foreach_set('uv',np.array(part['tex'],dtype='float32').reshape(-1,2)[ix].ravel())
    if zone=='Fittings':
        mesh.shade_smooth()
    elif zone=='Villa':
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.00007)
        for f in bm.faces:
            f.smooth = True
        for e in bm.edges:
            if not e.is_manifold or e.calc_face_angle(0)>.66:
                e.smooth=False
        bm.to_mesh(mesh)
        bm.free()
        if key in ['beam','timber','brass','bronze','ceramic','deck','plaster']:
            bev = obj.modifiers.new('Eased corners','BEVEL')
            bev.width=.0043
            bev.segments=2
            bev.harden_normals=True

# The surrounding terrain uses the browser's metre samples. Keep distant
# vegetation inexpensive in this interior view by reusing three tree silhouettes.
land = study['land']
n = study['segments']
grass = material('Meadow',dict(color=(.49,.81,.48),texture='grass_ground.webp'))
faces = [(i,i+n,i+n+1-(n if i%n==n-1 else 0),i+1-(n if i%n==n-1 else 0)) for i in range(len(land)-n)]
terrain = shape('Terraces and skyline',land,faces,'Surroundings',grass)
terrain.data.shade_smooth()
mapping = terrain.data.uv_layers.new()
mapping.data.foreach_set('uv',[v*.164 for loop in terrain.data.loops for v in land[loop.vertex_index][:2]])
high = material('Haze',dict(color=(.83,.99,.898),texture='valley.jpg'))
high.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value=(.123,.178,.214,1)
high.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=.59
far = material('Highlands',dict(color=(.89,.98,.971),texture='himalaya.jpg'))
far.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value=(.196,.275,.342,1)
far.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=1.15
terrain.data.materials.append(high)
terrain.data.materials.append(far)
east,south = study['origin']
for face in terrain.data.polygons:
    if face.index<n*90:
        continue
    distant=face.index>=n*139
    face.material_index=2 if distant else 1
    for loop in face.loop_indices:
        x,y,_=land[terrain.data.loops[loop].vertex_index]
        x+=east
        y-=south
        mapping.data[loop].uv = (.5+x/92160,(40320+y)/86400) if distant else (.5+x/15360,.5+y/15360)

rng = Random(329)
foliage = [material('Canopy',dict(color=(.049,.122,.025))),material('Leaves',dict(color=(.137,.22,.037)))]
for j in range(3):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm,cap_ends=True,segments=7,radius1=.017,radius2=.006,depth=.75)
    bmesh.ops.translate(bm,verts=list(bm.verts),vec=Vector((0,0,.34)))
    for i in range(38):
        a = i*2.399
        h = rng.uniform(.42,.92)
        r = rng.uniform(.04,.245)*(1.24-h*.6)
        middle = Vector((r*cos(a),r*sin(a),h))
        vs = bmesh.ops.create_icosphere(bm,subdivisions=2,radius=.093+rng.random()*.046)['verts']
        for v in vs:
            v.co=middle+v.co*rng.uniform(.81,1.14)
            for f in v.link_faces:
                f.material_index = 1+int(rng.random()<.18)
                f.smooth=True
    mesh = bpy.data.meshes.new('Broadleaf')
    bm.to_mesh(mesh)
    bm.free()
    for mat in [materials['beam'],*foliage]:
        mesh.materials.append(mat)
    for x,y,z,h,a in study['trees'][j::3]:
        obj = put('Broadleaf',mesh,'Surroundings')
        obj.location=(x,y,z)
        obj.rotation_euler.z = a
        obj.scale=(h,h,h)

def lamp(name,xyz,kind,power,colour,size,aim=None):
    bulb = bpy.data.lights.new(name,kind)
    bulb.energy = power
    bulb.color = colour
    ob = put(name,bulb,'Light study')
    ob.location=xyz
    if kind=='SUN':
        bulb.angle=size
    elif kind=='AREA':
        bulb.shape='DISK'
        bulb.size=size
    else:
        bulb.shadow_soft_size=size
    if aim:
        ob.rotation_euler=(Vector(aim)-ob.location).to_track_quat('-Z','Y').to_euler()
    return ob
lamp('Late sun',(-9,-3.39,4.1),'SUN',4.11,(1,.793,.534),.051,(0,0,0))
lamp('Window fill',(-2.69,.87,1.97),'AREA',258,(1,.854,.697),2.4,(.4,1.7,.51))
lamp('Sky fill',(2.66,1.9,1.88),'AREA',121,(.728,.841,1),2.22,(0,1.45,1))
lamp('Entrance bounce',(0,-3.88,2.36),'AREA',88,(1,.88,.76),2.8,(0,2,.79))
lamp('Basket glow',(0,0,1.921),'POINT',27,(1,.612,.321),.19)
for s in [-1,1]:
    lamp('Reading light',(s*1.42,3.145,1.05),'POINT',15,(1,.544,.217),.127)
cam = put('Villa interior',bpy.data.cameras.new('Interior study'),'Light study')
cam.location=(0,-3.486,1.392)
cam.rotation_euler=(Vector((0,1.49,1.276))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.lens = 23.2
cam.data.clip_end = 87000
cam.data.dof.use_dof = True
cam.data.dof.focus_distance = 5.05
cam.data.dof.aperture_fstop = 2.6
scene.camera = cam
scene.render.filepath = str(out/('Villa draft.jpg' if draft else 'Astam Villa.jpg'))
if not draft:
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            area.spaces.active.region_3d.view_perspective='CAMERA'
            area.spaces.active.overlay.show_overlays=False
            area.spaces.active.shading.color_type='MATERIAL'
    bpy.ops.file.pack_all()
    for image in bpy.data.images:
        if image.source=='FILE' and image.filepath:
            assert image.packed_file is not None, image.name
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'Astam Villa.blend'),compress=True)
bpy.ops.render.render(write_still=True)
