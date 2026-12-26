// Shared shader pieces. Every scene draws its light the same way: more light = more dots.

/** Uniforms every dot shader sees. `u` is the design unit: 1/900 of the window height. */
export const COMMON = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D;
uniform mat4 uView, uProj; uniform vec3 uCam; uniform vec2 uRes;
uniform float uF, uPx, uDens, uTime, uSize; // focal length in u, device px per u, dots per square u, seconds, dot size
uniform vec4 uPtr;                            // pointer, in device px from the bottom left, and its strength
uniform sampler2D tNoise, tFbm;
uniform mat4 uPast;                           // the camera a moment ago
#ifdef SURFACE
#define DOT 0
#elif defined(LINES)
#define DOT (gl_VertexID>>1)
#else
#define DOT gl_VertexID
#endif
float s_(float a,float b,float x){x=clamp((x-a)/(b-a),0.,1.);return x*x*(3.-2.*x);}
float hash(uint x){x^=x>>16;x*=0x7feb352du;x^=x>>15;x*=0x846ca68bu;x^=x>>16;return float(x>>8)/16777216.;}
float rnd(int k){return hash(uint(DOT)*4u+uint(k)+7919u);}
float gauss(int k){return sqrt(-2.*log(1.-rnd(k)*.9999))*cos(6.2832*rnd(k+1));}
float vnoise(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return textureLod(tNoise,(i+f+.5)/256.,0.).r;}
float fbm(vec2 p){return textureLod(tFbm,p/16.,0.).r;}
`;

/** Puts one dot on screen: moves it aside for the pointer, sets its size. */
export const EMIT = /* glsl */ `
out float vA; out float vR; out vec2 vL;
void hide(){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;vA=0.;vR=0.;vL=vec2(0.);}
void emit(vec4 clip,float a,float r){
  if(clip.w<.05||a<.006){hide();return;}
  vec2 px=(clip.xy/clip.w*.5+.5)*uRes;
  if(px.x<-4.||px.y<-4.||px.x>uRes.x+4.||px.y>uRes.y+4.){hide();return;}
  vec2 q=px-uPtr.xy;float d=length(q)/uPx;float push=uPtr.z*exp(-d*d/2600.);clip.xy+=q/max(length(q),1.)*push*16.*uPx/uRes*2.*clip.w;
  vR=r*uPx*uSize;float s=2.*vR+1.6;gl_PointSize=s;vA=a;vL=vec2(0.);gl_Position=clip;}
/** How far something that stands still in the world has moved across the picture in the last moment, in px. */
vec2 way(vec3 p,vec4 clip){vec4 was=uPast*vec4(p,1.);return was.w<.3||clip.w<.3?vec2(0.):(was.xy/was.w-clip.xy/clip.w)*.5*uRes;}
/** A dot that stands still in the world. While the camera moves it becomes a line along its way, as in a photo of a night race: dots that jump from place to place look like static.
 *  A longer line is fainter, so the light stays the same. most: the longest line, in units. */
