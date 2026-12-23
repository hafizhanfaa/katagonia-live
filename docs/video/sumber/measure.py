# python3 measure.py film.mp4 outsheet.jpg : timing, blinks, stray jumps, edge fill, contact sheet
import os,sys,json,subprocess,numpy as np
from PIL import Image
from shots import shots
f,sheet=sys.argv[1:3]; S=shots(json.load(open('cap/en/meta.json'))['rects'],'en')
print(subprocess.run(['ffprobe','-v','error','-count_frames','-select_streams','v','-show_entries','stream=codec_name,pix_fmt,width,height,r_frame_rate,nb_read_frames:format=duration,size','-of','default=nw=1',f],capture_output=True,text=True).stdout)
n=[round(s['len']*30) for s in S]; cuts=list(np.cumsum(n)[:-1]); print('expected frames',sum(n),'cuts',[int(c) for c in cuts])
W,H=480,270; raw=subprocess.run(['ffmpeg','-v','error','-i',f,'-vf',f'scale={W}:{H}:flags=area','-f','rawvideo','-pix_fmt','gray','-'],capture_output=True).stdout
v=np.frombuffer(raw,np.uint8).reshape(-1,H,W).astype(np.float32); print('decoded',len(v))
lum=v.mean((1,2)); st=np.abs(np.diff(lum)); df=np.abs(np.diff(v,axis=0)).mean((1,2)); isc=np.zeros(len(st),bool); isc[[c-1 for c in cuts]]=True
print('luma step away from cuts: max %.2f at frame %d'%(np.where(isc,0,st).max(),np.where(isc,0,st).argmax()+1)); print('frame difference at cuts:',[round(float(df[c-1]),1) for c in cuts]); 
o=np.where(isc,0,df); print('frame difference away from cuts: max %.2f at %d'%(o.max(),o.argmax()+1))
for c in cuts:
    a=lum[c-3:c+3]; 
    if abs(a[2]-a[1])>3 or abs(a[4]-a[3])>3: print('BLINK near',c,a)
b=np.concatenate([v[:,:5].reshape(len(v),-1),v[:,-5:].reshape(len(v),-1),v[:,:,:9].reshape(len(v),-1),v[:,:,-9:].reshape(len(v),-1)],1)
print('darkest edge pixel per film: %d (outside-screen would be ~20)'%b.min())
T=np.r_[0,np.cumsum(n)]; sel=[]
for i in range(len(n)): sel+=[T[i],T[i]+n[i]//2,T[i+1]-1]
q='+'.join(f'eq(n,{k})' for k in sel); subprocess.run(['ffmpeg','-y','-v','error','-i',f,'-vf',f"select='{q}',scale=480:-1,tile=6x5",'-frames:v','1','-q:v','3',sheet])
