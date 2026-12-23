// Thin-lens camera looking at a flat screen. Textures: 8-bit sRGB with linear-light mips.
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
typedef struct {int w,h; uint8_t*d;} Mip; typedef struct {int n; Mip m[14];} Tex;
static float L[256]; static uint8_t E[4097]; static uint8_t G[8193];
void init(void){for(int i=0;i<256;i++)L[i]=powf(i/255.f,2.2f);for(int i=0;i<=4096;i++)E[i]=(uint8_t)(powf(i/4096.f,1/2.2f)*255+.5f);}
static void down(Tex*t,int x0,int y0,int x1,int y1){ // refresh mips under a level-0 rect
  for(int k=1;k<t->n;k++){Mip*a=&t->m[k-1],*b=&t->m[k];x0/=2;y0/=2;x1=x1/2+1;y1=y1/2+1;if(x1>b->w)x1=b->w;if(y1>b->h)y1=b->h;
    #pragma omp parallel for
    for(int y=y0;y<y1;y++)for(int x=x0;x<x1;x++){int xa=2*x,ya=2*y,xb=xa+1<a->w?xa+1:xa,yb=ya+1<a->h?ya+1:ya;
      for(int c=0;c<3;c++){float s=L[a->d[(ya*a->w+xa)*3+c]]+L[a->d[(ya*a->w+xb)*3+c]]+L[a->d[(yb*a->w+xa)*3+c]]+L[a->d[(yb*a->w+xb)*3+c]];b->d[(y*b->w+x)*3+c]=E[(int)(s*1024.f+.5f)];}}}}
Tex*mk(const uint8_t*p,int w,int h){Tex*t=calloc(1,sizeof*t);int W=w,H=h;for(t->n=0;t->n<12&&W>1&&H>1;t->n++){t->m[t->n]=(Mip){W,H,malloc((size_t)W*H*3)};W/=2;H/=2;}memcpy(t->m[0].d,p,(size_t)w*h*3);down(t,0,0,w,h);return t;}
void rel(Tex*t){for(int i=0;i<t->n;i++)free(t->m[i].d);free(t);}
void patch(Tex*t,const uint8_t*p,int x,int y,int w,int h){for(int r=0;r<h;r++)memcpy(t->m[0].d+((size_t)(y+r)*t->m[0].w+x)*3,p+(size_t)r*w*3,w*3);down(t,x,y,x+w,y+h);}
static inline void bil(const Mip*m,float u,float v,float k,float*o){float x=u*m->w-.5f,y=v*m->h-.5f;if(x<0)x=0;if(y<0)y=0;if(x>m->w-1.001f)x=m->w-1.001f;if(y>m->h-1.001f)y=m->h-1.001f;int i=(int)x,j=(int)y;x-=i;y-=j;
  const uint8_t*p=m->d+((size_t)j*m->w+i)*3,*q=p+m->w*3;float a=(1-x)*(1-y)*k,b=x*(1-y)*k,c=(1-x)*y*k,d=x*y*k;for(int n=0;n<3;n++)o[n]+=a*L[p[n]]+b*L[p[n+3]]+c*L[q[n]]+d*L[q[n+3]];}
static inline void tri(const Tex*t,float u,float v,float l,float k,float*o){if(l<0)l=0;if(l>t->n-1.01f)l=t->n-1.01f;int i=(int)l;float f=l-i;if(f<.04f)bil(&t->m[i],u,v,k,o);else{bil(&t->m[i],u,v,k*(1-f),o);bil(&t->m[i+1],u,v,k*f,o);}}
typedef struct {float C[3],F[3],U[3],V[3],T,A,FD,SC,HC,clip,expo,ry,rh,dpr;int seed,N;} Cam;
static inline float hs(uint32_t x,uint32_t y,uint32_t s){uint32_t h=x*374761393u+y*668265263u+s*2246822519u;h=(h^(h>>13))*1274126177u;h^=h>>16;h*=2654435761u;h^=h>>15;return (h>>8)/16777216.f;}
static inline void page(const Cam*c,const Tex*P,const Tex*H,float sx,float sy,float l,float k,float*o){
  if(sx<0||sx>1440||(c->clip>.5f&&(sy<0||sy>900))){o[0]+=.004f*k;o[1]+=.004f*k;o[2]+=.004f*k;return;}
  if(c->clip>.5f&&sy<c->HC){tri(H,sx/1440,sy/c->HC,l,k,o);return;}
  tri(P,sx/1440,(sy-c->HC*c->clip+c->SC-c->ry)/c->rh,l,k,o);}
