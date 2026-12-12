"""Build the four-sided Chang'an set. Run Blender -b --factory-startup -P scripts/launchpad.py.
Y is up in the web scene. Coordinates are relative to the landing pad centre.
Linked meshes become GPU instances on load. No external images are needed.
"""
import bpy
import random
from pathlib import Path
from math import sin, cos, pi
from mathutils import Vector

root = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
rng = random.Random(360)
tau = pi * 2
ink, slate, tile, stone, ash = '253638','445957','344746','a79c80','cec4a4'
red, gold, timber, lamp = '813f29','d7ab62','573d30','ffb44a'
material = bpy.data.materials.new('Rice paper')
material.use_nodes = True
vertex = material.node_tree.nodes.new('ShaderNodeVertexColor')
vertex.layer_name = 'Ink'
material.node_tree.links.new(vertex.outputs[0],material.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])

def point(p):
    x,y,z=p
    return (x,-z,y)

class Model:
    def __init__(self,name):
        self.name=name
        self.v,self.f,self.c=[],[],[]

    def poly(self,verts,color):
        idx=len(self.v)
        self.f.append(tuple(range(idx,idx+len(verts))))
        self.v.extend(point(p) for p in verts)
        col=tuple((v/255)**2.2 for v in bytes.fromhex(color))+(1.,)
        self.c.extend([col]*len(verts))

    def join(self,a,b,color):
        for i in range(len(a)):
            self.poly([a[i-1],b[i-1],b[i],a[i]],color)

    def box(self,x,y,z,w,h,d,col):
        ring=[(x+i*w/2,y,z+j*d/2) for i,j in ((-1,-1),(1,-1),(1,1),(-1,1))]
        top=[(a,y+h,c) for a,b,c in ring]
        self.join(ring,top,col)
        self.poly(top[::-1],col)
        self.poly(ring,col)

    def rod(self,a,b,r,col,n=6,end=None):
        a,b=Vector(a),Vector(b)
        axis=(b-a).normalized()
        u=axis.orthogonal().normalized()
        v=u.cross(axis)
        circle=[u*cos(i*tau/n)+v*sin(i*tau/n) for i in range(n)]
        low=[a+r*p for p in circle]
        high=[b+(r if end is None else end)*p for p in circle]
        self.join(low,high,col)
        self.poly(high[::-1],col)
        self.poly(low,col)

    def finish(self):
        mesh=bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.v,[],self.f)
        mesh.update()
        attr=mesh.color_attributes.new(name='Ink',type='FLOAT_COLOR',domain='POINT')
        for a,tone in zip(attr.data,self.c): a.color=tone
        mesh.materials.append(material)
        self.mesh=mesh
        return self

    def place(self,x,y,z,angle=0,scale=1):
        obj=bpy.data.objects.new(self.name,self.mesh)
        obj.location=point((x,y,z))
        obj.rotation_euler.z=angle
        obj.scale=(scale,scale,scale)
        scene.collection.objects.link(obj)

# Stone dais with a recessed bronze flame well, octagonal inlay and vents.
pad=Model('Terrace')
pad.box(0,-88,0,530,76,530,slate)
pad.box(0,-20,0,540,8,540,ash)
pad.box(0,-12,0,520,10,520,stone)
pad.box(0,-2,0,528,2,528,ash)
for i in range(-6,7):
    pad.box(i*40,0,0,.8,.30,523,stone)
    pad.box(0,0,i*40,523,.22,.8,stone)
for radius,y,h,c in [(174,.4,1,gold),(170,1.4,1,slate),(166,2.4,1,stone),(132,3.4,1,ink),
                     (125,4.4,1,gold),(121,5.4,1,slate),(92,6.4,1,ink)]:
    pad.rod((0,y,0),(0,y+h,0),radius,c,64)
pad.finish().place(0,0,0)
vent=Model('Vent')
vent.box(0,6,110,3,1.5,17,ink)
vent.box(0,3.5,159,2,1,9,ash)
vent.box(0,7.5,80,1.7,1,19,slate)
vent.finish()
for i in range(64): vent.place(0,0,0,tau*i/64)

