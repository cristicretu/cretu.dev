"""The 2026 cover, "out of safe mode": a black desktop with the name in its four corners, and the year as the only place the sky is still there.
The photo is public/static/images/stills/2026/road.webp; its sky is cut away, the trees and the road stay in front of the year.
Usage: python3 tools/cover-2026.py   needs numpy, scipy and pillow. Then tools/essay-tones.py and tools/thumbs.py
Fonts are Newsreader and Inter Tight (both OFL), fetched from Google Fonts the first time."""
import tempfile, urllib.request
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd
ROOT = Path(__file__).resolve().parent.parent
W, H = 2160, 1536; U = W / 1440  # everything is laid out on 1440 x 1024
def face(name, size, **ax):
    f = Path(tempfile.gettempdir()) / f'cover-{name}.ttf'
    if not f.exists(): f.write_bytes(urllib.request.urlopen(f'https://raw.githubusercontent.com/google/fonts/main/ofl/{FONTS[name]}').read())
    f = ImageFont.truetype(str(f), round(size * U)); n = lambda a: (a['name'].decode() if isinstance(a['name'], bytes) else a['name']).split()[0].lower()
    f.set_variation_by_axes([ax.get(n(a), a['default']) for a in f.get_variation_axes()]); return f
FONTS = {'Newsreader': 'newsreader/Newsreader%5Bopsz,wght%5D.ttf', 'InterTight': 'intertight/InterTight%5Bwght%5D.ttf'}
def text(s,f,x,y,anchor='ls',track=0,S=1):
    im=Image.new('L',(W,H),0); d=ImageDraw.Draw(im)
    if not track: d.text((x*U,y*U),s,fill=255,font=f,anchor=anchor); return np.asarray(im,float)/255
    w=sum(f.getlength(c)+track*U for c in s)-track*U; px=x*U-(w/2 if anchor[0]=='m' else w if anchor[0]=='r' else 0)
    for c in s: d.text((px,y*U),c,fill=255,font=f,anchor='l'+anchor[1]); px+=f.getlength(c)+track*U
    return np.asarray(im,float)/255
lin=lambda a:np.where(a<=.04045,a/12.92,((np.clip(a,0,None)+.055)/1.055)**2.4)
srgb=lambda a:np.where(a<=.0031308,a*12.92,1.055*np.clip(a,1e-9,None)**(1/2.4)-.055)
mix=lambda a,b,m:a*(1-m[...,None])+b*m[...,None]
blur=lambda a,s:nd.gaussian_filter(a,(s*U,s*U,0) if a.ndim==3 else s*U,mode='nearest')
Y,X=np.mgrid[0:H,0:W].astype(float); Xn=X/W; Yn=Y/H
def grain(a,k=.05,size=1,seed=26):
    g=np.random.default_rng(seed).normal(0,1,(round(H/size/1.5),round(W/size/1.5))).astype('f'); g=np.asarray(Image.fromarray(g).resize((W,H),Image.BICUBIC)); l=a.mean(-1,keepdims=True)
    return a+(g*k)[...,None]*(.25+.75*np.sqrt(np.clip(l,0,1)))

