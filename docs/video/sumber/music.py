# Original soundtrack, synthesised here (no samples, no licence). 120 BPM so every cut lands on a beat.
import numpy as np, wave, sys
SR=48000; DUR=38.0; n=int(SR*DUR); rng=np.random.default_rng(7); B=.5
L=np.zeros(n+SR*4); Rr=np.zeros_like(L); dl=np.zeros_like(L); dr=np.zeros_like(L)   # dry / reverb send
CUTS=[float(x) for x in sys.argv[2].split(',')] if len(sys.argv)>2 else []
hz=lambda m:440*2**((m-69)/12)
def add(sig,t,g=1,pan=0,send=.25):
    i=int(t*SR); 
    if i<0 or i>=len(L): return
    sig=sig[:len(L)-i]; a=np.cos((pan+1)*np.pi/4)*g; b=np.sin((pan+1)*np.pi/4)*g
    L[i:i+len(sig)]+=sig*a; Rr[i:i+len(sig)]+=sig*b; dl[i:i+len(sig)]+=sig*a*send; dr[i:i+len(sig)]+=sig*b*send
def lp(x,fc):  # one-pole twice, via FFT
    X=np.fft.rfft(x); f=np.fft.rfftfreq(len(x),1/SR); return np.fft.irfft(X/(1+(f/fc)**2),len(x))
def env(d,a,r): t=np.arange(int(d*SR))/SR; return np.minimum(1,t/a)*np.minimum(1,np.maximum(0,(d-t)/r))
def pad(m,d):
    t=np.arange(int(d*SR))/SR; s=sum(np.sin(2*np.pi*hz(m)*k*(1+c)*t+rng.random()*6)/k**1.7 for k in (1,2,3,4) for c in (-.0018,.0018)); return lp(s,1400)*env(d,.5,.7)
def pluck(m,d=.9):
    t=np.arange(int(d*SR))/SR; f=hz(m); return (np.sin(2*np.pi*f*t)*np.exp(-t*5)+.35*np.sin(4*np.pi*f*t)*np.exp(-t*9)+.12*np.sin(6*np.pi*f*t)*np.exp(-t*15))*np.minimum(1,t/.004)
def bass(m,d):
    t=np.arange(int(d*SR))/SR; f=hz(m); return np.tanh(1.3*(np.sin(2*np.pi*f*t)+.25*np.sin(4*np.pi*f*t)))*env(d,.01,.08)
def kick():
    t=np.arange(int(.32*SR))/SR; return np.sin(2*np.pi*(48*t+ (110-48)/32*(1-np.exp(-32*t))))*np.exp(-t*11)*np.minimum(1,t/.002)
def noise(d,lo,hi,dec):
    k=int(d*SR); X=np.fft.rfft(rng.standard_normal(k)); f=np.fft.rfftfreq(k,1/SR); X[(f<lo)|(f>hi)]=0; x=np.fft.irfft(X,k); return x/np.abs(x).max()*np.exp(-np.arange(k)/SR*dec)
# D  A/C#  Bm7  G  (2 s each), resolves on D at 34 s
prog=[([62,66,69,74],38),([61,64,69,73],37),([59,62,66,69],35),([55,62,66,71],31)]
for i in range(19):
    ch,bs=prog[i%4]; t=i*2.0
    if t>=34: ch,bs=prog[0]
    if t>=36: break
    ln=2.5 if t<34 else 4.0
    for j,m in enumerate(ch): add(pad(m,ln),t,.035 if t>=3 else .042,(-.6,.5,-.25,.6)[j],.5)
    if 3.4<t<34:
        for q in (0,.75,1.5): add(bass(bs,.55 if q!=.75 else .4),t+q,.15,0,.03)
    if t==34: add(bass(38,1.8)*np.exp(-np.arange(int(1.8*SR))/SR*1.2),t,.17,0,.1)
    arp=[ch[0]+12,ch[2]+12,ch[1]+12,ch[3]+12,ch[2]+12,ch[1]+12,ch[3]+12,ch[2]+12]
    for q,m in enumerate(arp):
        tt=t+q*.25
        if tt<33.9: add(pluck(m),tt,(.075 if q%2==0 else .05)*(1 if tt>=3.5 else .8),.45*(-1)**q,.55)
for m,p in ((74,-.4),(78,.3),(81,-.1),(86,.5)): add(pluck(m,2.5),34+.06*(m-74)/4,.09,p,.8)
k=kick(); hat=noise(.06,7000,16000,70); clap=noise(.2,900,5000,24)
for b in range(int(34/B)):
    t=b*B
    if t<3.5: continue
    if 21.5<=t<25 and b%2: continue        # breathe while the translation appears
    add(k,t,.36,0,.02)
    add(hat,t+.25,.055,.25,.1)
    if t>=8 and b%2 and not 21.5<=t<25: add(clap,t,.07,-.1,.35)
# interface sounds, quiet, on the frames where the page changes
def tick(f): t=np.arange(int(.05*SR))/SR; return np.sin(2*np.pi*f*t)*np.exp(-t*90)
def chime(ms,g):
    for i,m in enumerate(ms): yield pluck(m,1.4),i*.09,g
def ev(t,kind):
    if kind=='tick': add(tick(1500+rng.random()*250),t,.045,.1,.2)
    if kind=='switch': add(tick(980),t,.12,.2,.3); add(tick(1470),t+.05,.10,.2,.3)
    if kind=='on':
        for s,o,g in chime((81,86),.10): add(s,t+o,g,0,.5)
    if kind=='done':
        for s,o,g in chime((78,81,86),.12): add(s,t+o,g,0,.6)
import json
for t,kind in json.load(open('events.json')): ev(t,kind)
for c in CUTS:                                    # a breath of air into each cut
    w=noise(.45,500,5200,0)*np.linspace(0,1,int(.45*SR))**2.2; add(w,c-.45,.028,0,.3)
# reverb: decaying noise tail
ir=int(1.8*SR); e=np.exp(-np.arange(ir)/SR*3.4)
def conv(x,s): r=np.random.default_rng(s).standard_normal(ir)*e; r=lp(r,4500); m=len(x)+ir; return np.fft.irfft(np.fft.rfft(x,m)*np.fft.rfft(r,m),m)[:len(x)]/np.sqrt((r**2).sum())
L+=conv(dl,1)*.55; Rr+=conv(dr,2)*.55
x=np.stack([L[:n],Rr[:n]],1); t=np.arange(n)/SR; x*=(np.minimum(1,t/.02)*np.clip((DUR-t)/1.6,0,1)**1.3)[:,None]
x=np.tanh(x*1.5); x*=.8/np.abs(x).max()
w=wave.open(sys.argv[1],'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x*32767).astype('<i2').tobytes()); w.close(); print('ok',np.abs(x).max())