side=Model('Balustrade')
for sign in [-1,1]:
    x=sign*163
    for y,h,w in [(0,6,10),(15,4,5),(28,5,7)]:
        side.box(x,y,252,186,h,w,ash)
    for i in range(7):
        xx=sign*(72+30*i)
        side.box(xx,1,252,8,34,8,stone)
        side.box(xx,34,252,10,3,10,ash)
        side.rod((xx,37,252),(xx,44,252),5,gold,6,2)
    for i in range(12):
        side.box(sign*(80+i*15),4,252,2.2,25,3,stone)
    side.rod((sign*72,5,253),(sign*72,-79,405),7,ash,8)
for i in range(1,14): side.box(0,-84,258.5+i*11,136,84-i*6,11,stone if i%2 else ash)
side.finish()
for i in range(4): side.place(0,0,0,i*pi/2)

def hall(tall):
    m=Model('Bell-tower' if tall else 'Hall')
    w=148 if tall else 248
    m.box(0,0,0,w+34,13,154,stone)
    m.box(0,13,0,w+42,5,158,ash)
    y=18
    for tier in range(3 if tall else 1):
        d=106-8*tier
        m.box(0,y,0,w-24,64,d-18,timber)
        for sign in [-1,1]:
            for i in range(6):
                x=(i-2.5)*(w-34)/6
                m.box(x,y+14,sign*(d/2-8),(w-34)/6-5,37,3,lamp)
                for j in [-1,0,1]: m.box(x+j*(w-34)/24,y+13,sign*(d/2-5),1.6,40,2,timber)
            for h in [22,42]: m.box(0,y+h,sign*(d/2-4),w-22,2,3,timber)
            for i in range(7):
                x=(i-3)*w/6
                m.rod((x,y,sign*d/2),(x,y+63,sign*d/2),4.4,red,8)
                m.box(x,y+54,sign*d/2,13,6,14,gold)
                m.box(x,y+60,sign*d/2,24,5,23,timber)
            for i in [-1,0,1]:
                m.box(sign*(w/2-10),y+15,i*23,6,34,17,lamp)
                m.box(sign*w/2,y,i*23,7,62,7,red)
        m.box(0,y+63,0,w+33,7,d+35,red)
        m.box(0,y+70,0,w+45,4,d+50,gold)
        # Four swept roof slopes with lifted corners, ridge tiles and rafters.
        def roof(s,t,face):
            a=w*.5+39-87*t
            b=(d*.5+38)*(1-t)
            h=y+76+52*t*t+17*s**6*(1-t)**2
            return [(a*s,h,b),(a,h,-b*s),(-a*s,h,-b),(-a,h,b*s)][face]
        for f in range(4):
            n=18 if f%2==0 else 10
            for j in range(n):
                s=j*2/n-1
                for k in range(4):
                    t=k/4
                    m.poly([roof(s,t,f),roof(s+2/n,t,f),roof(s+2/n,t+.25,f),roof(s,t+.25,f)],tile if j%2 else ink)
                p,q=roof(s,0,f),roof(s+2/n,0,f)
                m.poly([p,q,(q[0],q[1]-5,q[2]),(p[0],p[1]-5,p[2])],slate)
            for i in range(4): m.rod(roof(1,i/4,f),roof(1,(i+1)/4,f),3.4,slate,5)
        m.box(0,y+128,0,w-74,7,7,ink)
        for sign in [-1,1]:
            x=sign*(w*.5-40)
            m.rod((x,y+128,0),(x+sign*5,y+143,0),5,gold,6,2)
        y+=98
        w-=14
    return m.finish()

temple,bell=hall(False),hall(True)
garden=Model('Garden')
garden.box(0,-134,0,1510,49,1510,slate)
garden.box(0,-86,0,1506,3,1506,'778066')
# A single planar partition for the paths. Coplanar overlapping boxes
# flicker at the junctions outside all four flights of steps.
xs=[-750,-630,-566,-444,-70,70,444,566,630,750]
zs=[-750,-635,-551,-439,-70,70,439,551,635,750]
for x0,x1 in zip(xs,xs[1:]):
    for z0,z1 in zip(zs,zs[1:]):
        x,z=abs(x0+x1)/2,abs(z0+z1)/2
        axis=x<70 or z<70
        perimeter=(444<x<566 and z<635) or (439<z<551 and x<630)
        if axis or perimeter:
            garden.poly([(x0,-81,z0),(x0,-81,z1),(x1,-81,z1),(x1,-81,z0)],ash if axis else stone)
