"""Bakes the lift as one room: one camera, one set of lamps, everything lighting everything else.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/lift/render.py -- \
      <out dir> <inter .ttf> <desktop|phone> <state> [scale] [samples]

States: open (the page lights the car), shut (doors closed), dark (car lamps off, doors closed),
lit (only one button's lamp), up / down (a cap at rest and pressed).
Measurements come from src/data/panel.json, which the page also reads. One CSS pixel is one millimetre.
"""
import json, math, os, sys, time
import bpy, bmesh

OUT, FONT, VIEW, STATE, *rest = sys.argv[sys.argv.index('--') + 1:]
SCALE = float(rest[0]) if rest else 2
SAMPLES = int(rest[1]) if len(rest) > 1 else 512
L = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/data/panel.json')))[VIEW]
W, H = L['view']
DIST, DEPTH = L['camera'] / 1000, L['depth'] / 1000
OX0, OY0, OX1, OY1 = L['opening']
PX, PY, PW, PH = L['panel']
PHONE = VIEW == 'phone'
LAMP = STATE == 'lit'
CAR = {'dark': .14, 'lit': 0}.get(STATE, 1)

bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
S.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'METAL'; prefs.get_devices()
for d in prefs.devices: d.use = d.type == 'METAL'
S.cycles.device = 'GPU'; S.cycles.samples = SAMPLES; S.cycles.use_denoising = True
S.cycles.max_bounces = 10; S.cycles.sample_clamp_indirect = 8
S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGB'; S.render.image_settings.color_depth = '16'
S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'
S.world = bpy.data.worlds.new('w'); S.world.use_nodes = True
S.world.node_tree.nodes['Background'].inputs[1].default_value = 0


def mat(name, color, rough=.4, metal=0., emit=None, grain=None, coat=0., aniso=0., wavy=0., smudge=0.):
    m = bpy.data.materials.new(name); m.use_nodes = True
    t = m.node_tree; n = t.nodes; b = n['Principled BSDF']; link = t.links.new
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough; b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = .05
    if emit:
        b.inputs['Emission Color'].default_value = (*emit[0], 1); b.inputs['Emission Strength'].default_value = emit[1]
    if not (grain or wavy or smudge): return m
    co = n.new('ShaderNodeTexCoord')
    def noise(scale, detail=4):
        mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = scale
        nz = n.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 1; nz.inputs['Detail'].default_value = detail
        link(co.outputs['Object'], mp.inputs['Vector']); link(mp.outputs['Vector'], nz.inputs['Vector']); return nz.outputs['Fac']
    def ramp(src, lo, hi, a=.3, z=.7):
        r = n.new('ShaderNodeMapRange'); link(src, r.inputs['Value'])
        for k, v in zip(('From Min', 'From Max', 'To Min', 'To Max'), (a, z, lo, hi)): r.inputs[k].default_value = v
        return r.outputs['Result']
    def add(a, c):
        x = n.new('ShaderNodeMath'); x.operation = 'ADD'; link(a, x.inputs[0]); link(c, x.inputs[1]); return x.outputs[0]
    r = ramp(noise(grain or (300,) * 3), rough - .05, rough + .07)
    if smudge:  # where hands have been, the polish is duller
        r = add(r, ramp(noise((9, 9, 5), 8), 0, smudge, .45, .85))
    link(r, b.inputs['Roughness'])
    normal = None
    if wavy:  # sheet steel is never quite flat, which is what makes its reflections wander
        w = n.new('ShaderNodeBump'); w.inputs['Strength'].default_value = 1; w.inputs['Distance'].default_value = wavy
        link(noise((3.1, 3.1, 1.7), 1), w.inputs['Height']); normal = w.outputs['Normal']
    if grain:
        g = n.new('ShaderNodeBump'); g.inputs['Strength'].default_value = .10; g.inputs['Distance'].default_value = .00018
        link(noise(grain), g.inputs['Height'])
        if normal: link(normal, g.inputs['Normal'])
        normal = g.outputs['Normal']
    if normal: link(normal, b.inputs['Normal'])
    if aniso:
        b.inputs['Anisotropic'].default_value = aniso
        tg = n.new('ShaderNodeCombineXYZ'); tg.inputs[0 if grain[0] < grain[2] else 2].default_value = 1
        link(tg.outputs[0], b.inputs['Tangent'])
    return m


