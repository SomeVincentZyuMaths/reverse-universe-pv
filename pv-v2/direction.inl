// Pose values are in camera space, so the edge of the near clasp really crosses the near plane.
void accessoryPose(int kind,int layer){
 float t=u.clock.r,roll=u.rot.b,pitch=u.rot.r,yaw=u.rot.g;
 float sign=u.opt.r==1?1.f:-1.f;float a=t,second=0,third=0;bool has=false;
 for(auto q:std::array<std::array<float,3>,3>{{{46.04f,46.69f,47.56f},{111.65f,112.30f,113.17f},{125.55f,126.25f,126.90f}}}){
  if(t>=q[0]&&t<q[0]+14.f){has=true;a=t-q[0];second=q[1]-q[0];third=q[2]-q[0];}}
 auto curve=[](float lo,float hi,float x){return smooth((x-lo)/(hi-lo));};
 if(kind==0){
  float tilt=.18f*std::sin(t*.39f)+.08f*std::cos(t*.67f);float turn=.19f*std::sin(t*.35f);float baseRoll=.15f*std::sin(t*.34f)+.12f*std::sin(roll);
  C4 nearPose={.19f+tilt,-.36f+turn,-.34f+baseRoll,.88f},farPose={-.25f-.7f*tilt,.48f-turn,.23f+baseRoll,.79f};
  C4 nearMove={-.17f*sign,-.10f,.35f,0},farMove={.48f*sign,.32f,-.77f,0};
  if(has){float sw=curve(.0f,.57f,a),reply=curve(second,second+.66f,a),line=curve(third-.71f,third-.055f,a),settle=curve(third-.22f,third+.87f,a);float d=a-third;
   nearPose.g+=PI*sw;farPose.g-=PI*reply;nearPose.r=mixf(nearPose.r,0,line);nearPose.g=mixf(nearPose.g,PI,line);nearPose.b=mixf(nearPose.b,-.13f,line);nearMove.r*=1-line;nearMove.g*=1-line;
   nearMove.b=d<0?mixf(.35f,u.cam.a,std::pow(sat((a-third+.43f)/.43f),2.0f)):mixf(u.cam.a,u.cam.a+1.8f,curve(third,third+.55f,a));
   farMove.r=mixf(farMove.r,-.14f*sign,settle);farMove.g=mixf(farMove.g,-.08f,settle);farMove.b=mixf(farMove.b,.47f,settle);farPose.a=mixf(farPose.a,.96f,settle);farPose.g+=.32f*settle;
   nearMove.a=(d>-.36f&&d<.03f)?sat((d+.36f)/.39f):0;farMove.a=(d>-.22f&&d<.27f)?sat((d+.22f)/.49f):0;
   if(d>.63f){float back=curve(.63f,1.70f,d);nearPose={-.23f,.43f+.13f*std::sin(t*.31f),.24f+baseRoll,.71f*back};nearMove={.49f*sign,.32f,-.86f,0};}
  }u.pose=layer?farPose:nearPose;u.move=layer?farMove:nearMove;return;
 }
 float onBeat=u.clock.a;float r=.26f*std::sin(roll)+.12f*std::sin(t*.36f),flip=0;
 if(kind==1){for(float at:{44.5f,73.73f,163.55f}){float dt=t-at;if(dt>-.14f&&dt<1.7f)flip+=(std::sin(PI*curve(-.14f,1.7f,dt)))*1.42f;}
  u.pose={.18f+.23f*std::sin(t*.26f),-.31f+.32f*std::sin(t*.47f)+flip,-.34f+r,1.08f};}
 if(kind==2)u.pose={-.15f+.22f*std::sin(t*.32f),-.28f+.43f*std::sin(t*.44f),-.26f+r*.90f,1.04f};
 if(kind==3)u.pose={.07f+.24f*std::sin(t*.30f),-.13f+.42f*std::sin(t*.39f),-.13f+r*.74f,1.09f};
 if(kind==4)u.pose={-.19f+.24f*std::sin(t*.32f),-.16f+.48f*std::sin(t*.41f),-.22f+r,1.05f};
 u.move={0,-.018f+.025f*std::sin(t*.91f),.12f+.04f*onBeat,0};
}
