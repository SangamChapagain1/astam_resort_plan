"""Make the fitting library for the Astam walkthrough, in metres, with Blender 4.5.

Run Blender in background with --factory-startup --python tools/build_details.py.
Only the small GLB is served. The editable study stays in the outputs folder.
"""
from pathlib import Path
from math import sin, cos, pi, exp, sqrt, tau, copysign
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT.parent / 'outputs'
OUT.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.render.engine = 'CYCLES'
scene.cycles.samples = 32
bpy.context.preferences.filepaths.save_version = 0

def finish(name, hex_color, roughness=.54, metal=0, light=0):
    mat = bpy.data.materials.new(name)
    rgb = tuple((x/255)**2.2 for x in bytes.fromhex(hex_color))
    mat.diffuse_color = (*rgb, 1)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    surface = nodes.get('Principled BSDF')
    surface.inputs['Base Color'].default_value = mat.diffuse_color
    surface.inputs['Roughness'].default_value = roughness
    surface.inputs['Metallic'].default_value = metal
    if light:
        surface.inputs['Emission Color'].default_value = (*rgb, 1)
        surface.inputs['Emission Strength'].default_value = light
    mat.use_backface_culling = False
    return mat

cedar = finish('Honeywood','b27039',.51)
dark = finish('Walnut','744024',.55)
gold = finish('Gilt','e5aa5e',.33,.65)
brass = finish('Patina','826047',.42,.68)
black = finish('Forged','403430',.52,.62)
reed = finish('Cane','c78a46',.67)
paper = finish('Paper','ffbd75',.79,0,1.32)
rope = finish('Coir','dfb274',.85)
cloth = finish('Percale','fffbec',.94)
throw = finish('Jacquard','35615e',.93)
thread = finish('Fringe','efd5ab',.87)

# Model in the viewer's frame. The conversion below is a rigid rotation to Z up.
verts, faces, slots, uv, tint, parts = [], [], [], [], [], {}
def grid(mat, nu, nv, point, texture=None, shade=None, reverse=False):
    base = len(verts)
    for j in range(nv+1):
        t = j/nv
        for i in range(nu+1):
            s = i/nu
            x,y,z = point(s,t)
            verts.append((x,-z,y))
            u,v = texture(s,t) if texture else (s,t)
            uv.append((u,1-v))
            tint.append(shade(s,t) if shade else 1.)
            if i and j:
                k = base + (nu+1)*j + i
                face = (k-nu-2,k-nu-1,k,k-1)
                faces.append(face[::-1] if reverse else face)
                slots.append(mat)

def sweep(mat, path, radius, segments=20, sides=6, tone=1):
    points = [Vector(path(i/segments)) for i in range(segments+1)]
    frames = []
    # Transport an orthogonal frame along the curve, avoiding flips at knots.
    for j,p in enumerate(points):
        tangent = (points[min(j+1,segments)]-points[max(0,j-1)]).normalized()
        if not j:
            a = Vector((1,0,0)) if abs(tangent.x)<.9 else Vector((0,0,1))
        a = (a-a.dot(tangent)*tangent).normalized()
        b = tangent.cross(a)
        frames.append((a,b))
    def pos(s,t):
        i = round(t*segments)
        a,b = frames[i]
        r = radius(t) if callable(radius) else radius
        return points[i]+(cos(tau*s)*a+sin(tau*s)*b)*r
    grid(mat,sides,segments,pos,lambda s,t:(t*.65,s*.042),lambda s,t:tone)

def turned(mat, profile, n=24, x=0, z=0, flutes=None, phase=0):
    def pos(s,t):
        a = tau*s+phase
        r,h = profile[round(t*(len(profile)-1))]
        if flutes:
            r,h = flutes(r,h,a)
        return x+r*cos(a),h,z-r*sin(a)
    grid(mat,n,len(profile)-1,pos,lambda s,t:(s,t*.44))

