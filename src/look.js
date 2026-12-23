// Shading. The room is unlit (its light is baked per vertex); moving things use one cheap light model that matches the bake.
// Every shader ends in the film's own tone curve, so no post-processing pass is needed.
import * as THREE from 'three';
export const LAMP = new THREE.Vector3(4, 24.6, -5);
export const U = { uSh: { value: null }, uShM: { value: new THREE.Matrix4() }, uShK: { value: .5 }, uEnv: { value: null }, uFL: { value: null }, uFR: { value: new THREE.Vector4() }, uLin: { value: 0 }, uEx: { value: .98 }, uT: { value: 0 }, uRefl: { value: null }, uReflM: { value: new THREE.Matrix4() }, uReflK: { value: 0 }, uFlow: { value: 0 }, uFoot: { value: [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)] }, uLamp: { value: LAMP } };
export const FILM = /* glsl */`
uniform float uLin,uEx,uShK;uniform sampler2D uSh;uniform mat4 uShM;uniform samplerCube uEnv;
vec3 aces(vec3 c){c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c;vec3 A=c*(c+.0245786)-.000090537,B=c*(.983729*c+.4329510)+.238081;c=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(A/B);return clamp(c,0.,1.);}
vec3 film(vec3 s){if(uLin>.5)return sqrt(clamp(s*.25,0.,1.));s*=uEx;float l=dot(s,vec3(.2126,.7152,.0722));s=max(vec3(0.),mix(vec3(l),s,1.06));s=aces(s*1.05);s=mix(s,s*s*(3.-2.*s),.22);return pow(s,vec3(1./2.2));}
float shade(vec3 w){vec4 q=uShM*vec4(w,1.);if(q.w<=.1)return 1.;vec2 s=q.xy/q.w*.5+.5;vec2 e=min(s,1.-s);if(min(e.x,e.y)<0.)return 1.;return 1.-uShK*smoothstep(0.,.06,min(e.x,e.y))*(textureLod(uSh,s,2.5).r*.6+textureLod(uSh,s,1.).r*.4);}
vec3 room(vec3 p,vec3 r){vec3 a=(vec3(30.,26.,24.)-p)/r,b=(vec3(-30.,0.,-24.)-p)/r,m=max(a,b);float d=min(min(m.x,m.y),m.z);vec3 c=textureCube(uEnv,p+r*d-vec3(1.,7.,-3.)).rgb;return c*c*4.;}`;
const base = (vs, fs, un = {}, o = {}) => new THREE.ShaderMaterial({ uniforms: { ...U, ...un }, vertexShader: vs, fragmentShader: fs, ...o });
const TINT = `float wy=vW.y+.02*sin(vW.x*3.+vW.z*2.7);vec3 tint=mix(vec3(.36,.55,.47),vec3(.90,.84,.70),smoothstep(8.96,9.04,wy));tint=mix(tint,vec3(.20,.33,.28),smoothstep(8.78,8.85,wy)*(1.-smoothstep(8.98,9.05,wy)));tint*=1.-.28*smoothstep(1.6,.4,wy)*(.6+.4*sin(vW.x*1.3+vW.z*1.9));{vec2 cq=vec2(vW.x-17.,wy);float cd=max(abs(cq.x)-(1.25-.62*smoothstep(.2,1.5,cq.y)-.45*smoothstep(1.4,2.6,cq.y)),cq.y-3.6)+.16*sin(cq.x*7.+sin(cq.y*9.)*1.3)+.10*sin(cq.y*17.+cq.x*11.);float br=(vW.z<-23.)?1.-smoothstep(-.02,.05,cd):0.;if(vW.z<-24.03&&abs(cq.x)<1.4&&cq.y<4.)br=1.;vec3 raw=mix(vec3(.50,.44,.36),vec3(.40,.20,.13),smoothstep(-24.35,-24.6,vW.z));tint=mix(tint,raw,br);}c*=tint;`;
export function roomMat(kind, map, maxL) {
  const glass = kind === 'glass', cut = kind.startsWith('cut'), wall = kind === 'wall';
  return base(`attribute vec4 aC;varying vec3 vL,vW,vN;varying vec2 vU;varying float vG;void main(){vU=uv;vL=aC.rgb*aC.rgb*${maxL.toFixed(2)};vG=aC.a;vW=position;vN=normal;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    `varying vec3 vL,vW,vN;varying vec2 vU;varying float vG;uniform sampler2D map;${FILM}
    void main(){vec4 t=texture2D(map,vU);${cut ? 'if(t.a<.5)discard;' : ''}vec3 c=t.rgb*vL;${wall ? TINT : ''}c*=shade(vW);vec3 Vv=normalize(cameraPosition-vW),N=normalize(vN);if(dot(N,Vv)<0.)N=-N;float a=1.;
    ${glass ? 'a=clamp(vG*t.a,0.,1.);float f=.05+.6*pow(1.-dot(N,Vv),4.);c+=room(vW,reflect(-Vv,N))*f;a=clamp(a+f,0.,1.);' : wall ? '' : 'if(vG>.03){float f=vG*(.30+1.1*pow(1.-dot(N,Vv),4.));c+=room(vW,reflect(-Vv,N))*f*mix(vec3(1.),t.rgb*1.6,.35);}'}
    gl_FragColor=vec4(film(c),a);}`, { map: { value: map } }, glass ? { transparent: true, depthWrite: false, side: THREE.DoubleSide } : { side: kind === 'atlas' || cut || kind === 'tile_fabric' ? THREE.DoubleSide : THREE.FrontSide });
}
export function floorMat(tex, F) {
  U.uFR.value.set(F[0], F[2], 1 / (F[1] - F[0]), 1 / (F[3] - F[2])); U.uFL.value = tex.floor_light;
  return base(`varying vec3 vW;varying vec4 vR;uniform mat4 uReflM;void main(){vW=position;vR=uReflM*vec4(position,1.);gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    `varying vec3 vW;varying vec4 vR;uniform sampler2D map,uFL,uRefl;uniform vec4 uFR;uniform float uReflK,uFlow;uniform vec4 uFoot[3];${FILM}
    void main(){vec3 t=texture2D(map,vW.xz/7.5).rgb;t=mix(t,textureLod(map,vW.xz/7.5,5.5).rgb,uFlow*exp(-.16*distance(cameraPosition,vW)));vec3 l=texture2D(uFL,(vW.xz-uFR.xy)*uFR.zw).rgb;l*=l*1.6;l*=shade(vW);for(int i=0;i<3;i++){vec2 d=vW.xz-uFoot[i].xz;l*=1.-uFoot[i].w*exp(-dot(d,d)/(.9+uFoot[i].y*uFoot[i].y*1.5));}
    vec3 c=t*l;vec3 Vv=normalize(cameraPosition-vW);float nv=clamp(Vv.y,0.,1.),F=.045+.62*pow(1.-nv,5.);vec3 sp;float g=dot(t,vec3(.333));vec3 n=normalize(vec3((g-.4)*.03,1.,(g-.4)*.02));
    if(uReflK>.5){vec2 u=vR.xy/vR.w+n.xz*.12;float bl=1.2+2.*nv;sp=textureLod(uRefl,u,bl).rgb;sp=sp*sp*4.;}else{sp=room(vW,reflect(-Vv,n));sp*=.55;}
    c+=sp*F*(.62+.5*g);gl_FragColor=vec4(film(c),1.);}`, { map: { value: tex.terrazzo } });
}
// light for things that move: lamp + soft room light, the same mix the bake uses
export const LIT = /* glsl */`uniform vec3 uLamp;uniform sampler2D uFL;uniform vec4 uFR;
vec3 amb(vec3 n){return mix(vec3(.30,.265,.215),vec3(.80,.75,.655),.5+.5*n.y);}
vec3 lampL(vec3 p,vec3 n,float w){vec3 d=uLamp-p;float r=dot(d,d);return vec3(1.,.925,.815)*(735./max(r,40.))*max(0.,(dot(n,d/sqrt(r))+w)/(1.+w));}
float spec(vec3 p,vec3 n,vec3 v,float e){vec3 h=normalize(normalize(uLamp-p)+v);return pow(max(0.,dot(n,h)),e);}
vec3 bumpN(vec3 p,vec3 n,float h){vec3 a=dFdx(p),b=dFdy(p);vec3 r1=cross(b,n),r2=cross(n,a);float det=dot(a,r1);vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);return normalize(abs(det)*n-g);}`;
export const SKIN_VS = extra => /* glsl */`
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
varying vec3 vW,vN,vP;varying vec2 vU;${extra?.head || ''}
void main(){vU=uv;vP=position;
#include <beginnormal_vertex>
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <begin_vertex>
#include <morphtarget_vertex>
#include <skinning_vertex>
vec4 w=modelMatrix*vec4(transformed,1.);vW=w.xyz;vN=mat3(modelMatrix)*objectNormal;${extra?.body || ''}gl_Position=projectionMatrix*viewMatrix*w;}`;
export const manMat = (fs, un, o) => base(SKIN_VS(), `varying vec3 vW,vN,vP;varying vec2 vU;${FILM}${LIT}${fs}`, un, o);
// things with vertex colour: slippers, the roach's own limbs
export const paintMat = ({ gloss = .25, exp = 40, lin = false, vs = '', o = {}, local = false } = {}) => base(`attribute vec3 color;varying vec3 vC,vW,vN;void main(){vC=${lin ? 'color' : 'color*color'};vec4 p=vec4(position,1.);${vs}vec4 w=modelMatrix*p;vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`,
  `varying vec3 vC,vW,vN;${FILM}${LIT}void main(){vec3 n=normalize(vN),v=normalize(cameraPosition-vW);if(!gl_FrontFacing)n=-n;float fl=1.;${local ? 'vec3 fL=texture2D(uFL,(vW.xz-uFR.xy)*uFR.zw).rgb;fl=clamp(dot(fL*fL,vec3(.42)),.25,1.2);' : ''}vec3 c=vC*(amb(n)+lampL(vW,n,.15))*fl;float f=.04+.9*pow(1.-max(0.,dot(n,v)),5.);c+=${gloss.toFixed(3)}*fl*(room(vW,reflect(-v,n))*(f*1.6+.10)+spec(vW,n,v,${exp.toFixed(1)})*vec3(1.,.93,.82)*1.8);gl_FragColor=vec4(film(c),1.);}`, {}, o);
export const cookieMat = () => base(`attribute vec3 aC;varying vec3 vC,vW,vN;varying float vH;void main(){vC=aC*aC;vH=position.y;vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`,
  `varying vec3 vC,vW,vN;varying float vH;uniform float uT;${FILM}${LIT}void main(){vec3 n=normalize(vN),v=normalize(cameraPosition-vW);vec3 f=texture2D(uFL,(vW.xz-uFR.xy)*uFR.zw).rgb;f*=f*1.6;f=max(f,vec3(.55,.5,.42));vec3 c=vC*(f*(.42+.58*max(0.,n.y))+amb(n)*.38)*smoothstep(-.12,.22,vH);c*=1.12;c+=vec3(1.,.62,.18)*.30*pow(1.-max(0.,dot(n,v)),3.);gl_FragColor=vec4(film(c),1.);}`);
// flat colour effects (danger circle, blobs, sparks) skip the tone curve and hide from the reflection pass
export const fxMat = (vs, fs, un = {}, o = {}) => base(vs, fs, un, { transparent: true, depthWrite: false, ...o });
