"""Build the low-poly fedora adventurer used by Volcano Isle.

Run headless:
  blender --background --python tools/make_adventurer.py

Writes:
  assets/adventurer.blend   (source model)
  assets/adventurer.json    (compact mesh data)
  assets/adventurer.js      (script-tag wrapper, works from file:// too)
"""
import bpy
import bmesh
import json
import math
import os
from mathutils import Matrix, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, 'assets')
os.makedirs(ASSETS, exist_ok=True)

parts = []


def new_part(name, parent, pivot, color):
    p = {'name': name, 'parent': parent, 'pivot': list(pivot), 'color': color, 'bm': bmesh.new()}
    parts.append(p)
    return p


def matrix_at(loc, scale=(1, 1, 1), rot=(0, 0, 0)):
    m = Matrix.Translation(Vector(loc))
    if rot[0]:
        m = m @ Matrix.Rotation(rot[0], 4, 'X')
    if rot[1]:
        m = m @ Matrix.Rotation(rot[1], 4, 'Y')
    if rot[2]:
        m = m @ Matrix.Rotation(rot[2], 4, 'Z')
    return m @ Matrix.Diagonal((scale[0], scale[1], scale[2], 1))


def add(part, kind, loc, scale=(1, 1, 1), rot=(0, 0, 0), **kw):
    """Add a softened primitive at world space, without touching earlier parts."""
    tmp = bmesh.new()
    if kind == 'cube':
        bmesh.ops.create_cube(tmp, size=1)
        bmesh.ops.bevel(tmp, geom=list(tmp.edges), offset=0.09, offset_type='OFFSET',
                        segments=2, profile=0.5, affect='EDGES')
    elif kind == 'sphere':
        bmesh.ops.create_icosphere(tmp, subdivisions=2, radius=kw.get('r', 1))
    elif kind == 'cylinder':
        bmesh.ops.create_cone(tmp, cap_ends=True, segments=16,
                              radius1=kw.get('r', 1), radius2=kw.get('r', 1),
                              depth=kw.get('depth', 1))
    elif kind == 'cone':
        bmesh.ops.create_cone(tmp, cap_ends=True, segments=14,
                              radius1=kw.get('r', 1), radius2=0.0,
                              depth=kw.get('depth', 1))
    elif kind == 'torus':
        bmesh.ops.create_torus(tmp, major_radius=kw.get('R', 4), minor_radius=kw.get('r', 0.7),
                               major_segments=20, minor_segments=7)
    else:
        raise ValueError(kind)
    bmesh.ops.transform(tmp, matrix=matrix_at(loc, scale, rot), verts=list(tmp.verts))
    mesh = bpy.data.meshes.new('_primitive_tmp')
    tmp.to_mesh(mesh)
    part['bm'].from_mesh(mesh)
    bpy.data.meshes.remove(mesh)
    tmp.free()


# Body: Blender is Z-up, character faces +Y. Blender -> Three is (x, z, -y).
torso = new_part('torso', None, (0, 0, 25), '#6b4a2b')
add(torso, 'cube', (0, 0, 25), (14, 8, 20))

shirt = new_part('shirt', 'torso', (0, 0, 25), '#d8c49a')
add(shirt, 'cube', (0, 4.3, 27), (8, 0.6, 12))

strap = new_part('strap', 'torso', (0, 0, 25), '#35220f')
add(strap, 'cube', (0, 4.7, 27), (2.2, 0.8, 24), rot=(0, math.radians(34), 0))

satchel = new_part('satchel', 'torso', (10, -1, 21), '#4a301d')
add(satchel, 'cube', (10, -1, 21), (7, 9, 12))

head = new_part('head', None, (0, 0, 38), '#b98a65')
add(head, 'sphere', (0, 0, 38), r=4.6)
add(head, 'cone', (0, 4.7, 37.4), r=1.3, depth=3.0, rot=(-math.pi / 2, 0, 0))

eyes = new_part('eyes', 'head', (0, 0, 38), '#1c1712')
for x in (-1.7, 1.7):
    add(eyes, 'sphere', (x, 4.0, 39.2), r=0.7)

hat = new_part('hat', 'head', (0, 0, 42), '#5a3a24')
add(hat, 'cylinder', (0, 0, 42), r=9.6, depth=1.3)
add(hat, 'cylinder', (0, 0, 46), r=6.2, depth=7.0)
add(hat, 'cone', (0, 0, 49.8), r=6.2, depth=1.2)

hat_band = new_part('hatBand', 'head', (0, 0, 43.2), '#2e1d12')
add(hat_band, 'cylinder', (0, 0, 43.2), r=6.5, depth=1.5)

for side, x in (('L', -8), ('R', 8)):
    arm = new_part('arm' + side, None, (x, 0, 34), '#6b4a2b')
    add(arm, 'cylinder', (x, 0, 26), r=2.8, depth=16)
    hand = new_part('hand' + side, 'arm' + side, (x, 0, 17.5), '#b98a65')
    add(hand, 'sphere', (x, 0, 17.5), r=2.4)

for side, x in (('L', -4), ('R', 4)):
    leg = new_part('leg' + side, None, (x, 0, 16), '#9c8b62')
    add(leg, 'cylinder', (x, 0, 8), r=3.2, depth=16)
    boot = new_part('boot' + side, 'leg' + side, (x, 0, 2), '#3a2718')
    add(boot, 'cube', (x, 2, 2), (7, 11, 4))

whip = new_part('whip', 'torso', (10, -4, 20), '#2e1d12')
add(whip, 'cylinder', (10, -4, 20), r=1.3, depth=8, rot=(0, math.pi / 2, 0))
add(whip, 'cone', (10, -8, 19), r=1.0, depth=5, rot=(math.pi / 2, 0, 0))


def to_three(v, pivot):
    return [round(v[0] - pivot[0], 3), round(v[2] - pivot[2], 3), round(-(v[1] - pivot[1]), 3)]


out_parts = []
for p in parts:
    bm = p['bm'].copy()
    bmesh.ops.triangulate(bm, faces=list(bm.faces))
    bm.verts.ensure_lookup_table()
    pivot = p['pivot']
    out_parts.append({
        'name': p['name'],
        'parent': p['parent'],
        'pivot': [round(pivot[0], 3), round(pivot[2], 3), round(-pivot[1], 3)],
        'color': p['color'],
        'v': [to_three(v.co, pivot) for v in bm.verts],
        'f': [[v.index for v in face.verts] for face in bm.faces]
    })

data = {'parts': out_parts}
json_text = json.dumps(data, separators=(',', ':'))

with open(os.path.join(ASSETS, 'adventurer.json'), 'w', encoding='utf-8') as fh:
    fh.write(json_text)
with open(os.path.join(ASSETS, 'adventurer.js'), 'w', encoding='utf-8') as fh:
    fh.write('window.ADVENTURER_MODEL = ' + json_text + ';\n')

# Save an editable .blend using full world-space coordinates.
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
for p in parts:
    mesh = bpy.data.meshes.new(p['name'])
    p['bm'].to_mesh(mesh)
    for face in mesh.polygons:
        face.use_smooth = True
    obj = bpy.data.objects.new(p['name'], mesh)
    bpy.context.collection.objects.link(obj)
    mat = bpy.data.materials.new(name=p['name'] + '_mat')
    mat.diffuse_color = tuple(int(p['color'][i:i + 2], 16) / 255 for i in (1, 3, 5)) + (1,)
    mesh.materials.append(mat)

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ASSETS, 'adventurer.blend'))
print('ADVENTURER_OK parts=%d bytes=%d' % (len(out_parts), len(json_text)))
