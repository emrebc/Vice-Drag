"""Build the local, mono 48 kHz loop bank from original Sound takes in .local/sound.
Trim recording sweeps by integrating the measured relative pitch through each take,
then choose a correlated seam and overlap both ends. The game reads only WAV files.
"""
from pathlib import Path
import sys
import wave
import numpy as np

sr=48000
dest=Path("public/sfx")
dest.mkdir(exist_ok=True)
def load(name):
    with wave.open(str(next((Path(".local/sound")/name).glob("*.wav"))),"rb") as src:
        assert src.getframerate()==sr and src.getsampwidth()==2
        return np.frombuffer(src.readframes(src.getnframes()),'<i2').reshape(-1,src.getnchannels()).mean(axis=1)/32768
def save(name,x):
    with wave.open(str(dest/(name+".wav")),'wb') as out:
        out.setparams((1,2,sr,0,'NONE','not compressed'))
        out.writeframes((np.clip(x,-.98,.98)*32767).astype('<i2').tobytes())
def trim(x,a,b):
    return x[round(sr*a):round(sr*b)].copy()
def seam(x):
    # Search the last 70 ms for a matching waveform.
    n=min(len(x)//5,4700)
    d=min(len(x)//12,3360)
    match=np.correlate(x[-n-d:],x[:n],mode="valid")
    end=len(x)-d+np.argmax(match)
    u=np.sin(np.linspace(0,np.pi/2,n))**2
    y=x[:end-n].copy()
    y[:n]=x[end-n:end]*(1-u)+y[:n]*u
    return y
def loop(x,a,b,p1=1,p2=1,boxer=False,orders=None):
    y=trim(x,a,b)
    y=y-np.mean(y)
    p=np.linspace(p1,p2,len(y))
    if orders is not None:
        # Track the same engine order through the bend in each P60 sweep.
        # The upper take actually falls in pitch near its end.
        times,values=orders
        p=np.interp(a+np.arange(len(y))/sr,times,values)
    phase=np.cumsum(p/p.mean())
    y=np.interp(np.arange(len(y)),phase,y)
    f=np.fft.rfftfreq(len(y),1/sr)
    spec=np.fft.rfft(y)
    eq=np.exp(-(f/10500)**4)*(1-np.exp(-(f/35)**4))*(.88+.45*np.clip(f/1800,0,1))
    if orders is not None:
        eq*=(1+.35*np.exp(-((f-240)/205)**2))*np.exp(-(f/7200)**4)*(1-.28*np.exp(-((f-806)/140)**2))
    if boxer:
        # Reduce dyno rumble below the firing order. Bring out the higher
        # orders of the intake and the raspy edge of open exhaust valves.
        eq*=(1-.54*np.exp(-((f-116)/62)**2))*(1+.85*np.exp(-((f-840)/635)**2))
        eq*=1+.82*np.exp(-((f-2740)/1730)**2)
    y=np.fft.irfft(spec*eq,n=len(y))
    # Level the take gently before joining it. Keep cylinder pulses intact.
    env=np.sqrt(np.mean(y[:len(y)//2400*2400].reshape(-1,2400)**2,axis=1))
    smoothed=np.convolve(np.pad(env,(2,2),mode='edge'),np.ones(5)/5,mode='valid')
    rms=np.interp(np.arange(len(y)),(np.arange(len(env))+.5)*2400,smoothed)
    y=seam(y/(.00001+rms))
    return np.tanh(y*.224)
# Idle, partial load and power. p1/p2 are relative orders at each end.
# At the middle load point follow the firing frequency, at high load
# its second harmonic. Frequencies below are measured in the original WAV.
p60={
    1: (np.arange(4.55,6.96,.1), [140,147,152,161,168,176,186,195,204,217,
        224,230,238,243,248,252,257,261,264,267,270,277,284,289,295]),
    2: (np.arange(9.05,10.96,.1), [804,806,804,812,807,810,809,811,809,807,
        807,809,807,809,802,804,801,795,791,785])
}
banks={
'r34':[(1.2,2.9),(4.15,5.84,79,125),(8.02,10.55,163,171)],
'r35':[(.35,1.9),(3.24,4.94,72,166),(8.45,10.98,252,307)],
'supra':[(.3,2.28),(3.45,4.99,83,110),(7.1,8.9,250,301)],
'm3gtr':[(.42,2.65),(4.62,6.91),(9.11,10.94)],
'350z':[(.6,2.55),(4.22,5.8,90,142),(8.32,10.39,250,288)],
'mercedes':[(.3,2.6),(3.13,4.64,61,89),(9.03,10.96,83,89)],
'bmw':[(1.33,2.85),(3.46,4.87,96,131),(7.67,9.4,225,321)],
'scirocco':[(.71,2.26),(3.18,4.81,61,102),(8.64,10.97,171,196)],
'ferrari':[(.21,2.43),(3.64,5.37,98,183),(9.01,10.97,362,404)],
'aventador':[(.16,2.85),(3.6,4.97,150,239),(7.97,9.4,500,533)],
'porsche':[(.23,2.18,73,70),(8.61,10.51,129,138),(13.42,15.55,259,268)],
'cheetah':[(.21,2.43),(3.64,5.37,98,183),(9.01,10.97,362,404)],
'sultan':[(.78,2.31),(3.34,4.90,65,103),(8.00,10.90,163,195)],
'hellcat':[(.12,1.31,57,82),(3.68,5.47,139,162),(11.38,14.5,271,280)],
'juniper':[(.25,1.49),(4.02,5.83,349,427),(8.05,10.21,537,610)]}
if any(name not in banks for name in sys.argv[1:]):
    raise ValueError('Unknown car ID')
for name,ranges in banks.items():
    if sys.argv[1:] and name not in sys.argv[1:]: continue
    if name=='cheetah':
        # Two of our own naturally aspirated twelve cylinder sources.
        # A wider exhaust pulse, less top-end rasp and a short paired
        # reflection for the two banks of the mid-mounted engine.
        for i,t in enumerate(ranges):
            primary=loop(load('ferrari'),*t)
            second=loop(load('aventador'),*banks['aventador'][i])
            u=np.arange(len(primary))
            def resample(sig,scale):
                return np.interp(u*scale,np.arange(len(sig)),sig,period=len(sig))
            y=resample(primary,[.87,.83,.91][i])+.32*resample(second,[.92,.71,.68][i])
            f=np.fft.rfftfreq(len(y),1/sr)
            eq=(1+.75*np.exp(-((f-142)/83)**2)+.52*np.exp(-((f-937)/310)**2))*np.exp(-(f/7200)**4)
            y=np.fft.irfft(np.fft.rfft(y)*eq,n=len(y))
            y=seam(y+.16*np.roll(y,101))
            save(name+'-'+str(i),np.tanh(y*.22/y.std()))
        continue
    x=load('flat6'  if name=='porsche' else name)
    if name=='sultan':
        # Blend the close mechanical take with steady I4 load, before seam matching.
        f=np.fft.rfftfreq(len(x),1/sr)
        ticks=np.fft.irfft(np.fft.rfft(x)*(1-np.exp(-(f/710)**4))*np.exp(-(f/5900)**4),n=len(x))
        x=load('scirocco')
        f=np.fft.rfftfreq(len(x),1/sr)
        eq=1+.67*np.exp(-((f-193)/90)**2)+.73*np.exp(-((f-1730)/1030)**2)-.32*np.exp(-((f-445)/160)**2)
        x=np.fft.irfft(np.fft.rfft(x)*eq,n=len(x))
        for i,t in enumerate(ranges):
            a,b=round(t[0]*sr),round(t[1]*sr)
            part=ticks[a:b]
            x[a:b]+=part*(.048,.033,.015)[i]*x[a:b].std()/max(1e-6,part.std())
    for i,t in enumerate(ranges):
        y=loop(x,*t,boxer=name=='porsche' and i>0,
               orders=p60.get(i) if name=='m3gtr' else None)
        assert abs(y[0]-y[-1])<.25
        save(name+'-'+str(i),y)
if sys.argv[1:]: sys.exit()
x=load('engineFX')
def fx(a,b):
    y=trim(x,a,b)
    y-=np.mean(y)
    y[:130]*=np.linspace(0,1,130)
    y[-1600:]*=np.linspace(1,0,1600)
    return y/np.max(np.abs(y))
save('inject',fx(5.54,6.62)*.93)
save('nitrous',loop(x,7.11,10.45))
save('vent',fx(11.65,13.68)*.94)
save('gear',fx(13.96,14.83)*.83)
# Natural crackle, a sharp onset and a short bass response. Each variation
# decays before its neighbour so the three taps do not merge into a whoosh.
burble=load('burble')
for i,(a,b) in enumerate([(5.745,5.935),(6.655,6.865),(2.14,2.34)]):
    v=trim(burble,a,b)
    v=v/(np.max(abs(v))+.00001)
    t=np.arange(len(v))/sr
    growl=trim(burble,.268+.013*i,.268+.013*i+.225)[:len(v)]
    growl=growl/np.max(abs(growl))
    shell=fx(3.103,3.44)[:len(v)]
    y=(1.14*v+.62*shell+.66*growl)*np.exp(-33*t)
    y[:56]*=np.linspace(0,1,56)
    y[-420:]*=np.linspace(1,0,420)
    save('pop'+str(i),np.tanh(2.62*y))