def band(mat, r, y, h, x=0, z=0, n=24):
    turned(mat,[(r*.95,y-h/2),(r,y-h*.32),(r,y+h*.32),(r*.95,y+h/2)],n,x,z)

def complete(name, radius=.09):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    materials = list(dict.fromkeys(slots))
    for m in materials:
        mesh.materials.append(m)
    coords = mesh.uv_layers.new(name='Cloth and grain')
    for p,mat in zip(mesh.polygons, slots):
        p.use_smooth = True
        p.material_index = materials.index(mat)
    coords.data.foreach_set('uv',[a for l in mesh.loops for a in uv[l.vertex_index]])
    # Bake soft, contact-scale occlusion once in Blender. Only vertex colours
    # travel to the browser. No per-frame rays and no external texture files.
    tree = BVHTree.FromPolygons(verts,faces)
    samples = 18
    hemi = []
    for i in range(samples):
        r = sqrt((i+.5)/samples)
        hemi.append((r*cos(2.39996*i),r*sin(2.39996*i),sqrt(1-r*r)))
    colors = mesh.color_attributes.new(name='Occlusion',type='BYTE_COLOR',domain='POINT')
    values = []
    for v in mesh.vertices:
        n = v.normal
        a = n.orthogonal().normalized()
        b = n.cross(a)
        pt = v.co + n*.0011
        darkening = 0
        for u,w,h in hemi:
            hit = tree.ray_cast(pt,u*a+w*b+h*n,radius)[3]
            if hit is not None:
                darkening += 1-(hit/radius)**.8
        value = min(1.,max(.23,1-1.13*darkening/samples)*tint[v.index])
        values.extend((value,value,value,1.))
    colors.data.foreach_set('color',values)
    mesh.color_attributes.active_color = colors
    obj = bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    parts[name] = obj
    print(name, len(verts), 'vertices,', len(faces)*2, 'triangles')
    for array in (verts,faces,slots,uv,tint):
        array.clear()

def portal():
    # A shallow cusped opening beneath the existing lintel. The broad curved
    # shoulders carry a pair of relief flowers and a brass climbing stem.
    def arch(x):
        r = abs(x)
        return -.083-.093*r*r-.401*r**5-.038*abs(sin(3*pi*r))**.68
    def skin(s,t):
        x = 2*s-1
        return x,arch(x)*(1-t)+.016*t,.050
    grid(dark,96,5,skin,lambda s,t:(s*.75,skin(s,t)[1]*.4))
    grid(cedar,96,1,lambda s,t:(2*s-1,arch(2*s-1),-.048+.098*t),reverse=True)
    grid(dark,96,2,lambda s,t:(2*s-1,arch(2*s-1)*(1-t)+.016*t,-.048),reverse=True)
    for r,dy,d,material in [(.032,.003,.054,cedar),(.007,.035,.077,gold),(.011,.052,.063,cedar)]:
        sweep(material,lambda t:(2*t-1,arch(2*t-1)+dy,d),r,96,7)
    sweep(cedar,lambda t:(2*t-1,-.009,.059),.025,8,8)
    for side in [-1,1]:
        for x,y,r in [(.84,-.122,.086),(.633,-.088,.043)]:
            # Deep-cut curled petals with a domed brass centre.
            for j in range(8):
                a = j*pi/4
                def petal(s,t):
                    dx = r*(.105+.9*t)
                    dy = r*(.018+.316*sin(pi*t)**.64)*(s*2-1)
                    return side*x+dx*cos(a)-dy*sin(a),y+dx*sin(a)+dy*cos(a),.058+.026*sin(pi*t)*(.4+.6*sin(pi*s))
                grid(cedar if j%2 else gold,3,5,petal,reverse=True)
            grid(gold,12,4,lambda s,t:(side*x+.24*r*cos(t*pi/2)*cos(s*tau),
                                      y+.24*r*cos(t*pi/2)*sin(s*tau),.068+.025*t))
        sweep(gold,lambda t:(side*(.95-.046*t+.013*sin(t*3*pi)),-.368+.312*t,.067),.007,16,5)
        for j in range(5):
            y = -.338+j*.047
            x = .951-.007*j
            sweep(cedar,lambda t:(side*(x+(-1)**j*.032*t),y+.059*t,.067+.009*sin(pi*t)),
                  lambda t:.003+.014*sin(pi*t),6,5)
    complete('Portal',.083)