garden.finish().place(0,0,0)
bell.place(-640,-82,-231,.42,.69)
bell.place(590,-82,484,-.7,.57)
temple.place(0,-82,-625,0,1.47)
for s in [-1,1]:
    temple.place(421*s,-82,-578,.22*-s,.96)
    temple.place(645*s,-82,160,pi*.5,.8)
    temple.place(399*s,-82,628,pi,.7)
# A quay with a pair of halls on the opposite shore.
for x in [-590,590]:
    temple.place(x,-87,-1530,pi,.79)

# Lake, arched bridges, landing lanterns and gate walls.
water=Model('Lake')
water.box(0,-132,0,8000,2,8000,'668482')
water.finish().place(0,0,0)
bridge=Model('Jade bridge')
for j in range(24):
    z=740+j*27
    y=-85+72*sin(pi*j/23)
    bridge.box(0,y-17,z,106,17,27,stone)
    for s in [-1,1]:
        bridge.box(53*s,y,z,6,26,6,ash)
        if j<23:
            for dy in [12,24]:
                bridge.rod((53*s,y+dy,z),(53*s,-85+72*sin(pi*(j+1)/23)+dy,z+27),2,ash,4)
        if j%7==1: bridge.box(s*38,-136,z,14,y+130,14,slate)
# Stone abutment extends the last step onto the bank.
bridge.box(0,-143,1451,125,58,153,stone)
bridge.finish()
for i in [0,1,3]: bridge.place(0,0,0,i*pi/2)
lantern=Model('Silk lantern')
lantern.box(0,0,0,16,4,16,stone)
lantern.box(0,3,0,6,36,6,timber)
lantern.box(0,39,0,16,3,16,ink)
lantern.rod((0,42,0),(0,58,0),8,lamp,8)
lantern.rod((0,58,0),(0,66,0),14,tile,4,2)
lantern.finish()
for sign in [-1,1]:
    for i in range(7):
        lantern.place(sign*83,-81,405+i*53,0,.86)
    for j in [-1,1]: lantern.place(sign*233,0,j*233)
for i in range(18):
    a=(i+.5)*tau/18
    if abs(cos(a))>.18: lantern.place(529*cos(a),-81,529*sin(a))
wall=Model('Outer court')
wall.box(0,0,0,600,90,30,'9d805f')
wall.box(0,0,0,604,26,35,slate)
wall.box(0,90,0,618,9,48,ink)
wall.box(0,99,0,610,6,22,tile)
wall.finish()
for i in range(16):
    a=i*tau/16
    wall.place(1550*sin(a),-121,1550*cos(a),a,1.06)
    (bell if i%3==0 else temple).place(1550*sin(a),-31,1550*cos(a),a,.69)
    for j in range(4):
        b=a+j*.097
        r=rng.uniform(1820,2240)
        temple.place(r*sin(b),-65,r*cos(b),b,rng.uniform(.7,1.4))

# Distinct layered clusters of wind-bent pines and autumn foliage.
def tree(autumn):
    m=Model('Maple' if autumn else 'Pine')
    tones=['9d3f21','ba5224','cc7130','d59849'] if autumn else ['172f30','223c38','395449','516650']
    m.rod((0,0,0),(8,78,3),5,timber,6,3)
    m.rod((8,78,3),(-12,154,6),3,timber,6,1)
    for j in range(12):
        a=j*2.4
        y=63+j*8
        r= (35 if autumn else 58)*(1-.048*j)
        x,z=r*cos(a),r*sin(a)
        m.rod((8-(y-65)*.22,y,3),(x,y+18,z),2.3,timber,5,1)
        for k in range(4):
            cx=x+rng.uniform(-15,15)
            cz=z+rng.uniform(-15,15)
            cy=y+18+rng.uniform(-4,9)
            w=rng.uniform(14,32)
            ring=[(cx+w*cos(u*tau/9)*rng.uniform(.64,1.2),cy+rng.uniform(-4,4),cz+w*sin(u*tau/9)) for u in range(9)]
            for idx,p in enumerate(ring):
                m.poly([p,ring[idx-1],(cx,cy+(22 if autumn else 10),cz)],rng.choice(tones))
                m.poly([ring[idx-1],p,(cx,cy-6,cz)],tones[0])
    return m.finish()