void still(vec4 clip,vec2 d,float a,float r,float most){
  float l=length(d);if(l<.6){emit(clip,a,r);return;}d*=min(1.,most*uPx/l);l=min(l,most*uPx);float w=2.*r*uPx*uSize,thin=w/(w+l),x=rnd(6),keep=pow(thin,.3);a*=clamp((keep-x)/(x*.25+.01),0.,1.)*thin/keep;
#ifdef LINES
  a=min(1.,a*w);if(a<.004){hide();return;}gl_PointSize=1.;vR=0.;vL=vec2(0.);vA=a;if((gl_VertexID&1)==1)clip.xy+=d/uRes*2.*clip.w;gl_Position=clip;
#else
  emit(vec4(clip.xy+d/uRes*clip.w,clip.zw),a,r);if(vA>0.){vL=d*.5;gl_PointSize+=l;}
#endif
}
/** Ground with hardly any light on it stays black. A few dots here and there only look like dirt. */
float clean(float l){return l*s_(.015,.18,l);}
/** l: light 0..1, xi: this dot's own number, cand: candidates per square u here. Shows about l*uDens dots per square u. */
float shown(float l,float xi,float cand){float k=min(.66,l)*uDens/max(cand,1e-6);return clamp((k-xi)/(xi*.18+.006),0.,1.);}
float ink(float l){return .42+.58*min(1.,l*1.25)*(.95+.05*rnd(1));}
float dotR(float l){return .52+.04*rnd(2)+.16*min(l,1.);}
`;

export const DOT_FRAG = /* glsl */ `precision mediump float; in float vA; in float vR; in vec2 vL; out vec4 o;
void main(){float L=length(vL),s=2.*vR+1.6+2.*L;vec2 q=(gl_PointCoord-.5)*vec2(s,-s);if(L>0.){vec2 e=vL/L;q-=e*clamp(dot(q,e),-L,L);}float d=length(q);float a=vA*clamp(vR+.5-d,0.,1.)*min(1.,vR*1.6);o=vec4(vec3(.957,.937,.894)*a,a);}`;

export const LINE_FRAG = /* glsl */ `precision mediump float; in float vA; out vec4 o; void main(){o=vec4(vec3(.957,.937,.894)*vA,vA);}`;

/** The circuit for shaders. `tWorld`: metres right of the road and which road point is nearest. `tPath`: the road itself, one column per point. */
export const ROAD_GLSL = /* glsl */ `
uniform sampler2D tWorld, tPath; uniform vec4 uWin; uniform vec3 uLap; // window: min x, min z, 1/size, pixels; lap: length, step, points
uniform vec4 uCar; uniform float uHead, uMast; // car x, z, cos, sin; headlights; metres between light masts
struct Spot { float off, s; int i; };
Spot spot(vec2 p){Spot r;vec2 q=(p-uWin.xy)*uWin.z;vec4 w=textureLod(tWorld,q,0.);r.off=w.r;r.s=0.;r.i=0;if(w.r<-31.||w.r>16.)return r;
  int i=int(texelFetch(tWorld,ivec2(q*uWin.w),0).g+.5),n=int(uLap.z);i=((i%n)+n)%n;vec4 A=texelFetch(tPath,ivec2(i,0),0);float k=texelFetch(tPath,ivec2(i,1),0).r;vec2 d=p-A.xy;
  r.off=dot(d,vec2(-A.w,A.z));r.s=float(i)*uLap.y+dot(d,A.zw)/max(1.-r.off*k,.3);if(r.s>uLap.x*.5)r.s-=uLap.x;r.i=i;return r;}