def bollard():
    turned(black,[(.004,0),(.112,0),(.118,.018),(.11,.041),(.086,.049),(.067,.061),
                  (.05,.096),(.043,.358),(.061,.402),(.107,.431),(.121,.461),(.008,.461)],12)
    for r,h in [(.088,.046),(.057,.097),(.053,.373),(.112,.432),(.118,.468),(.119,.699)]:
        band(brass if h<.4 else gold,r,h,.014,n=16)
    turned(paper,[(.002,.452),(.099,.464),(.109,.688),(.083,.701),(.002,.704)],16)
    for j in range(8):
        a = j*pi/4
        sweep(black,lambda t:((.106+.011*t)*cos(a),.455+.251*t,(.106+.011*t)*sin(a)),.009,2,5)
        for sign in [-1,1]:
            def bar(t):
                u = a+sign*.39*t
                return .112*cos(u),.469+.082*t,.112*sin(u)
            sweep(brass,bar,.005,4,4)
    # The copper roof turns up at the outer edge of each facet.
    def eave(r,h,a):
        return r,h+.023*(r/.204)**3*cos(a*4)
    turned(brass,[(.014,.684),(.197,.685),(.202,.703),(.151,.704),(.09,.729),(.034,.783),(.009,.788)],16,flutes=eave)
    turned(gold,[(.192,.689),(.205,.693),(.205,.702),(.19,.705)],16,flutes=eave)
    turned(gold,[(.041,.772),(.043,.791),(.027,.807),(.019,.819),(.012,.843),(.001,.854)],12)
    complete('Lantern')

def basket():
    # Thin rattan straps run in opposite helices over a warm paper shade.
    def rad(t):
        return .197-.096*t+.128*sin(pi*t)**.72
    turned(paper,[(.004,-.104),(.156,-.104),(.183,-.076),(.193,.025),(.158,.126),(.076,.192),(.004,.193)],28)
    for j in range(18):
        for direction in [-1,1]:
            def strip(s,t):
                a = tau*j/18+direction*(t-.5)*.809+(s-.5)*.066
                r = rad(t)+direction*.0031*cos(29.124*t-14.562)
                return r*cos(a),-.137+.369*t,-r*sin(a)
            grid(reed,1,16,strip,lambda s,t:(t,s*.08),lambda s,t:.77+.21*(.5+.5*sin(13*j+direction)))
    for t in [0,.038,.081,.87,.93,1]:
        band(cedar if t==0 or t==1 else reed,rad(t)+.005,-.137+.369*t,.016 if t in (0,1) else .009,n=32)
    turned(brass,[(.101,.231),(.102,.247),(.045,.254),(.031,.268),(.026,.288),(.004,.291)],24)
    band(gold,.202,-.143,.011,n=32)
    complete('Pendant')

def lamp():
    turned(brass,[(.001,0),(.127,0),(.128,.014),(.119,.023),(.077,.026),(.068,.041),(.042,.051),
                   (.046,.075),(.085,.13),(.085,.157),(.064,.187),(.032,.2),(.025,.235),(.023,.32)],24)
    for h,r in [(.025,.119),(.069,.052),(.139,.086),(.215,.039),(.277,.051)]:
        band(gold,r,h,.009)
    def pleats(r,y,a):
        return r+.007*cos(28*a),y
    turned(paper,[(.183,.282),(.131,.556)],56,flutes=pleats)
    for r,h in [(.191,.282),(.138,.555)]:
        band(brass,r,h,.013,n=32)
        band(gold,r,h+.01,.007,n=32)
    turned(paper,[(.004,.303),(.147,.3),(.09,.519),(.001,.52)],18)
    complete('Bedside')