pine,maple=tree(False),tree(True)
for i in range(138):
    x,z=rng.uniform(-727,727),rng.uniform(-727,727)
    if min(abs(x),abs(z))<105 or max(abs(x),abs(z))<315 or min(abs(abs(x)-505),abs(abs(z)-495))<60: continue
    if any(abs(x-o.location.x)<125 and abs(z+o.location.y)<105 for o in scene.objects if o.data in [temple.mesh,bell.mesh]): continue
    (maple if i%5==1 else pine).place(x,-83,z,rng.random()*tau,rng.uniform(.38,.94))
for i in range(138):
    a=rng.random()*tau
    r=rng.uniform(1420,2100)
    pine.place(r*sin(a),-129,r*cos(a),a,rng.uniform(.63,1.62))

boat=Model('Skiff')
boat.box(0,0,0,38,9,100,timber)
boat.box(0,9,0,34,22,48,stone)
boat.rod((0,31,-29),(0,31,29),23,ink,8)
for sign in [-1,1]:
    boat.rod((0,2,sign*43),(0,21,sign*78),17,timber,5,1)
boat.finish()
for x,z,a in [(937,364,.8),(-496,1104,2.3),(1102,-447,2.8)]: boat.place(x,-127,z,a)

# Keep the horizon closed from every azimuth. A low bank rises from the lake,
# hiding the backs of the outer courts and the edge of the water plane.
for layer in range(3):
    ridge=Model('Hillside '+str(layer))
    rings=[]
    for j in range(4):
        band=[]
        for i in range(288):
            a=i*tau/288
            r=1360+layer*990+j*304+rng.uniform(-45,45)
            height=140+layer*156+80*sin(7*a+layer)+66*cos(16*a)+rng.uniform(-48,48)
            y=[-149, -61, height, -160][j]
            if layer==0 and j==2: y=30+height*.13
            band.append((r*sin(a),y,r*cos(a)))
        rings.append(band)
    for j in range(3):
        ridge.join(rings[j],rings[j+1],['375449','254543','163538'][layer])
    ridge.finish().place(0,0,0)

rock=Model('Scholars rock')
rock.rod((0,-18,0),(3,12,-3),26,'495855',7,17)
rock.rod((3,12,-3),(-1,21,-6),17,'596659',7,9)
rock.finish()
for side in range(4):
    for i in range(39):
        a=side*pi/2
        x=rng.uniform(-750,750)
        if abs(x)<130: continue
        z=rng.uniform(743,785)
        rock.place(x*cos(a)+z*sin(a),-121,z*cos(a)-x*sin(a),i,rng.uniform(.62,2.38))
# A pair of raised, covered walks along the flanks.
walk=Model('Covered walk')
walk.box(0,0,0,88,7,52,stone)
for x in [-41,41]:
    for z in [-20,20]:
        walk.box(x,7,z,4,49,4,red)
        walk.box(x,49,z,9,5,8,gold)
for z in [-20,20]:
    walk.box(0,50,z,88,7,6,timber)
    walk.box(0,22,z,88,3,3,red)
    for i in range(9): walk.box(i*9-36,6,z,2,17,2,red)
for sign in [-1,1]:
    walk.poly([(-44,55,sign*33),(44,55,sign*33),(44,70,0),(-44,70,0)],tile)
    walk.box(0,53,sign*33,88,2,3,ink)
walk.box(0,69,0,88,3,4,slate)
walk.finish()
for i in range(6):
    walk.place(-690+i*88,-82,-422)
    walk.place(690-i*88,-82,-422)

out=root/'artwork-source'
out.mkdir(exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(out/'launchpad.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(root/'public/assets/launchpad.glb'),export_format='GLB',
    export_vertex_color='ACTIVE',export_normals=False,export_texcoords=False,export_cameras=False)
