import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
const root=path.resolve(process.argv[3]||path.join(here,'..'));
const text=p=>fs.readFileSync(p,'utf8').replace(/^\uFEFF/,'');
const clean=s=>s.replace(/\s+/g,'');
const fail=(ok,msg)=>{if(!ok)throw Error(msg);};
const provider=JSON.parse(text(process.argv[2]));
const lrc=n=>text(path.join(root,'lyric',n+'.lrc')).split(/\r?\n/).map(s=>s.match(/^\[(\d+):(\d+\.\d+)\](.*)$/)).filter(m=>m&&(+m[1]*60+ +m[2])>=14&&m[3].trim()).map(m=>m[3].trim());
const [ja,zh,ro]=['ja','zh','roma'].map(lrc);
const y=provider.yrc.lyric.split('\n').filter(s=>/^\[(?!0,)\d+,\d+\]/.test(s));
const wordmap=text(path.join(here,'words.txt')).trimEnd().split(/\r?\n/).filter(s=>s&&!s.startsWith('#'));
fail([ja,zh,ro,y].every(a=>a.length===wordmap.length),'Lyrics line count mismatch');
const lines=wordmap.map((row,i)=>{
 const [a,b]=row.split(' :: '); let cut=-1; const raw=[];
 for(const [j,part] of a.split(' // ').entries()){if(j)cut=raw.length; raw.push(...part.split(' | ').map(w=>w.split('=')));}
 const tone=[...y[i].matchAll(/\((\d+),(\d+),\d+\)([^()]*)/g)].map(m=>({s:+m[1],e:+m[1]+ +m[2],x:clean(m[3])})).filter(n=>n.x);
 const seq=raw.map(w=>w[0]).join('');fail(seq===clean(ja[i])&&seq===tone.map(x=>x.x).join(''),`Japanese row ${i+1}: ${seq} vs ${ja[i]}`);
 let pos=0; const words=raw.map(([jp,romaji])=>{let joined='',sy=[];while(joined.length<jp.length){const n=tone[pos++]; joined+=n.x;sy.push(n);}fail(joined===jp,'Invalid boundary '+jp);return {ja:jp,ro:romaji,start:sy[0].s,end:sy.at(-1).e,units:sy.map(q=>[q.s,q.e,q.x])};});
 const cn=b.split('|').map(t=>{const [ref,x]=t.split('='); const on=[];for(const r of ref.split(',')){const [lo,hi]=r.split('-').map(Number);for(let k=lo;k<=(hi||lo);k++)on.push(k-1);}fail(on.every(k=>k>=0&&k<words.length),'Chinese ref '+ref);return {text:x,on};});
 fail(clean(cn.map(c=>c.text).join(''))===clean(zh[i]),`Chinese row ${i+1}: ${cn.map(c=>c.text).join('')} vs ${zh[i]}`);
 fail(words.every((_,k)=>cn.some(c=>c.on.includes(k))),`Missing Chinese cue in row ${i+1}`);
 return {line:i+1,start:words[0].start,end:words.at(-1).end,breakBefore:cut,words,zh:cn,sourceRomaji:ro[i]};
});
// The sparse reprise and the first chorus share the same recorded melody. Local center-spectrum correlation over six windows gives +65.61–65.62 s. Three provider lines otherwise use evenly spaced character tags.
const retime=(target,reference,start,end)=>{const t=lines[target-1],r=lines[reference-1];fail(t.words.map(w=>w.ja).join('|')===r.words.map(w=>w.ja).join('|'),'repeat mismatch');const cv=m=>Math.round(start+(m-r.start)*(end-start)/(r.end-r.start));t.start=start;t.end=end;t.words.forEach((w,i)=>{const v=r.words[i];w.start=cv(v.start);w.end=cv(v.end);w.units=v.units.map(([a,b,x])=>[cv(a),cv(b),x]);});};
retime(15,38,42450,44040);retime(39,16,109660,111620);retime(40,17,111650,114450);
for(let i=1;i<lines.length;i++)fail(lines[i-1].end<=lines[i].start,'overlapping vocal lines '+i);
const audio=path.join(root,'music','502455386.mp3');const sha256=createHash('sha256').update(fs.readFileSync(audio)).digest('hex');
const duration=+execFileSync('ffprobe',['-v','error','-show_entries','format=duration','-of','csv=p=0',audio],{encoding:'utf8'}).trim();
const hz=100;function env(filter){const sr=8000,hop=sr/hz;const b=execFileSync('ffmpeg',['-v','error','-i',audio,'-af',filter,'-ac','1','-ar',''+sr,'-f','f32le','pipe:1'],{maxBuffer:24e6});const smp=new Float32Array(b.buffer,b.byteOffset,b.length/4);let v=[],flux=[],prev=-50;for(let s=0;s+hop<=smp.length;s+=hop){let sum=0;for(let k=s;k<s+hop;k++)sum+=smp[k]**2;const db=10*Math.log10(1e-7+sum/hop);v.push(db);flux.push(Math.max(0,Math.min(10,db-prev-0.3))*Math.min(1,Math.max(0,(db+52)/26)));prev=db;}return {v,flux};}
const low=env('highpass=f=42,lowpass=f=140'), high=env('highpass=f=1500,lowpass=f=3800');
const onset=low.flux.map((n,i)=>n+.48*high.flux[i]);function fold(bpm){let ang=bpm/60/hz*2*Math.PI,x=0,y=0;for(let i=300;i<Math.min(onset.length,17600);i++){const a=ang*i, e=onset[i];x+=Math.cos(a)*e;y+=Math.sin(a)*e;}return [Math.hypot(x,y),((Math.atan2(y,x)/(2*Math.PI))%1+1)%1*60/bpm];}
let best={bpm:0,power:0};for(let j=11000;j<=18000;j+=2){const bpm=j/100;const [power,phase]=fold(bpm);if(power>best.power) best={bpm,phase,power};}
const energy=[];for(let i=0;i<onset.length;i+=4){const v=Math.max(...low.flux.slice(i,i+4))*.105+Math.max(...high.flux.slice(i,i+4))*.06;energy.push(Math.round(255*Math.min(1,v)));}
const out={title:'リバースユニバース',artist:'ナユタン星人',vocal:'初音ミク',audioSha256:sha256,duration,clock:'absolute source audio milliseconds; zh.on uses zero-based Japanese word indices',timingSource:'NetEase song/lyric/v1 YRC 502455386',timingCorrections:{repeatedSections:[15,39,40],measuredOffsetSeconds:65.61,note:'Vocal reprise compared to first chorus by local spectrum matching; uniform tags replaced with phrasing of the matching take.'},beat:{bpm:best.bpm,phaseSec:+best.phase.toFixed(4)},envelopeHz:25,envelope:Buffer.from(energy).toString('base64'),lines};
fs.writeFileSync(path.join(here,'cues.json'),JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify({lines:lines.length,groups:lines.reduce((a,l)=>a+l.words.length,0),units:lines.flatMap(l=>l.words.flatMap(w=>w.units)).length,beat:out.beat,duration,first:lines[0].start,last:lines.at(-1).end}));
