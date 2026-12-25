// Shared shader pieces. Every scene draws its light the same way: more light = more dots.

/** Uniforms every dot shader sees. `u` is the design unit: 1/900 of the window height. */
export const COMMON = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D;
uniform mat4 uView, uProj; uniform vec3 uCam; uniform vec2 uRes;
uniform float uF, uPx, uDens, uTime, uSize; // focal length in u, device px per u, dots per square u, seconds, dot size
uniform vec4 uPtr;                            // pointer, in device px from the bottom left, and its strength
uniform sampler2D tNoise, tFbm;
float s_(float a,float b,float x){x=clamp((x-a)/(b-a),0.,1.);return x*x*(3.-2.*x);}
float hash(uint x){x^=x>>16;x*=0x7feb352du;x^=x>>15;x*=0x846ca68bu;x^=x>>16;return float(x>>8)/16777216.;}
float rnd(int k){return hash(uint(gl_VertexID)*4u+uint(k)+7919u);}
float gauss(int k){return sqrt(-2.*log(1.-rnd(k)*.9999))*cos(6.2832*rnd(k+1));}
float vnoise(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return textureLod(tNoise,(i+f+.5)/256.,0.).r;}
float fbm(vec2 p){return textureLod(tFbm,p/16.,0.).r;}
`;

/** Puts one dot on screen: moves it aside for the pointer, sets its size. */
export const EMIT = /* glsl */ `
out float vA; out float vR;
void hide(){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;vA=0.;vR=0.;}
void emit(vec4 clip,float a,float r){
  if(clip.w<.05||a<.015){hide();return;}
  vec2 px=(clip.xy/clip.w*.5+.5)*uRes;
  if(px.x<-4.||px.y<-4.||px.x>uRes.x+4.||px.y>uRes.y+4.){hide();return;}
  vec2 q=px-uPtr.xy;float d=length(q)/uPx;float push=uPtr.z*exp(-d*d/2600.);clip.xy+=q/max(length(q),1.)*push*16.*uPx/uRes*2.*clip.w;
  if(a<.015){hide();return;}
  vR=r*uPx*uSize;float s=2.*vR+1.6;gl_PointSize=s;vA=a;gl_Position=clip;}
/** l: light 0..1, xi: this dot's own number, cand: candidates per square u here. Shows about l*uDens dots per square u. */
float shown(float l,float xi,float cand){float k=min(.66,l)*uDens/max(cand,1e-6);return clamp((k-xi)/(xi*.18+.006),0.,1.);}
float ink(float l){return .42+.58*min(1.,l*1.25)*(.7+.3*rnd(1));}
float dotR(float l){return .5+.22*rnd(2)+.16*min(l,1.);}
`;

export const DOT_FRAG = /* glsl */ `precision mediump float; in float vA; in float vR; out vec4 o;
void main(){float s=2.*vR+1.6;float d=length(gl_PointCoord-.5)*s;float a=vA*clamp(vR+.5-d,0.,1.)*min(1.,vR*1.6);o=vec4(vec3(.957,.937,.894)*a,a);}`;

/** The leg's ground, drawn once into a texture: height of the scene behind, height of the scene ahead, distance right of the road, distance along it. */
export const WORLD = /* glsl */ `
uniform sampler2D tWorld; uniform vec4 uWin; uniform float uMix; // window: min x, min z, 1/size, texel in metres; uMix 0 = scene behind, 1 = scene ahead
vec4 world(vec2 p){return textureLod(tWorld,(p-uWin.xy)*uWin.z,0.);}
float high(vec4 w){return mix(w.r,w.g,uMix);}
vec3 groundN(vec2 p,float e){return normalize(vec3(high(world(p-vec2(e,0)))-high(world(p+vec2(e,0))),2.*e,high(world(p-vec2(0,e)))-high(world(p+vec2(0,e)))));}
`;

/** Light on the ground. Formulas come from the approved mockups (chase, plain and dune scenes). */
export const GROUND = /* glsl */ `
struct Slot{int kind;vec4 frame;float k;vec3 L;vec4 lamp[5];float edge;}; // frame: origin x, origin z, cos, sin
uniform int uKind[2]; uniform vec4 uFrame[2]; uniform float uK[2]; uniform vec3 uL[2]; uniform vec4 uLampA[5]; uniform vec4 uLampB[5]; uniform float uEdge[2]; uniform vec4 uBayA[2],uBayB[2]; // the bay: view direction and shore; camera, moon and lens
uniform vec4 uCar; uniform float uHead, uBody, uTar; // car x, z, cos, sin; headlight strength; how solid the car is
vec2 toLocal(int i,vec2 p){vec2 q=p-uFrame[i].xy;return vec2(q.x*uFrame[i].z+q.y*uFrame[i].w,-q.x*uFrame[i].w+q.y*uFrame[i].z)/uK[i];}
float chaseLight(vec3 p,vec3 n,vec3 rd,float ad,float t){
  return pow(max(dot(n,uL[0]),0.),2.2)*.16*s_(6.,14.,ad)+pow(1.-max(dot(n,-rd),0.),6.)*.34*s_(7.,20.,ad)+s_(.16+.0025*t,.06,abs(ad-5.55))*.30*exp(-t*.004)+step(6.,ad)*step(ad,7.1)*.02*exp(-t*.012);}
