vec3 h3(vec3 p){return fract(sin(vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6))))*43758.5453);}
float crat(vec3 p,float dens){vec3 i=floor(p);float h=0.;for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){vec3 c=i+vec3(x,y,z),k=h3(c);if(k.x>dens)continue;float R=.22+.42*k.y*k.y,d=length(p-c-.5-(k-.5)*.5)/R;h+=R*(-(1.-smoothstep(0.,.95,d))*.75+exp(-pow((d-1.)*5.,2.))*.42);}return h;}
float mh(vec3 n){return crat(n*2.6+5.,.34)*.050+crat(n*6.+9.,.45)*.026+crat(n*14.+2.,.5)*.012+fbm(n*22.)*.006;}
float moon(vec2 v,vec2 c,float R,vec3 L){vec2 m=(v-c)/R;float r=length(m);if(r>1.)return 0.;vec3 n=vec3(m,sqrt(1.-r*r));L=normalize(L);
 vec3 a=normalize(cross(n,vec3(0,1,.01))),b=cross(n,a);float e=.006,h=mh(n);vec3 q=normalize(n-(a*(mh(normalize(n+a*e))-h)+b*(mh(normalize(n+b*e))-h))/e*1.5);
 float l=max(dot(q,L),0.)*smoothstep(-.10,.16,dot(n,L));float mare=smoothstep(.40,.56,fbm(n*1.9+vec3(1.7,6.2,3.1))+.10*(fbm(n*9.)-.5));
 return pow(l,.85)*(.17+.36*mare+.50*(fbm(n*17.)-.42)+.30*(fbm(n*4.+2.)-.45))*1.2+.010+.055*pow(r,14.);}
