
float rc(vec3 p,vec3 a,vec3 b,float r1,float r2){vec3 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h)-mix(r1,r2,h);}
float bx(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
float cyl(vec3 p,float r,float h,float e){vec2 d=vec2(length(p.xy)-r+e,abs(p.z)-h+e);return min(max(d.x,d.y),0.)+length(max(d,0.))-e;}
float wing(vec3 p,float ch,float an,float sp,float cam){float c=cos(an),s=sin(an);p.xy=mat2(c,-s,s,c)*p.xy;p.y+=cam*(1.-pow(p.x/ch,2.));float t=.014*(1.-.7*abs(p.x/ch-.2));vec3 q=abs(p)-vec3(ch,max(t,.003),sp);return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-.004;}
vec2 mn(vec2 a,vec2 b){return a.x<b.x?a:b;}
int K=2;
float seg(float A,float n,float R){float s=6.28318/n;return (mod(A+s*.5,s)-s*.5)*R;}
vec2 rimA(vec2 r,vec3 w){float R=length(w.xy);if(R>.30||abs(w.z)>.30)return r;float A=atan(w.y,w.x)+1.5708,z=w.z;
 float ba=max(abs(R-.170)-.006,abs(z+.066)-.062);r=r.x<ba?r:vec2(ba,6.);float b=length(vec2(R-.171,z+.005))-.009;
 float x=R/.165,zf=-.066+.050*x*x,th=.007,a,d;
 if(K==1){a=seg(A,10.,R);d=abs(a)-mix(.0095,.0055,x);}
 else if(K==2){a=seg(A,8.,R);d=abs(abs(a)-max(R-.080,0.)*.40)-.0050;}
 else if(K==3){a=seg(A,6.,R);d=abs(abs(a)-mix(.007,.019,x))-.0052;}
 else if(K==4){a=seg(A+4.2*R,14.,R);d=abs(a)-(.003+.060*R);zf+=a*.75;th=.004;}
 else if(K==5){d=min(abs(seg(A+5.2*R,10.,R)),abs(seg(A-5.2*R,10.,R)))-.0042;}
 else{a=seg(A+2.4*R,9.,R);d=-max(abs(a)-.0125,abs(R-.108)-.040);zf=-.040+.030*x*x;th=.004;}
 b=min(b,max(max(d*.8,abs(z-zf)-th),R-.170)*.75);
 float hc=max(R-.036,abs(z+.066)-.014);b=min(b,hc);b=min(b,max(R-.017,abs(z+.052)-.018));
 float sl=K==6&&(max(abs(seg(A+2.4*R,9.,R))-.0125,abs(R-.108)-.040)<0.||abs(R-.030)<.006||abs(R-.158)<.004)?6.:5.;r=r.x<b?r:vec2(b,sl);float dr=max(R-.140,abs(z+.112)-.018);return r.x<dr?r:vec2(dr,6.);}
float hp(vec2 p,vec2 a,vec2 b){vec2 d=normalize(b-a);return dot(p-a,vec2(d.y,-d.x));}
float ip(float x,float a,float b){return clamp((x-a)/(b-a),0.,1.);}
float is_(float x,float a,float b){float t=ip(x,a,b);return t*t*(3.-2.*t);}
// one lofted skin: teardrop in plan, small high inlet, shoulder ramping down to the floor, narrow spine on top
float spine(float x){float a=ip(x,-.15,-1.95);return mix(.69,.945-.52*a*a*(1.55-.55*a),is_(x,.12,-.10));}
float smax(float a,float b,float k){return -smin(-a,-b,k);}
float skin(float x,float y){float fr=ip(x,.40,.76);float W=.055+.640*(1.-is_(x,.46,-1.80))-.15*fr*fr*fr;float S=mix(.500,.185,is_(x,.62,-1.30));float T=spine(x);
 if(y<S){float u=(S-y)/(S-.06);float U=mix(.50,.20,is_(x,.75,-.7));return W*(1.-U*u*u);}
 float u=clamp((y-S)/max(T-S,.02),0.,1.);float sp=mix(.20,.014,is_(x,.16,-.35));return sp*(1.-.5*u)+max(W-sp,0.)*pow(max(1.-pow(u,1.75),0.),2.5);}
vec2 map(vec3 p){vec3 q=vec3(p.xy,abs(p.z));
 vec3 n=q;float b=rc(n,vec3(2.96,.185,0),vec3(1.95,.41,0),.055,.115);b=smin(b,rc(q,vec3(1.95,.41,0),vec3(1.05,.50,0),.115,.180),.08);b=smin(b,rc(q,vec3(1.05,.50,0),vec3(.10,.48,0),.180,.200),.08);
 float w0=skin(q.x,q.y),e=.012;float gx=(skin(q.x+e,q.y)-w0)/e,gy=(skin(q.x,q.y+e)-w0)/e;float sk=(q.z-w0)/sqrt(1.+gx*gx+gy*gy);
 sk=smax(sk,q.x-.74+.55*max(.46-q.y,0.),.07);sk=max(sk,max(max(q.y-spine(q.x),.075-q.y),-1.98-q.x));b=smin(b,sk,.035);
 b=smin(b,rc(q,vec3(.03,.850,0),vec3(-1.35,.58,0),.097,.015),.17);
 b=max(b,-(length((q-vec3(.12,.858,0))/vec3(.12,.060,.068))-1.)*.06);
 // thin fin on the spine
 float ft=mix(.93,.70,pow(ip(q.x,-.45,-1.66),1.2));b=min(b,max(max(q.y-ft,.50-q.y),max(max(q.x+.35,-1.66-q.x-.35*(q.y-.5)),q.z-.007))*.9);
 b=max(b,-bx(q-vec3(.74,.555,.44),vec3(.17,.040,.150),.03));
 b=max(b,-(length((q-vec3(.46,.77,0))/vec3(.44,.21,.200))-1.)*.2);
 vec2 r=vec2(b*.62,1.);
 // wide bare floor with rake, cut in ahead of the rear tyres, then the diffuser and its fences
 float fy=.045+.022*(1.2-q.x);vec3 f=q-vec3(-.46,fy,0);float up=.62*pow(max(-1.50-q.x,0.),1.45);f.y-=up;float fw=mix(.79,.50,smoothstep(-1.10,-1.42,q.x))*mix(1.,.50,smoothstep(.86,1.20,q.x));r=mn(r,vec2(bx(f,vec3(1.66,.010,fw),.008)*.6,2.));
 for(int i=0;i<3;i++){float z0=.17+.15*float(i);r=mn(r,vec2(bx(q-vec3(-1.84,fy+up*.5+.012,z0),vec3(.21,.030+up*.42,.004),.003)*.6,2.));}
 // turning vanes, boomerang and outer deflector ahead of the sidepod
 for(int i=0;i<3;i++){float k=float(i);vec3 w=q-vec3(1.20-k*.13,.20-k*.015,.34+k*.10);w.xz=mat2(.90,.43,-.43,.90)*w.xz;w.x+=.45*w.y;r=mn(r,vec2(bx(w,vec3(.075,.125-k*.022,.004),.003)*.75,1.));}
 {vec3 w=q-vec3(.80-.30*(q.y-.3),.29,.765-.10*(q.y-.3));r=mn(r,vec2(bx(w,vec3(.040,.20,.005),.004)*.8,1.));vec3 a=q-vec3(.93-.25*(q.z-.5),.505,.53);r=mn(r,vec2(bx(a,vec3(.040,.006,.235),.005)*.8,1.));}
 // five-element front wing, 2 m wide, swept back towards the tips
 for(int i=0;i<5;i++){float k=float(i);float o_=smoothstep(.22,.85,q.z);vec3 w=q-vec3(2.99-k*.112-q.z*.20,.070+k*.030+.022*k*o_,0);float e=wing(w,.066,-.08-.12*k,.975,.016);if(i>0)e=max(e,.235+.02*k-q.z);r=mn(r,vec2(e*.6,1.));}
 r=mn(r,vec2(bx(q-vec3(2.55+.3*(q.y-.15),.165,.985),vec3(.27,.105,.007),.006)*.9,1.));r=mn(r,vec2(bx(q-vec3(2.80,.135,.075),vec3(.13,.06,.007),.005),1.));
 // rear wing: scooped planes, short endplates on slim legs that curl in to the diffuser
 float sc=.050*pow(max(1.-q.z*q.z/.23,0.),1.2);
 r=mn(r,vec2(wing(q-vec3(-2.03,.850-sc,0),.190,-.17,.50,.050)*.55,1.));r=mn(r,vec2(wing(q-vec3(-2.315,.925-sc*.6,0),.085,-.62,.50,.018)*.55,1.));
 vec2 v=q.xy;float ep=max(max(max(hp(v,vec2(-1.93,.955),vec2(-2.45,.955)),hp(v,vec2(-2.45,.955),vec2(-2.45,.82))),max(hp(v,vec2(-2.45,.82),vec2(-2.27,.60)),hp(v,vec2(-2.27,.60),vec2(-2.02,.56)))),max(hp(v,vec2(-2.02,.56),vec2(-1.78,.80)),max(hp(v,vec2(-1.78,.80),vec2(-1.81,.895)),hp(v,vec2(-1.81,.895),vec2(-1.93,.955)))));
 for(int i=0;i<3;i++){float yk=.925-.034*float(i);ep=max(ep,-max(abs(q.y-yk-.10*(q.x+1.85))-.006,abs(q.x+1.88)-.075));}
 r=mn(r,vec2(max(ep,abs(q.z-.508)-.006)*.8,1.));
 {float g=ip(q.y,.60,.20);vec3 w=q-vec3(-2.13+.16*g,.40,.505-.13*g*g);r=mn(r,vec2(bx(w,vec3(.105-.03*g,.205,.006),.005)*.7,1.));}
 vec3 pl=q-vec3(-2.00-.25*(.62-q.y),.62,.0);r=mn(r,vec2(bx(pl,vec3(.040,.20,.009),.008)*.8,1.));
 r=mn(r,vec2(rc(q,vec3(-1.80,.30,0),vec3(-2.38,.335,0),.070,.034),1.));
 float ex=rc(q,vec3(-1.80,.455,0),vec3(-2.13,.475,0),.060,.052);ex=max(ex,-rc(q,vec3(-2.05,.47,0),vec3(-2.3,.48,0),.042,.042));r=mn(r,vec2(max(ex,-2.13-q.x),1.));
 // halo, helmet, mirrors, roll-hoop camera
 vec3 h=q-vec3(.42,0,0);float hy=.895-.05*pow(ip(q.x,.85,.05),2.);float ho=length(vec2(length(h.xz*vec2(.62,1.))-.265,q.y-hy))-.023;ho=max(ho,.06-q.x);r=mn(r,vec2(ho*.6,1.));r=mn(r,vec2(rc(q,vec3(.845,.89,0),vec3(1.14,.685,0),.017,.028),1.));
 r=mn(r,vec2((length((q-vec3(.38,.785,0))/vec3(1.15,1.,1.))-.125)*.85,3.));r=mn(r,vec2(bx(q-vec3(.90,.735,.43),vec3(.03,.030,.085),.02),1.));r=mn(r,vec2(rc(q,vec3(.90,.71,.38),vec3(.86,.62,.20),.008,.008),1.));r=mn(r,vec2(bx(q-vec3(.01,.985,0),vec3(.045,.012,.095),.01),1.));
 // tall tyres on small rims
 for(int i=0;i<2;i++){float k=float(i);vec3 w=q-mix(vec3(1.80,.335,.845),vec3(-1.80,.335,.798),k);float u=mix(.152,.202,k);float ty2=cyl(w,.335,u,.060);ty2=max(ty2,-cyl(w-vec3(0,0,u),.176,.125,.01));r=mn(r,vec2(ty2,4.));
  r=rimA(r,w-vec3(0,0,u));}
 // suspension
 float s=9.;for(int i=0;i<2;i++){float k=float(i)*2.-1.;s=min(s,rc(q,vec3(1.80+k*.26,.54,.13),vec3(1.80,.50,.72),.012,.012));s=min(s,rc(q,vec3(1.80+k*.26,.33,.11),vec3(1.80,.21,.72),.012,.012));s=min(s,rc(q,vec3(-1.62+k*.28,.44,.12),vec3(-1.80,.48,.62),.013,.013));s=min(s,rc(q,vec3(-1.62+k*.28,.24,.12),vec3(-1.80,.20,.62),.013,.013));}
 s=min(s,rc(q,vec3(1.72,.55,.14),vec3(1.80,.23,.70),.012,.012));r=mn(r,vec2(s,1.));return r;}
vec3 nrm(vec3 p){vec2 e=vec2(.0012,0);return normalize(vec3(map(p+e.xyy).x-map(p-e.xyy).x,map(p+e.yxy).x-map(p-e.yxy).x,map(p+e.yyx).x-map(p-e.yyx).x));}
float march(vec3 ro,vec3 rd,float mx){float t=0.;for(int i=0;i<220;i++){float d=map(ro+rd*t).x;if(d<.0008*t*.3)break;t+=d*.85;if(t>mx)return -1.;}return t;}
float ao(vec3 p,vec3 n){float o=0.,s=1.;for(int i=1;i<6;i++){float h=.05*float(i);o+=(h-map(p+n*h).x)*s;s*=.7;}return clamp(1.-2.2*o,0.,1.);}