def bedding():
    # The duvet is parameterized by cloth length. Continue each panel around
    # a quarter circle at the mattress edge and gather the excess at the corners.
    def drape(d,edge):
        s = max(0,d-edge)
        a = min(s/.134,pi/2)
        return min(d,edge)+.134*sin(a),.134*(1-cos(a))+max(0,s-pi*.067)
    def cloth_point(u,v):
        x,h = drape(abs(u),.886)
        z,l = drape(v,.973)
        # A pinched hem, low diagonal ripples and two broad pillow depressions.
        p = .016*sin(5.9*u+2.37*v)+.008*sin(14*v+u*7)+.004*sin(27*u-19*v)
        p += .012*sin(16*v+3*cos(9*u))*exp(-((abs(u)-.87)/.36)**2)
        p += .007*cos(24*u+4*sin(6*v))*exp(-((v-.91)/.26)**2)
        p -= .039*exp(-((v+.39)/.19)**2-((abs(u)-.41)/.31)**2)
        side = min(h*4,1)
        foot = min(l*4,1)
        q = min(side,foot)
        corner = .032*sin(34*(h-l)+.43)
        xx = x+side*(.019*cos(19*v+4*u)+.014*sin(31*v-u)+h*.066)+q*(.055+corner)
        zz = z+foot*(.02*sin(17*u+3*l)+.01*cos(28*u-l)+l*.074)+q*(.055-corner)
        y = .741-sqrt(h*h+l*l-.69*h*l)+p-.013*cos(12*v)*side-.024*sin(12*u)*foot
        return copysign(xx,u),y,zz
    def duvet(s,t):
        u,v = (s-.5)*2.82,-.393+t*1.764
        return cloth_point(u,v)
    grid(cloth,60,39,duvet,lambda s,t:(s*3.83,t*2.4),reverse=True)
    for s in [0,1]:
        sweep(cloth,lambda t:duvet(s,t),.009,40,5)
    sweep(cloth,lambda t:duvet(t,1),.01,58,5)
    def roll(s,t):
        x,y,z = cloth_point((s-.5)*2.77,-.363+.29*t+.028*sin(8*s+1))
        wrap = min(1,max(0,(abs(x)-.902)*8))
        r = .012+.061*sin(pi*t)**.51+.006*sin(t*9+s*32)
        return x+copysign(r*wrap,x),y+r*(1-wrap*.64),z
    grid(cloth,54,10,roll,lambda s,t:(s*3.83,t*.51),reverse=True)
    for t in [0,1]:
        sweep(cloth,lambda s:roll(s,t),.012,54,6)
    def shawl(s,t):
        u = (s-.5)*2.964
        v = .286+.585*t+.013*sin(7*s)+.012*(s-.5)
        x,y,z = cloth_point(u,v)
        lift = .021+.004*sin(t*11+u)+.004*cos(30*u-t)*sin(t*pi)
        turn = min(1,max(0,(abs(u)-.86)*5))
        return x+copysign(lift*turn,x),y+lift*(1-.8*turn),z
    grid(throw,68,19,shawl,reverse=True)
    for t in [0,1]:
        sweep(thread,lambda s:shawl(s,t),.005,65,5)
    for s in [0,1]:
        for j in range(26):
            x,y,z = shawl(s,(j+.5)/26)
            def tassel(t):
                return x+(.005*sin(t*4+j)+.013*t)*(s*2-1),y-(.064+.014*cos(12*j))*t,z+.008*sin(t*3+j)
            sweep(thread,tassel,lambda t:.0038+.003*sin(3*t),3,4)
    complete('Bedding',.146)

