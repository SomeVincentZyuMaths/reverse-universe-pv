"""Check the encoded MP4, rather than just the renderer: sample every sung word in all three rows and correlate the original audio at four positions."""
import argparse,json,math,subprocess,functools,hashlib
from pathlib import Path
import numpy as np
from scipy import signal
from PIL import ImageFont
P=argparse.ArgumentParser();P.add_argument('video',type=Path);P.add_argument('audio',type=Path);P.add_argument('--report',type=Path);args=P.parse_args();here=Path(__file__).resolve().parent;score=json.loads((here/'cues.json').read_text(encoding='utf-8-sig'));duration=score['duration'];assert hashlib.sha256(args.audio.read_bytes()).hexdigest()==score['audioSha256'];
def read(cmd):return subprocess.check_output(cmd)
info=json.loads(read(['ffprobe','-v','error','-show_entries','stream=index,codec_name,width,height,r_frame_rate,channels,sample_rate,duration,nb_frames,pix_fmt,color_space:format=duration,size','-of','json',str(args.video)]));video,audio=info['streams'][:2];assert (video['codec_name'],video['width'],video['height'],video['r_frame_rate'],video['pix_fmt'])==('h264',1920,1080,'60/1','yuv420p');assert audio['channels']==2 and int(audio['sample_rate'])==44100;assert int(video['nb_frames'])==round(duration*60) and abs(float(video['duration'])-float(audio['duration']))<.025
rate=12000
def mono(p):return np.frombuffer(read(['ffmpeg','-v','error','-i',str(p),'-map','0:a:0','-ac','1','-ar',str(rate),'-f','f32le','pipe:1']),np.float32)
src,dst=mono(args.audio),mono(args.video);sync=[]
for sec in (15.2,46.2,112.1,163.1):
 start=round(sec*rate);pad=round(.2*rate);ref=src[start:start+2*rate].astype(float);candidate=dst[start-pad:start+len(ref)+pad].astype(float);corr=signal.correlate(candidate,ref,mode='valid',method='fft');i=int(np.argmax(corr));matched=candidate[i:i+len(ref)];r=float(np.dot(ref,matched)/(np.linalg.norm(ref)*np.linalg.norm(matched)));lag=1000*(i-pad)/rate;assert abs(lag)<16.7 and r>.93,(sec,lag,r);sync.append({'at_s':sec,'lag_ms':round(lag,3),'correlation':round(r,5)})
shots=[(0,0,1),(14.95,0,1),(28.31,1,2),(42.45,2,1),(46.04,3,1),(59.84,3,2),(73.73,2,1),(80.48,2,1),(93.87,4,2),(108.03,6,1),(114.79,3,2),(121.26,5,1),(139.17,4,2),(149.30,0,1)];accents=['DEFF69','9AFFCF','AF2446','EBFF67','A5FFDF','D3FF86','1648A5'];families={'base':'ZenKakuGothicNew-Bold.ttf','ser':'ShipporiMinchoB1-ExtraBold.ttf','hero':'DelaGothicOne-Regular.ttf','ro':'SpaceGrotesk-Variable.ttf','cn':'NotoSansSC-Variable.ttf'}
@functools.lru_cache(maxsize=None)
def font(kind,size):
 f=ImageFont.truetype(str(here/'fonts'/families[kind]),size)
 if kind in ('ro','cn'):f.set_variation_by_name('Medium')
 return f
