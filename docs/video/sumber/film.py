# python3 film.py <lang> <W> <H> <N> ends|video <out> [ids]
import sys,json,math,ctypes as ct,subprocess,time
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
lang,W,H,N,mode,out=sys.argv[1:7]; W,H,N=int(W),int(H),int(N); ids=[int(i) for i in sys.argv[7].split(',')] if len(sys.argv)>7 else None
D=f'cap/{lang}'; M=json.load(open(D+'/meta.json')); R=M['rects']; FPS=30
from shots import shots; S=shots(R,lang)
lib=ct.CDLL('./lens.so'); lib.init(); lib.mk.restype=ct.c_void_p; F3=ct.c_float*3
class Cam(ct.Structure): _fields_=[(k,F3) for k in 'CFUV']+[(k,ct.c_float) for k in ('T','A','FD','SC','HC','clip','expo','ry','rh','dpr')]+[('seed',ct.c_int),('N',ct.c_int)]
def arr(p): return np.ascontiguousarray(np.asarray(Image.open(p).convert('RGB')))
ptr=lambda a:a.ctypes.data_as(ct.c_void_p)
def tex(p): a=arr(p); return ct.c_void_p(lib.mk(ptr(a),a.shape[1],a.shape[0]))
chrome=tex(D+'/chrome.png'); mix=lambda a,b,t:a+(b-a)*t; m2=lambda p,t:(mix(p[0][0],p[1][0],t),mix(p[0][1],p[1][1],t))
V0,Q=.45,.25; Gn=V0*Q+(1-V0)*Q/2+1-Q
glide=lambda x:(V0*x+(1-V0)*x*x/(2*Q) if x<Q else V0*Q+(1-V0)*Q/2+x-Q)/Gn     # moving at the cut, constant after 25 %
land=lambda x:1-(1-min(1,x/.88))**2.6                                          # last shot only
def ss(x): x=min(1,max(0,x)); return x*x*(3-2*x)
def cam(s,k,n,T0):
    x=k/(n-1); e=land(x) if s.get('land') else glide(x); t=T0+k/FPS; r=M['regions'][s['region']]
    tan=math.tan(math.radians(15)); hh=lambda a,b,c:(math.sin(t*a+1.3)+.6*math.sin(t*b+4.1)+.35*math.sin(t*c+2.2))/1.95
    f=math.exp(mix(math.log(s['f'][0]),math.log(s['f'][1]),e)); yaw=math.radians(mix(*s['yaw'],e)+.16*hh(3.7,6.1,11.3)); pit=math.radians(.12*hh(4.3,7.2,12.9)); d=.5/tan*f*(1+.0025*hh(3.1,5.3,9.7)); ro=math.radians(.05*hh(2.9,5.9,8.8))
    a=m2(s['aim'],e); fo=m2(s['foc'],ss((x-s['rack'][0])/(s['rack'][1]-s['rack'][0])) if s.get('rack') else e)
    w=lambda p:np.array([(p[0]-720)/1440,-p[1]/1440,0]); Dv=np.array([math.sin(yaw)*math.cos(pit),math.sin(pit),math.cos(yaw)*math.cos(pit)])
    C=w(a)+Dv*d; U=np.array([math.cos(yaw),0,-math.sin(yaw)]); V=np.cross(Dv,U); U,V=U*math.cos(ro)+V*math.sin(ro),V*math.cos(ro)-U*math.sin(ro)
    c=Cam(F3(*C),F3(*-Dv),F3(*U),F3(*V),tan,s['ap']*min(1.4,max(.55,f/.31))**.5,float((w(fo)-C)@-Dv),mix(*s['scroll'],e) if s.get('scroll') else 0,76,1 if s.get('screen') else 0,.905,r['y'],r['h'],r['dpr'],int(t*FPS+.5)+1,N)
    return c
buf=np.empty((H,W,3),np.uint8); T0=0; ff=None
if mode=='video': ff=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-preset','slow' if W>1000 else 'veryfast','-crf','15' if W>1000 else '20','-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv','-vf','scale=out_color_matrix=bt709:out_range=tv','-movflags','+faststart',out],stdin=subprocess.PIPE)
for s in S:
    n=round(s['len']*FPS)
    if not ids or s['id'] in ids:
        t=time.time(); P=tex(f"{D}/{s['region']}.png"); r=M['regions'][s['region']]; cur=-1; ks=[0,n//2,n-1] if mode=='ends' else range(n)
        for k in ks:
            if s.get('patch'):
                pa=M['patches'][s['patch']]; i=pa['frames'][min(len(pa['frames'])-1,round(s['t0']*FPS)+(0 if s.get('still') else k))]
                if i!=cur: a=arr(f"{D}/{s['patch']}/{i}.png"); lib.patch(P,ptr(a),pa['clip']['x']*r['dpr'],(pa['clip']['y']-r['y'])*r['dpr'],a.shape[1],a.shape[0]); cur=i
            c=cam(s,k,n,T0); lib.render(ct.byref(c),P,chrome,W,H,ptr(buf))
            if ff: ff.stdin.write(buf.tobytes())
            else: Image.fromarray(buf).save(f"{out}/{s['id']:02d}_{k:03d}.png")
        lib.rel(P); print(s['id'],s['name'],n,f'{(time.time()-t)/len(ks):.2f}s/frame',flush=True)
    T0+=s['len']
if ff: ff.stdin.close(); ff.wait()
