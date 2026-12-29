import os
# Page CSS px (1440 wide). f = distance as a fraction of "screen fills the frame"; foc = point in focus; t0 = offset into the live demo.
def shots(R,lang):
    c=lambda r,dx=0,dy=0:(r['x']+r['width']/2+dx,r['y']+r['height']/2+dy); bar=R['bar']; pro=c(R['pro'])
    S=[
     dict(id=1,name='Headline',region='hero',len=3.5,f=(.355,.30),aim=((352,196),(368,294)),yaw=(14,8),foc=((330,170),(350,322)),ap=.016),
     dict(id=2,name='Hero scroll',region='hero',len=4.5,f=(.86,.84),screen=1,scroll=(0,640),aim=((720,372),(724,376)),yaw=(-6,-11),foc=((420,300),(760,420)),ap=.02),
     dict(id=3,name='Card close',region='hero',len=3,f=(.31,.30),aim=((640,806),(672,888)),yaw=(16,11),foc=((630,790),(690,940)),ap=.02),
     dict(id=4,name='Captions wide',region='live',patch='live',t0=0,still=1,len=3.5,f=(.90,.84),aim=((722,1412),(733,1408)),yaw=(-11,-6),foc=((900,1450),(953,1400)),ap=.02),
     dict(id=5,name='Caption languages',region='live',patch='live',t0=0,len=4,f=(.365,.335),aim=((1066,1556),(1076,1562)),yaw=(13,7),foc=((953,1534),(985,1540)),ap=.014),
     dict(id=6,name='Translator wide',region='trans',patch='trans',t0=0,len=3,f=(.84,.80),aim=((722,2188),(702,2184)),yaw=(-17,-14),foc=((1230,2140),(430,2085)),rack=(.2,.6),ap=.034),
     dict(id=7,name='Translation close',region='trans',patch='trans',t0=3,len=3.5,f=(.41,.385),aim=((416,2128),(424,2180)),yaw=(12,7),foc=((400,2075),(400,2262)),ap=.016),
     dict(id=8,name='Notes',region='keep',patch='keep',t0=0,len=4,f=(.88,.50),aim=((722,2962),(975,2820)),yaw=(-10,-5),foc=((900,2850),(960,2800)),ap=.02),
     dict(id=9,name='Use cases',region='use',len=4,f=(.62,.60),aim=((490,3846),(960,3850)),yaw=(12,12),foc=((500,3850),(980,3850)),ap=.02),
     dict(id=10,name='Pricing',region='price',len=5,land=1,f=(.27,.92),aim=((pro[0],pro[1]),(720,5450)),yaw=(-13,0),foc=((pro[0],pro[1]),(720,5500)),ap=.016),
    ]
    if os.environ.get('VIDEO'):   # the company film plays in the caption stage; same lengths, so the other segments stay valid
        S[3]=dict(id=4,name='Captions + video',region='live',patch='livevid',t0=0,len=3.5,f=(.90,.845),aim=((722,1412),(731,1408)),yaw=(-11,-6),foc=((900,1400),(953,1400)),ap=.02)
        S[4]=dict(id=5,name='Captions + video close',region='live',patch='livevid',t0=3.5,len=4,f=(.50,.455),aim=((950,1398),(953,1408)),yaw=(12,6),foc=((953,1450),(953,1470)),ap=.012)
    return S