# Cut the sky out: a soft matte, and the leaves' own colour without the blue that shone through them.
photo=np.asarray(Image.open(ROOT/'public/static/images/stills/2026/road.webp').convert('RGB').crop((62,0,1937,1333)).resize((W,H),Image.LANCZOS),float)/255
p=lin(photo); s=srgb(p); l=s.mean(-1); r,g,b=s[...,0],s[...,1],s[...,2]; yu=Y/U; xu=X/U
ridge_y=np.interp(xu,[0,120,300,430,560,690,800,900,1000,1130,1440],[500,505,528,528,536,548,556,560,562,560,540])
sky=(((b-g>.045)&(l>.33))|((l>.66)&(np.abs(r-b)<.14)))&(yu<ridge_y)
fore=((yu>ridge_y+14)|((l<.42)&(b-g<.03)))
sky=nd.binary_erosion(sky[::2,::2],iterations=2).repeat(2,0).repeat(2,1); fore=nd.binary_erosion(fore[::2,::2],iterations=1).repeat(2,0).repeat(2,1)
def spread(m,sg):  # colour of the known pixels, carried into the unknown ones
    out=np.zeros((H//4,W//4,3)); w=np.zeros((H//4,W//4)); q=p[::4,::4]; k=m[::4,::4].astype(float)
    for z in sg: a=nd.gaussian_filter(k,z)+1e-7; c=np.stack([nd.gaussian_filter(q[...,i]*k,z) for i in range(3)],-1)/a[...,None]; t=(1-w)*np.clip(a*6,0,1); out+=c*t[...,None]; w+=t
    out/=np.maximum(w,1e-6)[...,None]; return np.stack([np.asarray(Image.fromarray(out[...,i].astype('f')).resize((W,H),Image.BICUBIC)) for i in range(3)],-1)
B=spread(sky,(5,14,40,120)); Fg=spread(fore,(3,8,24,80)); D=Fg-B; al=((p-B)*D).sum(-1)/np.maximum((D*D).sum(-1),1e-4)
al=np.clip((al-.10)/.80,0,1); al=np.where(yu>ridge_y+10,1,al); al=np.where(sky,0,al)
F=np.where((al>.04)[...,None],(p-(1-al[...,None])*B)/np.maximum(al,.04)[...,None],Fg); F=np.clip(F,0,1); F=np.where((al<.5)[...,None],F*.4+Fg*.6,F)
# second pass: leaves are never blue, their edge comes from brightness alone, and the tall tree falls away into the dark
Bl=B.mean(-1); dark=spread(fore&(l<.34),(10,30,90)); dl=dark.mean(-1); a2=np.clip((Bl-p.mean(-1))/np.maximum(Bl-dl,.05),0,1); green=np.clip((np.minimum(r,g)*1.02-b+.06)/.10,0,1); a2=np.clip((np.maximum(a2,green*.95)-.30)/.55,0,1)
up=yu<ridge_y+10; a2=np.where(up,a2,1); a2=blur(nd.median_filter(a2[::2,::2],7).repeat(2,0).repeat(2,1),1.6)
a2=np.where(up,a2*np.clip((yu-345)/150,0,1)**1.1*np.where(xu<1000,np.clip((yu-ridge_y+85)/45,0,1),1),1)
F2=F.copy(); F2[...,2]=np.minimum(F2[...,2],np.minimum(F2[...,0],F2[...,1])*.92); t=np.clip((a2-.35)/.5,0,1)[...,None]; smooth=blur(F2,5); F2=np.where(up[...,None],smooth*(1-t)+F2*t,F)
fl=F2.mean(-1,keepdims=True); F2=np.where(up[...,None],np.clip(F2,0,fl*1.45)*np.clip(.30/np.maximum(fl,.01),0,1)**.5,F2)
m=F2.mean(-1,keepdims=True); edge=np.where(up,1-np.clip((a2-.55)/.4,0,1),0)[...,None]; edge=np.maximum(edge,np.where(up&(yu<470),.45,0)[...,None])  # thin edges take the calm green of the leaves behind them
leaf=np.array([.80,1.12,.55]); F2=F2*(1-edge)+np.minimum(m,.10)*leaf*edge

grade=lambda q,sat:np.clip((l:=q.mean(-1,keepdims=True))+(q-l)*sat,0,None)*np.array([.96,.97,1.04])
year=text('2026',face('Newsreader',500,weight=470,optical=72),668,575,'ms',track=-12)
a=mix(np.zeros((H,W,3)),grade(p,1.35)*1.12,year)*(1-a2[...,None])+grade(F2,1.18)*a2[...,None]*(.95-.35*np.clip((yu-600)/424,0,1))[...,None]
a=np.clip((srgb(np.clip(a,0,1))-.5)*1.14+.47,0,1); small=face('InterTight',28,weight=500)
for x,y,an in ((60,130,'ls'),(1380,130,'rs'),(60,908,'ls'),(1380,908,'rs')): a=mix(a,np.ones(3)*.95,text('Cristian Crețu',small,x,y,an))  # the site crops covers to 1.6:1, so these sit well inside
im=Image.fromarray((np.clip(grain(a,.045),0,1)*255+.5).astype('uint8'))
im.save(ROOT/'public/static/images/2026/2026.webp',quality=78,method=6); im.resize((1280,910),Image.LANCZOS).save(ROOT/'public/static/images/p/cover-2026.webp',quality=80,method=6)