/** Road point at a distance: place, direction and a second row of numbers. */
void along(float s,int row,out vec4 P,out vec4 Q){int n=int(uLap.z);float u=mod(s,uLap.x)/uLap.y;int i=int(u)%n,j=(i+1)%n;float t=fract(u);P=mix(texelFetch(tPath,ivec2(i,0),0),texelFetch(tPath,ivec2(j,0),0),t);Q=mix(texelFetch(tPath,ivec2(i,row),0),texelFetch(tPath,ivec2(j,row),0),t);}
/** Light from the masts: one pool after another down the road. */
float pool(float s){float d=(fract(s/uMast+.5)-.5)*uMast;return exp(-d*d/58.);}
vec2 toCar(vec2 p){vec2 c=p-uCar.xy;return vec2(c.x*uCar.z+c.y*uCar.w,-c.x*uCar.w+c.y*uCar.z);}
float beamAt(vec3 p){vec2 q=toCar(p.xz);vec3 v=vec3(q.x-2.3,p.y-.42,q.y);float d=length(v),ca=dot(v/max(d,.01),normalize(vec3(1.,-.018,0.)));return s_(.78,.985,ca)*step(0.,q.x-2.)*(1.5*exp(-d*.030)+.30*exp(-d*.007))*uHead;}
`;

/** Light on the ground: road, kerbs, grid, pit lane, land and the bay. */
export const GROUND = /* glsl */ `
uniform vec4 uLampA[5], uLampB[5]; uniform float uK[2]; // lamps of the two nearest projects, and how large those sets are
uniform vec4 uBay; uniform vec4 uGlint; // bay: direction and distance of the shore; glint: direction of the moon, half width, strength
uniform vec4 uPits; uniform float uLine; uniform vec2 uPole; // pit building: from, to, how far left it stands, middle of the first garage; start line; the front box of the grid, as POLE in world/circuit.ts
float lampLight(vec3 p){float l=0.;for(int k=0;k<2;k++)for(int j=0;j<5;j++){vec4 a=k==0?uLampA[j]:uLampB[j];if(a.w<=0.)continue;vec3 v=a.xyz-p;float d=length(v);l+=a.w*max(v.y/d+.05,0.)/(1.+d*d*.085/(uK[k]*uK[k]));}return l;}
float land(vec2 p,float t){float f=fbm(p*.11);return (.004+.013*pow(.5+.5*sin(p.y*.7+9.6*f),4.))*(.4+1.2*fbm(p*.06+3.))*exp(-t*.0016);}
float bay(vec3 p,float e,float t){float f=fbm(p.xz*.03);float side=dot(p.xz,vec2(-uBay.y,uBay.x));float sh=uBay.z+18.*sin(side*.008+1.)+11.*fbm(p.xz*.022),w=s_(sh,sh+5.,e);
  vec2 v=normalize(p.xz-uCam.xz);float a=abs(atan(v.x*uGlint.y-v.y*uGlint.x,dot(v,uGlint.xy)));
  float rp=vnoise(vec2(side*.026,e*.115-uTime*.12))*vnoise(vec2(side*.076,e*.245+uTime*.1));return mix(.012+.030*f*f+.10*s_(5.,0.,abs(e-sh)),.004+exp(-pow(a/(uGlint.z*.45),2.))*.95*pow(rp,1.5)*uGlint.w,w)*mix(1.,.55,s_(300.,900.,t));}
float hs(float i){return fract(sin(i*12.99+4.1)*437.5);}
/** Which bay of the pit building this is: number, metres from its middle, width. The same as BAYS in world/garages.ts. */
vec3 bayAt(float s){float z=s-uPits.w+5.,L=(uPits.w-5.-uPits.x)/3.,R=(uPits.y-uPits.w-25.)/14.;if(z<0.){float i=floor(z/L);return vec3(i,z-(i+.5)*L,L);}if(z<30.){float i=floor(z/10.);return vec3(i,z-(i+.5)*10.,10.);}z-=30.;float i=floor(z/R);return vec3(i+3.,z-(i+.5)*R,R);}
/** Inside a garage: a smooth floor that mirrors the ring of light on the ceiling, a painted edge, and the place for the car. */
float garageFloor(float x,float g,vec3 rd,int n){if(x<-10.||abs(g)>4.5)return .004;
  float f=vnoise(vec2(x,g)*5.),l=.17+.08*f+.13*exp(-(g*g*.09+(x+5.1)*(x+5.1)*.04));
  // the ceiling, seen in the floor: follow the look down to the floor and up again to 3.2 metres
  float k=3.2/max(-rd.y,.02);vec2 d=rd.xz*k;vec4 A=texelFetch(tPath,ivec2(n,0),0);float gx=dot(d,A.zw)+g,xx=dot(d,vec2(-A.w,A.z))+x;
  vec2 q=abs(vec2(gx,xx+5.1))-vec2(3.,4.3);float e=abs(max(q.x,q.y));l+=.75*exp(-e*e*6.)*(.6+.4*f);
  vec2 m=abs(vec2(g,x+6.5))-vec2(1.55,3.1);float b=max(m.x,m.y);l+=s_(.05,.02,abs(b))*.45;
  l+=s_(.05,.02,abs(abs(g)-4.2))*.4;return l;}
