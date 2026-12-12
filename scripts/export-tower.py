"""blender -b --factory-startup --python-exit-code 1 -P scripts/export-tower.py

Use the web model itself so that tier, arch and roof profiles stay in sync.
The standalone architectural study omits the fictional propulsion assembly.
"""
import json
import os
import subprocess
from pathlib import Path
import bpy
from mathutils import Vector

root = Path(__file__).resolve().parents[1]
out = root / os.environ.get('PAGODAX_TOWER_DIR','artwork-source')
out.mkdir(parents=True,exist_ok=True)
source = """
import {createTower} from './src/tower.js';
const body=createTower({}).group.getObjectByName('seven-complete-storeys');
const meshes=body.children.map(({name,geometry:g,position})=>({
  name, origin:position.toArray(), coords:Array.from(g.attributes.position.array),
  index:Array.from(g.index.array), tone:g.attributes.color && Array.from(g.attributes.color.array)
}));
console.log(JSON.stringify(meshes));
"""
meshes = json.loads(subprocess.check_output(['node','--input-type=module','-e',source],cwd=root))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'NONE'
scene.render.engine = 'CYCLES'
scene.cycles.samples = 8
scene.cycles.use_denoising = False
scene.render.resolution_x, scene.render.resolution_y = 1200,1600
scene.render.resolution_percentage = 100
scene.render.filepath = str(out / 'dayanta.png')
scene.view_settings.view_transform = 'Standard'
scene.world = bpy.data.worlds.new('Rice paper')
scene.world.use_nodes = True
bg = scene.world.node_tree.nodes.get('Background')
bg.inputs[0].default_value = (.89,.855,.752,1)
bg.inputs[1].default_value = 1
material = bpy.data.materials.new('Ink and ochre')
material.use_nodes = True
nodes = material.node_tree.nodes
links = material.node_tree.links
color = nodes.new('ShaderNodeVertexColor')
color.layer_name = 'Pigment'
color.location = (-500,200)
emission = nodes.new('ShaderNodeEmission')
emission.location = (20,200)
links.new(color.outputs[0], emission.inputs[0])
texture = nodes.new('ShaderNodeTexNoise')
texture.inputs['Scale'].default_value = 4
texture.inputs['Detail'].default_value = 5
texture.location = (-710,-110)
coord = nodes.new('ShaderNodeTexCoord')
coord.location = (-960,-110)
links.new(coord.outputs['Object'],texture.inputs['Vector'])
contrast = nodes.new('ShaderNodeMapRange')
contrast.inputs['To Min'].default_value = .45
contrast.inputs['To Max'].default_value = 1.55
contrast.location = (-410,-120)
links.new(texture.outputs[0],contrast.inputs[0])
links.new(contrast.outputs[0],emission.inputs[1])
links.new(emission.outputs[0],nodes.get('Material Output').inputs[0])
nodes.remove(nodes.get('Principled BSDF'))

def convert(x,y,z):
    return x*.16,-z*.16,y*.16

def smooth(a,b,v):
    v=max(0,min(1,(v-a)/(b-a)))
    return v*v*(3-2*v)

key = Vector((-.4,-1,.68)).normalized()
for part in meshes:
    raw,idx = part['coords'],part['index']
    verts = [convert(*raw[i:i+3]) for i in range(0,len(raw),3)]
    faces = [idx[i:i+3] for i in range(0,len(idx),3)]
    mesh = bpy.data.meshes.new(part['name'])
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    colors = mesh.color_attributes.new(name='Pigment',type='FLOAT_COLOR',domain='POINT')
    for v in mesh.vertices:
        tone = part['tone'][3*v.index] if part.get('tone') else .17
        light = smooth(-.15,.85,key.dot(v.normal))
        value = min(1,tone*(.38+.62*light))
        pigment = Vector((.17,.21,.19)).lerp(Vector((.78,.592,.36)),smooth(.18,.72,value))
        rgb = Vector((.005,.014,.017)).lerp(pigment,value)
        colors.data[v.index].color = (*rgb,1)
    obj = bpy.data.objects.new(part['name'],mesh)
    obj.location = convert(*part['origin'])
    scene.collection.objects.link(obj)
    mesh.materials.append(material)

bpy.ops.object.camera_add(location=(56,-135,44))
cam = scene.camera = bpy.context.object
cam.rotation_euler = (Vector((0,0,32))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.type='ORTHO'
cam.data.ortho_scale=73
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        area.spaces.active.region_3d.view_perspective='CAMERA'
        area.spaces.active.shading.color_type='VERTEX'
        area.spaces.active.shading.light='FLAT'
        area.spaces.active.overlay.show_overlays=False
assert len([obj for obj in scene.objects if obj.type=='MESH'])==13
bpy.ops.wm.save_as_mainfile(filepath=str(out / 'dayanta.blend'),compress=True)
bpy.ops.render.render(write_still=True)