def carpet():
    # Unit footprint, with separate bound hems and splayed lengths of warp.
    wool = finish('Knotted','426164',.97)
    def pos(s,t):
        return (s-.5+.0013*sin(31*t+2*s),.019+.0019*sin(12*t+2*s)*cos(33*s),t-.5+.0011*cos(52*s+t))
    grid(wool,30,20,pos,reverse=True)
    for side in [0,1]:
        for edge in [0,1]:
            def selvedge(s,t):
                x,y,z = pos(s,side) if edge else pos(side,s)
                return x,y*(1-t)+.001*t,z
            grid(thread,32,1,selvedge)
        for i in range(104):
            x = (i+.5)/104
            def fringe(s,t):
                a,h,z = pos(x,side)
                reach = .012+.006*(1+sin(51*i))
                return (a+.006*(s-.5)+.003*t*cos(8*i),.003+.01*(1-t)**2,z+t*(2*side-1)*reach)
            grid(thread,1,2,fringe,shade=lambda s,t:.52+.24*cos(21*i)+t*.16,reverse=bool(side))
    complete('Rug',.018)

def weave_map():
    # A knotted-wool design drawn in the material's UV space, with soft
    # dye changes along the weft, stepped medallions and a double guard band.
    import numpy as np
    n,m = 1152,768
    rng = np.random.default_rng(172)
    y,x = np.mgrid[0:m,0:n]
    u,v = x/n,y/m
    i,j = np.floor(u*384)/384,np.floor(v*256)/256
    a,b = np.abs(i-.5)*1.5,np.abs(j-.5)
    seam = np.minimum(.75-a,.5-b)
    img = np.zeros((m,n,4),dtype='float32')
    img[:]=(.135,.254,.267,1)
    cream,clay,ochre,sea,ink,teal = [(r/255,g/255,b/255) for r,g,b in
        [(226,207,163),(160,78,47),(194,131,69),(93,129,121),(26,43,52),(57,92,93)]]
    def paint(mask,colour):
        img[mask,:3] = colour
    def repeat(x,step):
        return np.abs((x/step+.5)%1-.5)*step
    small = repeat(a,.086)+repeat(b,.086)
    paint(small<.011,sea)
    paint((small>.029)&(small<.034),teal)
    # Three principal rosettes and four smaller alternating ones.
    for dx,dy,r in [(0,0,.277),(.416,0,.172),(.321,.248,.088)]:
        xx,yy = np.abs(a-dx)/r,np.abs(b-dy)/r
        d = np.maximum(xx,yy)+np.minimum(xx,yy)*.78
        cut = np.maximum(xx,yy)-np.minimum(xx,yy)*.30
        star = np.minimum(d*.77,cut)*1.29
        for size,col in [(1.09,ink),(1.01,ochre),(.963,ink),(.91,cream),(.838,clay),(.756,ink),
                         (.68,sea),(.623,teal),(.557,ink),(.448,ochre),(.365,clay),(.265,cream),(.174,ink),(.09,sea)]:
            paint(star<size,col)
        paint((d>.744)&(d<.805)&(np.minimum(xx,yy)<.075),cream)
    for lo,col in [(.156,ink),(.144,cream),(.138,clay),(.123,ink),(.113,ochre),(.105,teal),(.052,ink),
                   (.043,clay),(.032,ochre),(.027,ink),(.016,cream),(.012,ink)]:
        paint(seam<lo,col)
    along = np.where(.75-a>.5-b,a,b)
    diamonds = repeat(along,.069)+np.abs(seam-.079)
    paint(diamonds<.026,cream)
    paint(diamonds<.017,clay)
    paint(diamonds<.008,ink)
    noise = rng.normal(0,.07,(m,n))+rng.normal(0,.036,(m,1))+.035*np.sin(.078*y)
    noise += .038*np.sin(x*2.116+.125*y)+.026*np.cos(2.095*y)
    img[:,:,:3] *= 1+noise[:,:,None]
    image = bpy.data.images.new('Astam knotted rug',width=n,height=m,alpha=False)
    image.pixels.foreach_set(img.ravel())
    image.filepath_raw = str(ROOT/'data/art/astam_wool.jpg')
    image.file_format = 'JPEG'
    image.save()
    image.pack()
    mat = bpy.data.materials['Knotted']
    tree = mat.node_tree
    tex = tree.nodes.new('ShaderNodeTexImage')
    tex.image = image
    tex.location = (-450,320)
    tree.links.new(tex.outputs['Color'],tree.nodes.get('Principled BSDF').inputs['Base Color'])

