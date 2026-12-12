"""blender -b --factory-startup -P scripts/landscape.py
cwebp -q 92 /tmp/changan.png -o public/assets/changan.webp
"""
import bpy
from math import pi, sin, exp
from mathutils import noise

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 4
scene.cycles.use_denoising = False
scene.render.resolution_x, scene.render.resolution_y = 2040, 1536
scene.render.resolution_percentage = 100
scene.render.filepath = '/tmp/changan.png'
scene.view_settings.view_transform = 'Standard'
scene.world = bpy.data.worlds.new('Paper')
scene.world.use_nodes = True
scene.world.node_tree.nodes.get("Background").inputs[0].default_value = (1,1,1,1)
scene.world.node_tree.nodes.get("Background").inputs[1].default_value = 1
bpy.ops.object.camera_add(location=(0, -1800, 0), rotation=(pi/2, 0, 0))
scene.camera = bpy.context.object
scene.camera.data.type = 'ORTHO'
scene.camera.data.ortho_scale = 2040
scene.camera.data.clip_end = 5000

# Five ridges. Bake raking light and valley fog into one ink-density map.
for layer in range(5):
    verts, faces, values = [], [], []
    nx, ny = 680, 82
    for j in range(ny):
        y = j * 3
        for i in range(nx + 1):
            x = i * 3 - 1020
            ridge = 216 - layer * 69 + abs(x) * .19
            ridge += 72*sin(x*.007+layer*4) + 31*sin(x*.019-layer)
            ridge -= 235*exp(-(x/350)**2)
            n = noise.fractal((x/126, y/165, layer*5.1), .88, 2.13, 7)
            z = ridge + n*123 - (y-200)**2*.010 - max(0, 40-y)*17
            verts.append((x, y-layer*275, z))
            values.append((ridge-z, z))
            if i and j:
                a = len(verts)-1
                faces.append((a-nx-2,a-nx-1,a,a-1))
    mesh = bpy.data.meshes.new('Ridge')
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    tone = mesh.color_attributes.new(name='Ink', type='FLOAT_COLOR', domain='POINT')
    for v, (depth, z) in zip(mesh.vertices, values):
        light = max(0, v.normal.dot((.8 if v.co.x<0 else -.8, -.2, .45)))
        fog = min(1,max(0,(depth+25)/205))
        c = (.64-.145*layer) * (.69+.38*light) + fog*.16
        tone.data[v.index].color = (c,c,c,1)
    obj = bpy.data.objects.new('Chang’an %d'%layer, mesh)
    scene.collection.objects.link(obj)
    mat = bpy.data.materials.new('Ink wash')
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    attr = nodes.new('ShaderNodeVertexColor')
    attr.layer_name = 'Ink'
    emission = nodes.new('ShaderNodeEmission')
    mat.node_tree.links.new(attr.outputs[0], emission.inputs[0])
    mat.node_tree.links.new(emission.outputs[0], nodes.get('Material Output').inputs[0])
    mesh.materials.append(mat)
bpy.ops.wm.save_as_mainfile(filepath='/tmp/changan.blend')
bpy.ops.render.render(write_still=True)