static inline float ssf(float a,float b,float x){x=(x-a)/(b-a);x=x<0?0:x>1?1:x;return x*x*(3-2*x);}
void render(const Cam*c,const Tex*P,const Tex*H,int W,int Hh,uint8_t*out){
  float jx[256],jy[256],lc[256],ls[256];for(int i=0;i<256;i++){float f=i+.5f;jx[i]=fmodf(f*.7549f,1)-.5f;jy[i]=fmodf(f*.5698f,1)-.5f;lc[i]=cosf(f*2.39996f);ls[i]=sinf(f*2.39996f);}
  #pragma omp parallel for schedule(dynamic,8)
  for(int y=0;y<Hh;y++)for(int x=0;x<W;x++){
    float fx=x+.5f,fy=Hh-y-.5f,s=c->T/(.5f*W),nx=(fx-.5f*W)*s,ny=(fy-.5f*Hh)*s,d[3];for(int i=0;i<3;i++)d[i]=c->F[i]+c->U[i]*nx+c->V[i]*ny;
    float t0=-c->C[2]/d[2],s0x=(c->C[0]+d[0]*t0)*1440+720,s0y=-(c->C[1]+d[1]*t0)*1440;
    float px=2*c->T*t0/W*1440*c->dpr,coc=c->A*fabsf(t0-c->FD)/c->FD*1440*c->dpr,cp=coc/px;
    int N=(int)(10+cp*4);if(N>c->N)N=c->N; float lod=log2f(fmaxf(px*.72f,coc*1.9f/sqrtf(N)));
    float rot=hs(x,y,c->seed)*6.2832f,cr=cosf(rot),sr=sinf(rot),o[3]={0,0,0};
    for(int i=0;i<N;i++){float r=sqrtf((i+.5f)/N)*c->A,ca=lc[i],sa=ls[i],lx=(ca*cr-sa*sr)*r,ly=(ca*sr+sa*cr)*r,mx=nx+jx[i]*s,my=ny+jy[i]*s;
      float ro[3],rd[3];for(int k=0;k<3;k++){float fp=c->C[k]+(c->F[k]+c->U[k]*mx+c->V[k]*my)*c->FD;ro[k]=c->C[k]+c->U[k]*lx+c->V[k]*ly;rd[k]=fp-ro[k];}
      float t=-ro[2]/rd[2];page(c,P,H,(ro[0]+rd[0]*t)*1440+720,-(ro[1]+rd[1]*t)*1440,lod,1.f/N,o);}
    float g[3]={0,0,0};for(int i=0;i<6;i++){float a=i*1.0472f+rot;page(c,P,H,s0x+cosf(a)*40,s0y+sinf(a)*40,log2f(c->dpr*18),1/6.f,g);}
    float dl=sqrtf(d[0]*d[0]+d[1]*d[1]+d[2]*d[2]),ca=fabsf(d[2]/dl),fall=.90f+.10f*ssf(.90f,1,ca);
    float qx=(fx/W-.5f)*2,qy=(fy/Hh-.5f)*2*Hh/W,vg=1-.15f*ssf(.3f,1.25f,sqrtf(qx*qx+qy*qy));
    float gr=(hs(x+7919,y,c->seed*3+1)+hs(x,y+104729,c->seed*5+2)-1)*.026f,v[3];
    for(int k=0;k<3;k++){float q=(o[k]*.975f+g[k]*.025f)*fall*vg+.0035f*(1+.15f*k)*(1-.6f*fy/Hh);q*=c->expo;q=q/(1+.05f*q*q);v[k]=powf(q<0?0:q>1?1:q,1/2.2f);}
    float l=.3f*v[0]+.6f*v[1]+.1f*v[2];for(int k=0;k<3;k++){float q=v[k]+gr*(1-.55f*l);out[(y*W+x)*3+k]=(uint8_t)(255*(q<0?0:q>1?1:q)+.5f);}}}