float plainLight(int i,vec3 p,vec3 n,vec3 rd,float ad,float t){float k=uK[i];vec2 q=toLocal(i,p.xz);float far=s_(50.,110.,length(q));float tu=t/k;
  float l=pow(max(dot(n,uL[i]),0.),2.)*.10*far+pow(1.-max(dot(n,-rd),0.),6.)*.26*far;
  float f=fbm(q*.35);l+=(1.-far)*(.006+.016*pow(.5+.5*sin(q.y*2.2+9.6*f),4.))*(.4+1.2*fbm(q*.2+3.));
  float g=.55+.9*fbm(q*vec2(1.2,2.6));
  for(int j=0;j<5;j++){vec4 a=i==0?uLampA[j]:uLampB[j];if(a.w<=0.)continue;vec3 v=a.xyz-p;float d=length(v);l+=a.w*g*max(dot(n,v/d)+.05,0.)/(1.+d*d*.085/(k*k));}
  return l+s_(.05*k+.0022*t,0.,abs(ad-5.55))*uEdge[i]*exp(-tu*.006);}
float duneLight(int i,vec3 p,vec3 n,vec3 rd,float t){vec2 q=toLocal(i,p.xz);float a=q.x*5.+q.y*3.,b=q.y*6.,k=.05*s_(2.2,5.,abs(q.y));vec2 g=k*vec2(5.*cos(a)*sin(b),3.*cos(a)*sin(b)+6.*sin(a)*cos(b));g=vec2(g.x*uFrame[i].z-g.y*uFrame[i].w,g.x*uFrame[i].w+g.y*uFrame[i].z);n=normalize(n/n.y-vec3(g.x,0.,g.y));float l=pow(1.-max(dot(n,-rd),0.),3.)*.16+pow(max(dot(n,uL[i]),0.),3.)*.12;return l*(.35+.9*fbm(q*vec2(.6,1.4)));}
float bayLight(int i,vec3 p){float k=uK[i];vec2 q=toLocal(i,p.xz);vec4 A=i==0?uBayA[0]:uBayB[0],B=i==0?uBayA[1]:uBayB[1];float away=length(A.xz);vec2 z=A.xz/away,x=vec2(-z.y,z.x);float d=dot(q,z),e=dot(q,x);
  float sh=A.y+.9*sin(e*.16+1.)+.5*fbm(q*.5),w=s_(sh,sh+.25,d);float f=fbm(q*.55);
  float land=.010+.030*f*f+.010*pow(.5+.5*sin(q.x*1.1+q.y*1.7+6.*fbm(q*.3)),4.)+.10*s_(.22,0.,abs(d-sh));
  float rp=vnoise(vec2(e*.55,d*2.6-uTime*.12))*vnoise(vec2(e*1.7,d*5.5+uTime*.1));vec2 o=q-vec2(B.x,B.z);float vx=dot(o,x)/max(dot(o,z),.1)*B.w;if(dot(o,z)>away)return 0.;
  return mix(land,.004+exp(-pow((vx-A.w)/(B.y*.42),2.))*.95*pow(rp,1.5),w);}
