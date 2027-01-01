"""Generate original surface studies for GB with Blender 4.3.
blender -b -t 6 --factory-startup -P craft.py -- seal   (or paper)
"""
import bpy as b, sys, math, mathutils, random
from pathlib import Path
from math import sin, cos, pi
kind = sys.argv[-1]
output = Path(__file__).parent
random.seed(43)
b.ops.wm.read_factory_settings(use_empty=True)
s = b.context.scene
s.render.engine = 'CYCLES'
s.cycles.device = 'CPU'
s.cycles.samples = 12 if kind == 'seal' else 3
s.cycles.use_denoising = False
s.cycles.max_bounces = 3
s.render.resolution_percentage = 100
s.render.film_transparent = True
s.render.image_settings.file_format = 'WEBP'
s.render.image_settings.quality = 94 if kind=='seal' else 88
s.render.image_settings.color_mode = 'RGBA'
s.render.filepath = str(output / (kind+'.webp'))
s.view_settings.view_transform = 'AgX' if kind=='seal' else 'Standard'
if kind=='seal': s.view_settings.look = 'AgX - Medium High Contrast'
s.world = b.data.worlds.new("Atelier")
s.world.color = (.27,.21,.15)
b.ops.object.camera_add(location=(0,0,6))
cam=s.camera=b.context.object
cam.data.type='ORTHO'
cam.data.ortho_scale=2.1 if kind=='seal' else 2
cam.rotation_euler=(0,0,0)
def light(pos,r,g,bv,p,w,h):
    b.ops.object.light_add(type='AREA',location=pos)
    o=b.context.object
    o.rotation_euler=(-o.location).to_track_quat('-Z','Y').to_euler()
    d=o.data; d.shape='RECTANGLE';d.energy=p; d.size=w;d.size_y=h;d.color=r,g,bv
def mat(name):
    global tree,add,link,uv,bsdf
    m=b.data.materials.new(name);m.use_nodes=True
    tree=m.node_tree;add=tree.nodes.new;link=tree.links.new
    uv=add('ShaderNodeTexCoord').outputs['Object']
    bsdf=tree.nodes.get('Principled BSDF')
    return m
def setv(target,x):
    if isinstance(x,b.types.NodeSocket):link(x,target)
    else: target.default_value=x
def mathn(op,x,y=0):
    t=add('ShaderNodeMath');t.operation=op
    setv(t.inputs[0],x);setv(t.inputs[1],y)
    return t.outputs[0]
def mul(x,y):return mathn('MULTIPLY',x,y)
def plus(x,y):return mathn('ADD',x,y)
def noise(scale,d=3,r=.65,warp=0,u=None):
    n=add('ShaderNodeTexNoise')
    link(uv if u==None else u,n.inputs['Vector'])
    for k,v in zip(['Scale','Detail','Roughness','Distortion'],[scale,d,r,warp]):setv(n.inputs[k],v)
    return n.outputs[0]
def ramp(inp,stops):
    n=add('ShaderNodeValToRGB')
    link(inp,n.inputs[0])
    c=n.color_ramp;c.elements.remove(c.elements[-1])
    for i,(p,v) in enumerate(stops):
        t=c.elements.new(p) if i else c.elements[0];t.position=p;t.color=(*v,1)
    return n.outputs[0]
def bump(height,strength,dist):
    n=add('ShaderNodeBump')
    for k,v in zip(['Height','Strength','Distance'],[height,strength,dist]):setv(n.inputs[k],v)
    link(n.outputs[0],bsdf.inputs['Normal'])
def surf(m):
    b.context.object.data.materials.append(m)
    for f in b.context.object.data.polygons:f.use_smooth=True
if kind=='seal':
    s.render.resolution_x=s.render.resolution_y=640
    light((-1.4,1.3,1.3),1,.86,.54,145,1.61,.39)
    light((.63,-1.2,.64),1,.54,.18,86,.88,.18)
    light((1.26,.69,.36),1,.70,.34,62,.13,.68)
    light((-.20,.15,2.1),1,.78,.42,14,.32,.4)
    gold=mat('Water gilding')
    setv(bsdf.inputs['Base Color'],(.93,.51,.092,1))
    setv(bsdf.inputs['Metallic'],.975);setv(bsdf.inputs['Roughness'],plus(.133,mul(.27,noise(11))))
    bump(plus(noise(69,3),mul(.47,noise(14,2))),.51,.006)
    ebony=mat('Burnished walnut')
    setv(bsdf.inputs['Base Color'],ramp(plus(mul(.7,noise(6,5,.69,1.9)),mul(.3,noise(128))),[(.26,(.001,.0006,.0001)),(.54,(.008,.003,.0015)),(.7,(.045,.014,.002))]))
    setv(bsdf.inputs['Roughness'],.68);setv(bsdf.inputs['Metallic'],.77)
    bump(plus(noise(107),mul(.17,noise(14))),.34,.005)
    b.ops.mesh.primitive_cylinder_add(vertices=224,radius=.968,depth=.069,location=(0,0,0));surf(ebony)
    mod=b.context.object.modifiers.new('bevel','BEVEL');mod.width=.033;mod.segments=7
    for radius,thin,height in [(.982,.014,.034),(.951,.026,.057),(.908,.006,.047),(.892,.003,.049)]:
        b.ops.mesh.primitive_torus_add(major_segments=260,minor_segments=24,major_radius=radius,minor_radius=thin,location=(0,0,height));surf(gold)
    for i in range(172):
        a=2*pi*i/172
        b.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=.0095,location=(.916*sin(a),.916*cos(a),.053))
        surf(gold)
else:
    s.render.resolution_x=1728;s.render.resolution_y=1344
    b.ops.mesh.primitive_plane_add(size=2.001)
    m=mat('Vellum')
    # Fine and coarse fibres, dry age marks, fine speckle and uneven cracks.
    grain=noise(373,2,.75,.19); cloud=noise(2.6,6,.76,.36)
    wash=noise(9,8,.77,1.6); fibres=noise(105,4,.78,1.6)
    a=add('ShaderNodeVectorMath');a.operation='ADD'
    link(uv,a.inputs[0]);setv(a.inputs[1],mul(.054,noise(14,6,.58,1.4)))
    cell=add('ShaderNodeTexVoronoi');cell.feature='DISTANCE_TO_EDGE'
    link(a.outputs[0],cell.inputs[0]);cell.inputs['Scale'].default_value=9
    crack=mathn('MAXIMUM',0,plus(1,mul(-28,cell.outputs['Distance'])))
    crack=mul(crack,mathn('MAXIMUM',0,plus(1.05,mul(-2,noise(6,3)))))
    fox=mathn('MAXIMUM',0,plus(.355,mul(-1,noise(12,7,.6,.35))))
    grit=mathn('MAXIMUM',0,plus(.32,mul(-1,noise(151,3,.6,1))))
    value=plus(mul(.32,cloud),plus(mul(.26,wash),plus(mul(.22,grain),mul(.20,fibres))))
    value=plus(value,plus(mul(-1.6,fox),plus(mul(-1.7,grit),mul(-.47,crack))))
    col=ramp(value,[(.06,(.085,.03,.008)),(.28,(.28,.136,.047)),(.39,(.52,.318,.142)),(.51,(.78,.576,.322)),(.64,(.98,.83,.59)),(.82,(1,.91,.72))])
    em=add('ShaderNodeEmission');link(col,em.inputs[0]);link(em.outputs[0],tree.nodes.get('Material Output').inputs[0])
    surf(m)
b.ops.render.render(write_still=True)