def width(s,k,size):return font(k,size).getlength(s)
def smooth(x):x=np.clip(x,0,1);return x*x*(3-2*x)
W,H=960,540;scale=W/1600; checks=[]
for idx,l in enumerate(score['lines']):
 ws=l['words'];n=len(ws);cut=l['breakBefore'] if l['breakBefore']>0 else n;two=cut<n;hook=idx in (16,39,44)
 for k,word in enumerate(ws):
  fr=round((word['start']+word['end'])*.0005*60);t=fr/60;ms=round(t*1000);sid=max(i for i,v in enumerate(shots) if t>=v[0]);_,pal,side=shots[sid];kind='ser' if sid==13 else ('hero' if hook else 'base');x=88 if side==1 else 636;avail=923 if side==1 else 872;sign=1 if side==1 else -1;indent=([37,15,0][idx%3] if two else 0);a=(ms-l['start'])/1000;entry=(1-np.clip(a/.17,0,1))**3;tx=sign*(5*math.sin(t*.30)-11*entry);ty=4*math.sin(t*.41+sid)+entry*10;angle=sign*(.34*math.sin(t*.31+sid)-.45*entry);zoom=1
  if hook:
   swap=smooth((ms-ws[1]['start']+95)/470);release=smooth((ms-ws[2]['start']+55)/700);tx+=sign*(-20+42*swap-24*release);ty+=9-19*swap+7*release;angle+=sign*(-1.8+3.4*swap-1.7*release);zoom=.95+.066*swap-.026*release
  def rect(x0,y0,x1,y1):
   corners=np.array([[x0,y0],[x1,y0],[x0,y1],[x1,y1]]);org=np.array([x+avail*.32,448]);pts=(corners-org)*zoom+org;rot=np.array([x+avail*.25,430]);sn,cs=math.sin(math.radians(angle)),math.cos(math.radians(angle));pts=(pts-rot)@np.array([[cs,sn],[-sn,cs]])+rot+[tx,ty];lo=np.floor(pts.min(axis=0)*scale-2).astype(int);hi=np.ceil(pts.max(axis=0)*scale+2).astype(int);return tuple([*lo,*hi])
  def gw(ww,kind,sz,roman,gap):return sum(width(w['ro' if roman else 'ja'],kind,sz) for w in ww)+max(0,len(ww)-1)*gap
  z=int(min((112 if two else (155 if n==1 else 137)),(avail-12)*100/max(1,gw(ws[:cut],kind,100,False,2)),(avail-indent-12)*100/max(1,gw(ws[cut:],kind,100,False,2))));top=405 if two else 476;last=top+z*1.12 if two else top;rb=top-z*.91-33;cb=last+(87 if two else 96);rw=gw(ws,'ro',32,True,11);rs=32 if rw<=avail-8 else max(18,int(32*(avail-12)/rw));cw=sum(width(v['text'],'cn',38) for v in l['zh']);cz=38 if cw<=avail-28 else max(23,int(38*(avail-34)/cw));rx=x+sum(width(w['ro'],'ro',rs)+11 for w in ws[:k]);jx=x+(indent if k>=cut else 0)+sum(width(w['ja'],kind,z)+2 for w in ws[(cut if k>=cut else 0):k]);jb=last if k>=cut else top
  rr=[rect(rx,rb-rs*.81,rx+width(word['ro'],'ro',rs),rb+rs*.20)];jj=[rect(jx,jb-z*.94,jx+width(word['ja'],kind,z),jb+z*.07)];zz=[];cx=x+20
  for c in l['zh']:
   ww=width(c['text'],'cn',cz)
   if k in c['on']:zz.append(rect(cx,cb-cz*.90,cx+ww,cb+cz*.09))
   cx+=ww
  checks.append((fr,idx+1,k+1,pal,[rr,jj,zz]));
selection="select='"+'+'.join('eq(n,%d)'%r[0] for r in checks)+"',scale=960:540:flags=area,format=rgb24";proc=subprocess.Popen(['ffmpeg','-v','error','-xerror','-threads','8','-i',str(args.video),'-map','0:v:0','-vf',selection,'-fps_mode','passthrough','-f','rawvideo','pipe:1'],stdout=subprocess.PIPE);success=[0,0,0];fails=[];mins=[1000000]*3
for frame,li,k,pal,blocks in checks:
 raw=proc.stdout.read(W*H*3);assert len(raw)==W*H*3,('missing frame',li,k);img=np.frombuffer(raw,np.uint8).reshape(H,W,3);color=np.frombuffer(bytes.fromhex(accents[pal]),np.uint8).astype(np.int16)
 for j,boxes in enumerate(blocks):
  count=0
  for x,y,X,Y in boxes:
   assert 0<x<X<W and 0<y<Y<H,(li,k,j,x,y,X,Y);crop=img[y:Y,x:X].astype(np.int16);count+=int((np.max(np.abs(crop-color),axis=2)<45).sum())
  mins[j]=min(mins[j],count)
  if count>=4:success[j]+=1
  else:fails.append([li,k,j,count])
assert not proc.stdout.read(1);assert proc.wait()==0;report={'video':video,'audio':audio,'bytes':int(info['format']['size']),'song_s':duration,'lyric_lines':len(score['lines']),'word_groups':len(checks),'rendered_color_checks':dict(zip(('romaji','japanese','chinese'),success)),'minimum_accent_pixels':mins,'audio_sync':sync,'unmatched':fails};print(json.dumps(report,ensure_ascii=False,indent=2));
if args.report:args.report.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
assert not fails,'Inspect listed cue frames'