/** Pit lane floor: light from the doors and the truss, painted lines, a box in front of every garage. x runs from the doors to the pit wall. */
float pitFloor(float x,float s,float t,vec3 rd,int n){vec3 B=bayAt(s);float i=B.x,g=B.y,P=B.z,aa=.0018*t;bool own=i>=0.&&i<3.;float glow=own?1.:.45+.6*hs(i+3.),half_=own?4.5:2.85;
  if(x<0.)return own?garageFloor(x,g,rd,n):.01;
  float door=s_(half_+.65,half_-.65,abs(g))*glow;float l=.006+(door*.40*exp(-x*.42)+.15*exp(-pow((x-4.2)/4.2,2.))*(.55+.45*exp(-pow(P*.5-abs(g),2.)*.35)))*(x>8.2?.42*(.4+1.1*vnoise(vec2(x*5.,s*1.5))):.62+.5*vnoise(vec2(x,s)*4.));
  if(x<7.)l+=s_(.07+aa,.02,abs(x-.35))*.35;l=mix(l,(.05+.17*s_(.49,.51,abs(fract(s/13.)-.5)*2.))*(.7+.6*fbm(vec2(x,s)*3.)),step(7.,x)*step(x,8.2));
  l+=(s_(.09+aa,.05,abs(x-7.))+s_(.09+aa,.05,abs(x-8.2))+s_(.13+aa,.09,abs(x-12.)))*.6;
  // the box, and in it a line for the front wheels with a short one for the nose
  if(own){float u=g+1.8,bx=max(abs(u)-3.3,abs(x-4.2)-1.45);l+=s_(.07+aa,.03,abs(bx))*.5;l+=max(s_(.08+aa,.04,abs(u-1.8))*step(abs(abs(x-4.2)-.8),.42),s_(.08+aa,.04,abs(x-4.2))*step(abs(u-2.6),.62))*.6;}
  return l;}
// The surface is kept low and the painted lines clear, so it reads as a road and not as a field of white specks.
float roadLight(vec3 p,Spot r,vec3 rd,float t){float off=r.off,ad=abs(off),s=r.s,aa=.0022*t;vec4 w=texelFetch(tPath,ivec2(r.i,1),0),f=texelFetch(tPath,ivec2(r.i,2),0);
  float wall=off<0.?w.g:w.b;bool hall=off<-8.4&&s>uPits.x-48.&&s<uPits.y+34.;if(ad>wall+.3&&!hall)return -1.;
  float P=pool(s)*(f.g>1.?1.:.25),I=beamAt(p)*.14,far=exp(-t*.0035);
  if(hall&&s>uPits.x&&s<uPits.y)return pitFloor(off+uPits.z,s,t,rd,r.i)+I*.16;if(off<-25.)return -1.;
  float grain=.35+1.25*s_(.35,.75,vnoise(vec2(s*.12,off*9.)))*mix(1.,.5,s_(20.,60.,t)),fine=.6+.8*vnoise(p.xz*3.1);
  if(ad>5.75){ // kerbs, then the strip of concrete before the wall
    float k=off<0.?f.b:f.a,kerb=step(ad,6.95)*s_(.25,.55,k);float stripe=step(.5,fract(s/2.6));
    return mix((.012+.075*P*exp(-pow(ad-7.,2.)*.05))*fine+I*.10,(.05+stripe*(.34+.36*P))*mix(1.,.8,s_(60.,200.,t))+I*stripe*1.3,kerb);}
  float l=(.015+.125*P*exp(-(off-1.5)*(off-1.5)/46.))*(.23+.3*grain);
  float line=w.a;l+=(exp(-pow((off-line-.78)/.30,2.))+exp(-pow((off-line+.78)/.30,2.)))*.017*grain*(.4+P); // rubber laid down by the tyres
  l+=s_(.05+aa,.01,abs(fract(s/13.+.5)-.5)*13.)*.030*far; // joints in the surface
  if(f.g>1.&&(s<uLine-66.||s>uLine+9.))l+=s_(.11+aa,.05,abs(ad-1.87))*step(fract(s/9.)*9.,4.)*(.40+.30*P)*(.55+.45*grain)*mix(1.,.5,s_(60.,200.,t)); // lane markings, worn: these are public roads the rest of the year
  l+=s_(.13+aa,.06,abs(ad-5.45))*(.50+.32*P)*mix(1.,.6,s_(80.,300.,t));
  if(s>uLine-62.&&s<uLine+.8){float q=uPole.y-s,j=floor(q/8.),g=q-j*8.,x=off-(mod(j,2.)<.5?uPole.x:-uPole.x);l+=step(0.,q)*(s_(.10+aa,.05,abs(g))*step(abs(x),1.25)+s_(.08+aa,.04,abs(abs(x)-1.2))*step(g,1.5))*.55;
    float d=s-uLine;if(abs(d)<.8)l=mix(.02,.85,mod(floor(off/.4)+floor(d/.4),2.));}
  vec2 q=toCar(p.xz);l+=uHead*(.05*exp(-length(q-vec2(-2.9,0.))*1.2)+.05*pow(max(dot(reflect(rd,vec3(0,1,0)),normalize(vec3(uGlint.x,.2,uGlint.y))),0.),24.)*(.4+grain)*uGlint.w);
  return l+I*grain*.24;}
