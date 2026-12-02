#pragma once
// Accessories are true indexed-by-position triangle surfaces in model space; +Z faces the lens.
struct P3 {float x,y,z;};
inline P3 operator+(P3 a,P3 b){return {a.x+b.x,a.y+b.y,a.z+b.z};}
inline P3 operator-(P3 a,P3 b){return {a.x-b.x,a.y-b.y,a.z-b.z};}
inline P3 operator*(P3 a,float s){return {a.x*s,a.y*s,a.z*s};}
inline P3 cross3(P3 a,P3 b){return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
inline P3 unit3(P3 a){float l=std::sqrt(a.x*a.x+a.y*a.y+a.z*a.z);return a*(1.f/std::max(.000001f,l));}
struct Vtx {P3 p,n;float rgb[3],surface;};
struct Finish {unsigned rgb;float id;};
const Finish rubber{0x162427,0}, carbon{0x24343A,0}, blackGlass{0x172A32,1}, alloy{0x7F9B9F,1}, bright{0xB9D0D0,1}, chromeEdge{0x526B70,1}, enamel{0x268F8C,2}, silk{0x31B7AC,2}, darkTeal{0x185B5B,2}, tealLED{0x48D8C9,3}, pearl{0xD8E6E5,1}, pinkInlay{0xDB4E79,4}, deepPink{0x80405D,4}, inkPrint{0x18383E,5};
using Loop=vector<P3>;
struct Model{
 vector<Vtx> v;
 void vertex(P3 a,P3 n,Finish f){auto c=hexcol(f.rgb);v.push_back({a,n,{c.r,c.g,c.b},f.id});}
 void tri(P3 a,P3 b,P3 c,Finish f){auto n=unit3(cross3(b-a,c-a));vertex(a,n,f);vertex(b,n,f);vertex(c,n,f);}
 void quad(P3 a,P3 b,P3 c,P3 d,Finish f){tri(a,b,c,f);tri(a,c,d,f);}
 void bridge(const Loop&a,const Loop&b,Finish f){for(size_t i=0;i<a.size();i++){auto j=(i+1)%a.size();quad(a[i],a[j],b[j],b[i],f);}}
 void cap(const Loop&a,Finish f){P3 p{};for(auto t:a)p=p+t;p=p*(1.f/a.size());for(size_t i=0;i<a.size();i++)tri(p,a[i],a[(i+1)%a.size()],f);}
};
inline Loop rectLoop(float x,float y,float z,float w,float h,float cut){float c=std::min({cut,w*.84f,h*.84f});return {{x+w-c,y+h,z},{x-w+c,y+h,z},{x-w,y+h-c,z},{x-w,y-h+c,z},{x-w+c,y-h,z},{x+w-c,y-h,z},{x+w,y-h+c,z},{x+w,y+h-c,z}};}
inline void plate(Model&m,float x,float y,float z,float w,float h,float depth,float corner,Finish face,Finish edge,float bevel=.012f){float b=std::min({bevel,w*.18f,h*.18f,depth*.48f});auto back=rectLoop(x,y,z-depth,w-b,h-b,corner),a=rectLoop(x,y,z-depth+b,w,h,corner),b0=rectLoop(x,y,z-b,w,h,corner),front=rectLoop(x,y,z,w-b,h-b,corner);m.cap(back,edge);m.bridge(back,a,edge);m.bridge(a,b0,edge);m.bridge(b0,front,face);m.cap(front,face);}
inline void tube(Model&m,const vector<P3>&pts,float r,Finish f,int steps=9){Loop prev;for(size_t i=0;i<pts.size();i++){P3 dir=unit3(pts[std::min(i+1,pts.size()-1)]-pts[i?i-1:i]);P3 ax=unit3(cross3(dir,std::abs(dir.z)<.88f?P3{0,0,1}:P3{0,1,0})),ay=unit3(cross3(dir,ax));Loop cur;for(int j=0;j<steps;j++){float a=j*TAU/steps;cur.push_back(pts[i]+(ax*std::cos(a)+ay*std::sin(a))*r);}if(i)m.bridge(prev,cur,f);else m.cap(cur,f);prev=cur;}m.cap(prev,f);}
inline void rivet(Model&m,float x,float y,float z,float r,Finish f){Loop a,b;for(int j=0;j<10;j++){float q=j*TAU/10;a.push_back({x+r*std::cos(q),y+r*std::sin(q),z-.010f});b.push_back({x+r*.82f*std::cos(q),y+r*.82f*std::sin(q),z});}m.bridge(a,b,chromeEdge);m.cap(b,f);}
inline void zeroOne(Model&m,float x,float y,float z,float s,Finish f){ // a stencilled, custom seven-segment 01
 auto bar=[&](float X,float Y,float W,float H){plate(m,x+X*s,y+Y*s,z,W*s,H*s,.006f,.014f*s,f,f,.002f);};
 bar(-.17f,.206f,.105f,.025f);bar(-.17f,-.206f,.105f,.025f);for(float x0:{-.29f,-.05f}){bar(x0,.102f,.024f,.087f);bar(x0,-.102f,.024f,.087f);}bar(.18f,0,.033f,.227f);bar(.115f,.165f,.048f,.025f);
}
inline Model hairClasp(){Model m;auto r=[](float w,float h,float z,float c){return rectLoop(0,0,z,w,h,c);};
 auto outer=r(.78f,.91f,.115f,.114f),backOuter=r(.78f,.91f,-.110f,.114f),ob=r(.744f,.874f,-.15f,.09f),of=r(.744f,.874f,.165f,.09f),inner=r(.537f,.667f,.166f,.049f),ifront=r(.510f,.640f,.130f,.039f),iback=r(.510f,.640f,-.115f,.039f),ib=r(.547f,.676f,-.15f,.056f);
 m.bridge(outer,backOuter,carbon);m.bridge(backOuter,ob,chromeEdge);m.bridge(ob,ib,carbon);m.bridge(ib,iback,chromeEdge);m.bridge(iback,ifront,blackGlass);m.bridge(ifront,inner,alloy);m.bridge(inner,of,blackGlass);m.bridge(of,outer,chromeEdge);
 // The pink is an actual inlaid rail on both faces, leaving both apertures open.
 for(float z:{.168f,-.153f}){m.bridge(r(.703f,.833f,z,.083f),r(.664f,.794f,z,.068f),pinkInlay);m.bridge(r(.648f,.778f,z,.067f),r(.642f,.772f,z,.064f),deepPink);}
 for(float x:{-.622f,.622f})for(float y:{-.760f,.760f})rivet(m,x,y,.174f,.022f,bright);
 for(int j=0;j<4;j++){plate(m,-.588f+j*.050f,-.827f,.177f,.013f,.011f,.008f,.004f,pearl,carbon,.002f);}return m;}
inline Model tie(){Model m; // A sculpted central fold; a narrower rear blade peers out below the knot.
 auto blade=[&](bool rear){std::array<float,7> ys={.57f,.36f,.09f,-.25f,-.64f,-.91f,-1.18f};std::array<float,7> widths={.105f,.120f,.148f,.183f,.219f,.230f,.006f};Loop prior;
 for(int i=0;i<7;i++){float q=i/6.f,y=ys[i],w=widths[i]*(rear?.83f:1.f);float x=(rear?.12f+.28f*q:.019f-.18f*q*q+.10f*std::sin(4*q));float z=(rear?-.146f:.082f)+.070f*std::sin(3.6f*q);if(rear)y=.56f+(y-.56f)*.82f;Loop row={{x-w,y,z},{x-w*.16f,y,z+.038f},{x+w,y,z-.015f},{x+w,y,z-.068f},{x,y,z-.09f},{x-w,y,z-.055f}};if(i){for(int j=0;j<6;j++){int k=(j+1)%6;m.quad(prior[j],prior[k],row[k],row[j],rear?darkTeal:(j==0?silk:j==1?enamel:j==2?bright:darkTeal));}}else m.cap(row,chromeEdge);prior=row;}m.cap(prior,darkTeal);};blade(true);blade(false);
 Loop upper={{-.27f,.93f,.015f},{-.12f,.945f,.135f},{.225f,.925f,.107f},{.257f,.90f,-.065f},{0,.85f,-.15f},{-.268f,.90f,-.08f}};Loop lower={{-.117f,.564f,.069f},{-.015f,.52f,.194f},{.117f,.57f,.127f},{.12f,.55f,-.02f},{0,.55f,-.07f},{-.11f,.58f,0}};m.bridge(upper,lower,enamel);m.cap(upper,silk);m.cap(lower,darkTeal);
 tube(m,{{-.20f,.90f,-.04f},{-.33f,.99f,-.17f},{-.28f,1.10f,-.26f},{.18f,1.10f,-.27f},{.32f,1.f,-.18f},{.19f,.90f,-.04f}},.043f,rubber);
 plate(m,-.090f,-.71f,.180f,.205f,.033f,.043f,.012f,chromeEdge,rubber);plate(m,-.089f,-.704f,.184f,.141f,.009f,.007f,.003f,bright,alloy,.003f);return m;}
inline Loop sleeveLoop(float y,float rx,float rz,float ox=0,float oz=0){Loop a;for(int i=0;i<32;i++){float q=i*TAU/32;a.push_back({ox+rx*std::sin(q),y,oz+rz*std::cos(q)});}return a;}
inline Model sleeve(){Model m;struct S{float y,x,z,off;Finish f;};const S s[]={{-.96f,.62f,.43f,-.04f,rubber},{-.928f,.654f,.46f,-.04f,chromeEdge},{-.865f,.646f,.452f,-.04f,silk},{-.825f,.602f,.424f,-.04f,chromeEdge},{-.57f,.523f,.395f,-.018f,carbon},{-.17f,.441f,.34f,.005f,rubber},{.28f,.350f,.274f,.036f,carbon},{.73f,.287f,.245f,.05f,rubber},{.80f,.31f,.258f,.05f,chromeEdge},{.83f,.32f,.265f,.05f,silk},{.918f,.32f,.265f,.05f,enamel},{.943f,.292f,.243f,.05f,alloy}};Loop prev;for(int i=0;i<(int)std::size(s);i++){auto a=sleeveLoop(s[i].y,s[i].x,s[i].z,s[i].off);if(i)m.bridge(prev,a,s[i].f);prev=a;}
 auto ia=sleeveLoop(.943f,.24f,.19f,.05f),ib=sleeveLoop(.78f,.221f,.17f,.05f);m.bridge(prev,ia,chromeEdge);m.bridge(ia,ib,rubber);auto la=sleeveLoop(-.96f,.55f,.36f,-.04f);m.bridge(sleeveLoop(-.96f,.62f,.43f,-.04f),la,enamel);m.bridge(la,sleeveLoop(-.72f,.495f,.324f,-.032f),rubber);
 // Sloped operating panel sits flush against the tapered sleeve, with keys, faders and screws.
 Model q;plate(q,0,0,.020f,.252f,.554f,.073f,.051f,chromeEdge,rubber);plate(q,0,0,.037f,.229f,.526f,.030f,.034f,blackGlass,carbon);plate(q,0,.318f,.051f,.177f,.144f,.018f,.018f,darkTeal,alloy);zeroOne(q,-.054f,.330f,.062f,.36f,tealLED);
 for(int i=0;i<5;i++){float h=.02f+.012f*((i*3)%5);plate(q,.059f+.019f*i,.232f+h,.065f,.006f,h,.008f,.002f,silk,carbon,.001f);}for(int i=0;i<3;i++){float x=-.122f+i*.122f;plate(q,x,.037f,.063f,.013f,.090f,.01f,.004f,rubber,carbon);plate(q,x,.016f+.027f*i,.07f,.032f,.016f,.011f,.004f,alloy,rubber);}
 for(int i=0;i<7;i++){float x=-.158f+i*.053f;plate(q,x,-.308f,.062f,.0225f,.109f,.022f,.006f,pearl,chromeEdge,.003f);if(i!=2&&i!=6)plate(q,x+.024f,-.252f,.081f,.016f,.065f,.023f,.004f,rubber,carbon,.002f);}for(float x:{-.195f,.195f})for(float y:{-.464f,.464f})rivet(q,x,y,.055f,.012f,bright);
 for(auto v:q.v){float y=v.p.y;v.p.y-=.055f;v.p.z+=.356f-.147f*y;v.n=unit3({v.n.x,v.n.y+.147f*v.n.z,v.n.z});m.v.push_back(v);}return m;}
inline Model upperArm(){Model m; // The left-upper-arm marking, carried as a curved silver swatch rather than a whole figure.
 constexpr int N=28;for(int i=0;i<N;i++){float a=-1.48f+i*2.96f/N,b=-1.48f+(i+1)*2.96f/N;auto at=[](float t,float y,float r){return P3{std::sin(t)*r,y,(std::cos(t)-.59f)*r};};for(float z:{.96f,.90f})m.quad(at(a,-.55f,z),at(b,-.55f,z),at(b,.57f,z),at(a,.57f,z),z>.92f?alloy:rubber);for(float y:{-.55f,.57f})m.quad(at(a,y,.9f),at(b,y,.9f),at(b,y,.96f),at(a,y,.96f),bright);m.quad(at(a,-.45f,.967f),at(b,-.45f,.967f),at(b,-.416f,.967f),at(a,-.416f,.967f),enamel);}
 Model mark;zeroOne(mark,0,.016f,.002f,1.85f,inkPrint);for(auto v:mark.v){float x=v.p.x,a=x/.972f;v.p={std::sin(a)*.973f,v.p.y,(std::cos(a)-.59f)*.973f+.012f};v.n={std::sin(a),0,std::cos(a)};m.v.push_back(v);}return m;}
inline Model headset(){Model m;vector<P3> band,trim;for(int i=0;i<=32;i++){float a=-.10f+(PI+.14f)*i/32;P3 q={.78f*std::cos(a),.15f+.90f*std::sin(a),-.23f-.12f*std::sin(a)};band.push_back(q);trim.push_back({q.x*.998f,q.y+.044f,q.z+.057f});}tube(m,band,.076f,rubber,12);tube(m,trim,.016f,alloy,8);
 plate(m,.742f,.062f,-.105f,.136f,.241f,.235f,.090f,chromeEdge,rubber,.035f);plate(m,.752f,.061f,-.07f,.095f,.178f,.047f,.054f,enamel,carbon);
 plate(m,-.625f,.029f,-.038f,.306f,.403f,.270f,.112f,carbon,rubber,.062f);plate(m,-.636f,.035f,.078f,.313f,.375f,.134f,.114f,alloy,rubber,.046f);plate(m,-.646f,.042f,.111f,.267f,.324f,.041f,.085f,blackGlass,carbon);plate(m,-.645f,.210f,.124f,.198f,.028f,.014f,.010f,enamel,carbon);for(int j=0;j<5;j++)plate(m,-.759f+j*.048f,-.108f,.125f,.012f,.065f,.009f,.004f,chromeEdge,carbon,.002f);
 rivet(m,-.548f,-.203f,.159f,.078f,chromeEdge);rivet(m,-.548f,-.203f,.171f,.044f,tealLED);tube(m,{{-.546f,-.205f,.163f},{-.465f,-.379f,.25f},{-.202f,-.526f,.34f},{.071f,-.575f,.374f},{.389f,-.572f,.40f},{.610f,-.523f,.405f}},.038f,chromeEdge,10);plate(m,.681f,-.504f,.491f,.158f,.075f,.158f,.066f,rubber,blackGlass,.024f);for(int i=0;i<5;i++)rivet(m,.603f+.034f*i,-.50f,.494f,.009f,alloy);return m;}