UPRIGHT, ACROSS = (1500, 1500, 5), (5, 1500, 1500)
STEEL = mat('steel', (.60, .60, .597), .30, 1, grain=UPRIGHT, aniso=.5, wavy=.0014, smudge=.05)
STEEL_X = mat('steel-x', (.60, .60, .597), .30, 1, grain=ACROSS, aniso=.5, wavy=.0010)
DOOR = mat('door', (.60, .60, .597), .27, 1, grain=UPRIGHT, aniso=.5, wavy=.0024, smudge=.05)
CAPM = mat('cap', (.80, .795, .785), .27, 1)
CHROME = mat('chrome', (.72, .72, .72), .12, 1)
ALU = mat('alu', (.50, .50, .50), .36, 1, grain=ACROSS)
BLACK = mat('black', (.008, .008, .008), .6)
# With the car lamps off the lettering is lit from behind.
INK = mat('ink', (.012, .012, .012), .55, emit=((1, .90, .76), .55) if STATE == 'dark' else None)
GLASS = mat('glass', (.006, .006, .007), .10, 0, coat=1)
PIXEL = mat('pixel', (.030, .024, .020), .4)
LENS = mat('lens', (.50, .48, .44), .35) if not LAMP else mat('lens', (.8, .4, .1), .4, emit=((1, .30, .035), 3.2))
LENS_OFF = mat('lens-off', (.50, .48, .44), .35)
FLOOR = mat('floor', (.030, .029, .028), .24, 0, coat=.2, smudge=.05)
WALL = mat('wall', (.49, .485, .475), .45)


def X(px): return (px - W / 2) / 1000
def Z(py): return (H / 2 - py) / 1000


def box(x0, y0, x1, y1, front, back, m, bevel=0.):
    """A block given in page pixels, with `front` and `back` in metres (positive is towards the landing)."""
    size = ((x1 - x0) / 1000, back - front, (y1 - y0) / 1000)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(X((x0 + x1) / 2), (front + back) / 2, Z((y0 + y1) / 2)))
    o = bpy.context.object; o.scale = size; bpy.ops.object.transform_apply(location=True, rotation=False, scale=True)
    if bevel:
        md = o.modifiers.new('b', 'BEVEL'); md.width = bevel; md.segments = 4; md.harden_normals = True; bpy.ops.object.shade_smooth()
    o.data.materials.append(m); return o


def lathe(profile, m, px, py, seg=128, y=0.):
    bm = bmesh.new()
    vs = [bm.verts.new((r, -h, 0)) for r, h in profile]
    es = [bm.edges.new((vs[i], vs[i + 1])) for i in range(len(vs) - 1)]
    bmesh.ops.spin(bm, geom=vs + es, axis=(0, 1, 0), cent=(0, 0, 0), angle=2 * math.pi, steps=seg)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('l'); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new('l', me); o.location = (X(px), y, Z(py)); S.collection.objects.link(o)
    o.data.materials.append(m); return o


FACE = bpy.data.fonts.load(FONT)
def text(s, px, py, size, front, align='CENTER', m=INK):
    c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.font = FACE; c.size = size / 1000
    c.align_x = align; c.resolution_u = 8
    o = bpy.data.objects.new('t', c); S.collection.objects.link(o)
    o.rotation_euler = (math.pi / 2, 0, 0)
    o.location = (X(px), -front, Z(py + size * .363))  # centred on the capitals
    c.materials.append(m); return o