float beam(vec3 p,float t){vec3 rd=(p-uCam)/t,h=vec3(uCar.z,-.018,uCar.w),o=vec3(uCar.x+uCar.z*2.3,.42,uCar.y+uCar.w*2.3);float T=min(t,90.),s=0.;
  for(int i=0;i<6;i++){vec3 q=uCam+rd*T*(float(i)+.5)/6.-o;float d=length(q);s+=s_(.90,.975,dot(q/d,h))*exp(-d/26.)/(1.+d*.10);}return s*T/6.;}
float underCar(vec3 p){vec2 q=abs(toCar(p.xz)-vec2(.2,0.))-vec2(2.5,.75);return mix(.22,1.,s_(0.,.7,length(max(q,0.))));}
float groundLight(vec3 p,Spot r,vec3 rd,float t){float l=-1.;if(r.off>-30.6&&r.off<15.5)l=roadLight(p,r,rd,t);
  if(l<0.){float e=dot(p.xz,uBay.xy);l=(e>uBay.z-40.?bay(p,e,t):land(p.xz,t)*2.4)+beamAt(p)*.05;}
  float lm=lampLight(p);if(lm>0.)l+=lm*(.55+.9*fbm(p.xz*vec2(.37,.8)));
  l*=underCar(p);if(uHead>.01)l+=beam(p,t)*.006*uHead;return l;}
`;

/** Light on the car. Works in the car's own space. */
export const CARLIGHT = /* glsl */ `
uniform vec3 uMoon, uFill; uniform vec4 uStudio, uSweep; // moon direction, soft light direction, (strip angle, strip, rims, fill); the mast lamp passing over: place, strength
float carLight(vec3 p,vec3 n,vec3 rd,float m,float o){vec3 r=reflect(rd,n);float fr=pow(1.-max(dot(-rd,n),0.),3.);
  float k=pow(max(dot(r,uMoon),0.),7.)*1.1+fr*.55*s_(-.35,.5,dot(n,uMoon)+n.y*.6)+pow(max(dot(n,uMoon),0.),2.)*.35;
  k+=s_(.34,.05,abs(atan(r.z,r.y)-uStudio.x))*step(0.,r.y)*uStudio.y;
  k+=.004+uStudio.w*(m<1.5||(m>2.5&&m<3.5)?1.:.45)*pow(max(dot(n,uFill),0.),1.6);
  vec3 w=uSweep.xyz-p;float wd=length(w);w/=wd;k+=uSweep.w*(.55*max(dot(n,w),0.)+1.5*pow(max(dot(r,w),0.),22.))/(1.+wd*wd*.012);
  if(m>3.5&&m<4.5)k=fr*.75+max(n.y,0.)*.10+pow(max(dot(r,uMoon),0.),5.)*.22+.01;
  if(m>1.5&&m<2.5)k*=.3;
  if(m>5.5)k=.004;else if(m>4.5)return uStudio.z*(.30+1.1*pow(max(n.z*sign(p.z),0.),2.))+k*.2;
  return k*mix(.2,1.,o);}
`;