def seat():
    # Three rounded boards with eased edges and a shallow, dished seat.
    for k in [-1,0,1]:
        def profile(s,t):
            a = tau*s
            c = cos(a)
            q = sin(a)
            z = .121*k-.057*copysign(abs(q)**.34,q)
            x = .403*(2*t-1)
            return (x,.03*copysign(abs(c)**.41,c)+.013*(x/.4)**2+.007*k*k,z)
        grid(cedar,16,12,profile,lambda s,t:(t*.43+.17*k,s*.137),reverse=True)
        for sign in [0,1]:
            def end(s,t):
                x,y,z = profile(s,sign)
                return x+(2*sign-1)*(.006*t),(.013+.007*k*k)*t+y*(1-t),z*(1-t)+.121*k*t
            grid(dark,16,1,end,reverse=not sign)
    for side in [-1,1]:
        x = side*.326
        # Fibre twists wind continuously into a wrapped thimble under the hinge.
        for i in range(3):
            def lay(t):
                a = tau*(t*17+i/3)
                return x+.0102*cos(a),.405+1.652*t,.0102*sin(a)
            sweep(rope,lay,.0119,136,5,.83+.08*i)
        for j in [-1,1]:
            sweep(rope,lambda t:(x,.412-.459*t,t*j*.122),.016,5,7)
            turned(brass,[(.001,-.063),(.036,-.06),(.029,-.031),(.028,.047),(.035,.052),(.032,.068),(.012,.076)],12,x,.122*j)
            band(gold,.036,.048,.011,x,.122*j,12)
        for h in [.392,1.957]:
            sweep(rope,lambda t:(x+.025*cos(t*tau*5),h+.085*t,.025*sin(t*tau*5)),.0097,46,5)
            for dh in [0,.085]:
                band(brass,.034,h+dh,.018,x,0,12)
        sweep(black,lambda t:(x,2.049+.051*sin(t*tau),.044*cos(t*tau)),.013,14,6)
        sweep(dark,lambda t:(x,-.037,.174*(t*2-1)),.032,2,8)
    complete('Swing',.07)

portal()
bollard()
basket()
lamp()
bedding()
seat()
carpet()

# Export at local origins with a shared metric scale. Each named mesh has
# separate material primitives so the web viewer can reuse its PBR maps.
target = ROOT/'data/art/astam_fittings.glb'
bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',
    export_vertex_color='ACTIVE',export_yup=True,export_animations=False,
    export_texcoords=True,export_normals=True,export_cameras=False,export_lights=False)

weave_map()

# Lay out an editable model sheet for the designer, separate from the runtime.
locations = {'Portal':(-1.52,.0,2.58),'Swing':(-1.55,0,.256),
             'Lantern':(-.36,-.32,.0),'Bedside':(.335,-.32,.0),
             'Pendant':(1.72,-.26,2.12),'Bedding':(1.78,0,0),'Rug':(.29,0,0)}
parts['Rug'].scale = (5.57,3.11,1)
for name,obj in parts.items():
    obj.location = locations[name]
    obj['web_model'] = name
    obj['unit'] = 'metre'
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        space = area.spaces.active
        space.region_3d.view_location = (0,0,1.18)
        space.region_3d.view_distance = 6.35
        space.region_3d.view_rotation = Vector((-.24,1,-.28)).to_track_quat('-Z','Y')
        space.shading.color_type = 'MATERIAL'
        space.shading.show_cavity = True
        space.overlay.show_overlays = False
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'Astam Fittings.blend'),compress=True)