def bell(px, py, front):
    c = bpy.data.curves.new('b', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'
    def poly(pts):
        s = c.splines.new('POLY'); s.points.add(len(pts) - 1); s.use_cyclic_u = True
        for p, (x, y) in zip(s.points, pts): p.co = (x / 1000, y / 1000, 0, 1)
    half = [(0, 7.6), (.9, 7.3), (1, 6.4), (3, 5.4), (4.3, 3.6), (4.7, 1.2), (4.9, -1.6), (6.4, -3.6), (6.2, -4.4)]
    poly(half + [(-x, y) for x, y in reversed(half[1:])])
    poly([(2 * math.cos(a), -5.3 + 2 * math.sin(a)) for a in [math.pi + i * math.pi / 14 for i in range(15)]])
    o = bpy.data.objects.new('b', c); S.collection.objects.link(o)
    o.rotation_euler = (math.pi / 2, 0, 0); o.location = (X(px), -front, Z(py)); c.materials.append(INK)


FR = -.012 if PHONE else 0.  # the phone's panel stands a little proud of the wall
def button(px, py, legend, lens, sunk=0.):
    lathe([(.0194, -.002), (.0194, .0012), (.0200, .0018), (.0222, .0018), (.0229, .0010), (.0231, 0)], CHROME, px, py, y=FR)
    lathe([(.0172, .0002), (.0175, .0021), (.0180, .0025), (.0187, .0025), (.0192, .0021), (.0194, .0002)], lens, px, py, y=FR)
    lathe([(0, -.0004), (.0174, -.0004), (.0174, .0002)], BLACK, px, py, y=FR)
    t = .0032 - sunk
    lathe([(0, t - .0005), (.008, t - .0004), (.0140, t), (.0156, t - .0001), (.0165, t - .0009), (.0168, -.0004)], CAPM, px, py, y=FR)
    if legend == 'bell': bell(px, py, t - .0002 - FR)
    else: text(legend, px, py, 15.5, t - .0002 - FR)


def panel():
    dx, dy, dw, dh, pitch = L['display']
    dx += PX; dy += PY
    r = lambda g, f, b, m, bv: box(dx - dw / 2 - g, dy - dh / 2 - g, dx + dw / 2 + g, dy + dh / 2 + g, FR + f, FR + b, m, bv)
    r(1.6, -.0010, .004, CHROME, .0009); r(0, -.0014, .004, GLASS, .0008)
    # The unlit lamps behind the glass: 17 across, 9 down.
    for i in range(17):
        for j in range(9):
            lathe([(0, .0018), (pitch * .00037, .0018)], PIXEL, dx + (i - 8) * pitch, dy + (j - 4) * pitch, 16, FR)
    first = True
    for code, (x, y) in L['buttons'].items():
        lamp = LENS if code == '25' else LENS_OFF
        button(PX + x, PY + y, code, lamp, .0018 if code == '25' and STATE == 'down' else 0.)
    for word, (x, y) in L['labels'].items(): text(word, PX + x, PY + y, 12.5, .00012 - FR)
    x, y = L['bell']; button(PX + x, PY + y, 'bell', LENS_OFF)
    x, y = PX + L['key'][0], PY + L['key'][1]  # a key switch; it stands upright when the lamps are on
    lathe([(0, .0030), (.0150, .0030), (.0168, .0020), (.0174, 0)], CHROME, x, y, y=FR)
    lathe([(0, .0036), (.0098, .0036), (.0106, .0030)], CAPM, x, y, y=FR)
    a, b = (6.6, 1.1) if STATE == 'dark' else (1.1, 6.6)
    box(x - a, y - b, x + a, y + b, FR - .0037, FR, BLACK)
    x, y = PX + L['speaker'][0], PY + L['speaker'][1]  # the speaker is only holes drilled in the panel
    for i in range(-4, 5):
        for j in range(-4, 5):
            u, v = (i + (j % 2) * .5) * 4.4, j * 3.81
            if math.hypot(u, v) < 17.4:
                lathe([(0, .00006), (.00118, .00006)], BLACK, x + u, y + v, 20, FR)
                lathe([(.00118, .00006), (.00140, .00022), (.00158, 0)], CHROME, x + u, y + v, 20, FR)
    lathe([(0, .0011), (.0009, .0009), (.0016, .0002), (.0016, -.0002)], LENS_OFF, x + 26, y, 32, FR)  # comes on with the sound
    lathe([(.0016, -.0002), (.0017, .0005), (.0023, .0005), (.0025, 0)], CHROME, x + 26, y, 32, FR)


def room():
    t = DEPTH
    box(-500, -260, OX1 - .6, OY0, 0, t, STEEL_X, .0011)                    # over the doors
    box(-500, OY0 + .6, OX0, OY1, 0, t, STEEL, .0011)                       # left of them
    box(OX1, -260, W + 500, OY1, 0, t, STEEL, .0011)                        # right, where the panel is
    if PHONE: box(-300, PY, W + 300, H + 300, FR, 0, STEEL_X, .0016)
    fy = OY1 + (1000 if PHONE else 0)
    box(-600, fy, W + 600, fy + 40, -1.9, 0, FLOOR)
    for i in range(7): box(-600, OY1, W + 600, OY1 + 8, .001 + i * .0065, .0055 + i * .0065, ALU, .0006)
    box(-600, fy + 3, W + 600, fy + 20, 0, .30, BLACK)
    mid = (OX0 + OX1) / 2
    if STATE in ('open', 'up', 'down'):
        glow = mat('page', (.9, .9, .9), .9, emit=((.96, .98, 1), 1.5))
        box(-200, -100, W + 200, fy + 3, t + .012, t + .02, glow)
    else:
        for a, b in ((-300, mid - .7), (mid + .7, W + 300)): box(a, -200, b, fy - 1.5, t + .005, t + .035, DOOR, .0016)
        box(mid - 3, -200, mid + 3, fy, t + .012, t + .03, BLACK)
    # The rest of the car, which is only ever seen reflected.
    lo, hi, back = -260, W + 130, -1.55
    if PHONE: lo, hi = -330, W + 330
    top = -300
    box(lo - 20, top, lo, fy, back, 0, WALL); box(hi, top, hi + 20, fy, back, 0, WALL)
    box(lo, top, hi, fy, back - .02, back, WALL)
    box(lo, fy - 420, hi, fy - 385, back + .04, back + .07, CHROME, .01)
    box(lo, top - 10, hi, top, back, 0, mat('ceiling', (.55, .54, .52), .6))
    if CAR:
        warm = mat('lamp', (0, 0, 0), emit=((1, .955, .89), 13 * CAR))
        n = 2 if PHONE else 4
        for i in range(n):
            c = lo + (hi - lo) * (i + .5) / n
            for d in (-.34, -1.05): box(c - 62, top, c + 62, top + 6, d - .11, d + .11, warm)
        # Two upright strips on the back wall: they are the soft vertical highlights in the steel.
        strip = mat('strip', (0, 0, 0), emit=((1, .965, .91), 5 * CAR))
        for x in (lo + (hi - lo) * (.07 if PHONE else .16), lo + (hi - lo) * (.93 if PHONE else .84)): box(x - 26, top + 40, x + 26, fy - 20, back, back + .012, strip)
        if PHONE:  # the low panel would otherwise mirror nothing but shadow
            box(lo + 10, 780, hi - 10, 1640, back + .08, back + .09, mat('low', (0, 0, 0), emit=((1, .965, .91), .42 * CAR)))
        box(lo + 30, top + 1, hi - 30, top + 5, -.07, -.045, mat('cove', (0, 0, 0), emit=((1, .955, .89), 9 * CAR)))


room(); panel()
nx, ny, ns = L['name']; text('Cristian Crețu', nx, ny, ns, .00012, 'LEFT')

cam = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', cam); S.collection.objects.link(o); S.camera = o
eye = ((OX0 + OX1) / 2, H / 2)
cam.sensor_fit = 'HORIZONTAL'; cam.sensor_width = 36; cam.lens = 36 * DIST / (W / 1000); cam.clip_start = .01
cam.shift_x = (W / 2 - eye[0]) / W
o.location = (X(eye[0]), -DIST, 0); o.rotation_euler = (math.pi / 2, 0, 0)
R = S.render; R.resolution_x, R.resolution_y = round(W * SCALE), round(H * SCALE)
if STATE in ('lit', 'up', 'down'):  # only the neighbourhood of one button
    k = DIST / (DIST + FR); at = lambda p, c: c + (p - c) * k  # where that spot of the panel lands in the picture
    x, y = L['buttons']['25']; x, y = at(x + PX, eye[0]), at(y + PY, eye[1]); h = 40 if STATE == 'lit' else 30
    R.use_border = R.use_crop_to_border = True
    R.border_min_x, R.border_max_x = (x - h) / W, (x + h) / W
    R.border_min_y, R.border_max_y = 1 - (y + h) / H, 1 - (y - h) / H
R.filepath = f'{OUT}/{VIEW}-{STATE}.png'
t0 = time.time(); bpy.ops.render.render(write_still=True); print(f'BAKED {VIEW} {STATE} {time.time() - t0:.1f}s', flush=True)