float slotLight(int i,vec3 p,vec3 n,vec3 rd,float ad,float t){int k=uKind[i];if(k==0)return chaseLight(p,n,rd,ad,t);if(k==1)return plainLight(i,p,n,rd,ad,t);if(k==2)return duneLight(i,p,n,rd,t);if(k==3)return bayLight(i,p);return 0.;}
/** Headlights on the road, the kerbs they catch, and the dark patch under the car. */
float carGlow(vec3 p,vec3 n,vec3 rd,vec4 w,float t){vec2 c=p.xz-uCar.xy;vec2 q=vec2(c.x*uCar.z+c.y*uCar.w,-c.x*uCar.w+c.y*uCar.z);
  vec3 v=vec3(q.x-2.3,p.y-uCarY-.42,q.y);float d=length(v),ca=dot(v/d,normalize(vec3(1.,-.018,.05)));
  float I=s_(.78,.985,ca)*step(0.,q.x-2.)*(1.5*exp(-d*.030)+.35*exp(-d*.007))*uHead;
  float ad=abs(w.b),road=(1.-s_(5.9,6.1,ad))*uTar;if(road<.01&&I<.002)return 0.;
  float lines=.35+1.25*s_(.35,.75,vnoise(vec2(w.a*.12,w.b*9.)))*mix(1.,.5,s_(20.,60.,d));
  float wet=road*uHead*(.060*pow(max(dot(reflect(rd,n),normalize(vec3(.98,.2,-.12))),0.),24.)*(.4+lines)+.05*exp(-length(q-vec2(-2.9,0.))*1.2)+.006*lines); // moonlight on the road, and light around the tail

  float edge=s_(.16+.0025*t,.06,abs(ad-5.55)),kerb=step(6.,ad)*step(ad,7.1)*step(.5,fract(w.a/3.2));
  vec3 vv=vec3(c.x,0.,c.y);float al=mix(.10+.34*max(dot(n,-normalize(p-vec3(uCar.x,uCarY+.42,uCar.y))),0.)*(.5+fbm(p.xz*.6)),lines*.20,road);
  return I*(al*mix(2.2,1.,uTar)+(edge*2.2+kerb*1.6)*uTar)+wet;}
/** Haze lit by the headlights between the camera and a dot. */
float beam(vec3 p,float t){vec3 rd=(p-uCam)/t,h=vec3(uCar.z,-.018,uCar.w),o=vec3(uCar.x+uCar.z*2.3,uCarY+.42,uCar.y+uCar.w*2.3);float T=min(t,90.),s=0.;
  for(int i=0;i<7;i++){vec3 q=uCam+rd*T*(float(i)+.5)/7.-o;float d=length(q);s+=s_(.90,.975,dot(q/d,h))*exp(-d/26.)/(1.+d*.10);}return s*T/7.;}
float underCar(vec3 p){vec2 c=p.xz-uCar.xy;vec2 q=abs(vec2(c.x*uCar.z+c.y*uCar.w-.2,-c.x*uCar.w+c.y*uCar.z))-vec2(2.5,.75);return mix(1.,mix(.25,1.,s_(0.,.7,length(max(q,0.)))),uBody);}
float groundLight(vec3 p,vec4 w,vec3 n,vec3 rd,float t){float ad=abs(w.b);
  float l=uMix<.999?slotLight(0,p,n,rd,ad,t)*(1.-uMix):0.;if(uMix>.001)l+=slotLight(1,p,n,rd,ad,t)*uMix;
  l=(l+carGlow(p,n,rd,w,t))*underCar(p);l*=mix(1.,.6,s_(120.,420.,t));if(uHead>.01)l+=beam(p,t)*.085*uHead;return l;}
`.replace('uniform vec4 uCar;', 'uniform vec4 uCar; uniform float uCarY;').replace(/struct Slot[^\n]*\n/, '');

/** Light on the car, from the approved mockup. Works in the car's own space. */
export const CARLIGHT = /* glsl */ `
uniform vec3 uMoon, uFill; uniform vec4 uStudio; // moon direction, soft light direction, (strip angle, strip, rims, fill)
float carLight(vec3 p,vec3 n,vec3 rd,float m,float o){vec3 r=reflect(rd,n);float fr=pow(1.-max(dot(-rd,n),0.),3.);
  float k=pow(max(dot(r,uMoon),0.),7.)*1.1+fr*.55*s_(-.35,.5,dot(n,uMoon)+n.y*.6)+pow(max(dot(n,uMoon),0.),2.)*.35;
  k+=s_(.34,.05,abs(atan(r.z,r.y)-uStudio.x))*step(0.,r.y)*uStudio.y;
  k+=.004+uStudio.w*(m<1.5||(m>2.5&&m<3.5)?1.:.45)*pow(max(dot(n,uFill),0.),1.6);
  if(m>3.5&&m<4.5)k=fr*.75+max(n.y,0.)*.10+pow(max(dot(r,uMoon),0.),5.)*.22+.01;
  if(m>1.5&&m<2.5)k*=.3;
  if(m>5.5)k=.004;else if(m>4.5)return uStudio.z*(.30+1.1*pow(max(n.z*sign(p.z),0.),2.))+k*.2;
  return k*mix(.2,1.,o);}
`;
