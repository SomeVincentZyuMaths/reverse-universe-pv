"""Compare the small oscilloscope in independently decoded H.264 frames with the source PCM."""
import subprocess
from pathlib import Path
import numpy as np

def check_signal(video:Path,src:np.ndarray):
    # Times lie on the original frame grid in dark, normally lit shots. The check is on the
    # moving line only (not its blue antenna, frame ticks or static centre rail).
    rows=[];scale=1.2; xx=np.arange(18,151);ys=(np.arange(44)+46+.5)/scale
    x=(xx+1588+.5)/scale;line0=56.0
    for t in (24.00,32.75,51.75,63.40,70.00,128.00,145.00,161.00):
        cmd=['ffmpeg','-nostdin','-v','error','-ss',f'{t:.6f}','-i',str(video),'-map','0:v:0','-frames:v','1','-vf','crop=172:44:1588:46,format=rgb24','-f','rawvideo','pipe:1']
        img=np.frombuffer(subprocess.check_output(cmd),dtype=np.uint8).reshape(44,172,3).astype(float)
        blue=(img[:,:,2]-img[:,:,0])[:,xx];blue-=np.median(blue,axis=0);w=np.maximum(blue-18,0)**2
        good=w.sum(axis=0)>155;assert good.sum()>80,('Scope is not visible',t,int(good.sum()))
        y=(ys[:,None]*w).sum(axis=0)/np.maximum(1,w.sum(axis=0));start=max(0,int(np.float32(t)*12000)-123)
        for j in range(32):
            if src[start+j]<=0<src[start+j+1]:start+=j;break
        # The GPU frame clock is single precision; at a frame boundary its authoring millisecond may
        # differ by one sample. The zero-crossing trigger is tested with just that one-sample tolerance.
        coeff=[]
        for delta in (-1,0,1):
            q=src[start+delta+2*np.arange(89)];pred=np.interp(x,np.linspace(1325,1463,89),q)
            coeff.append(float(np.corrcoef(pred[good],(line0-y)[good])[0,1]))
        r=max(coeff); rows.append({'at_s':t,'samples':int(good.sum()),'correlation':round(r,4)})
    assert min(v['correlation'] for v in rows)>.72,('Scope does not match the source audio',rows)
    return rows
