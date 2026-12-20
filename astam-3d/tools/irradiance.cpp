// Offline irradiance cache for the resort. The source is in metre coordinates.
// Each 2 m block includes its upper neighbour samples for trilinear filtering.
#include <algorithm>
#include <cmath>
#include <vector>
#include <fstream>
#include <iostream>
#include <atomic>
#include <thread>
#include <cstdint>
#include <array>
using namespace std;

struct V {
  float x,y,z;
  float operator[](int i) const {return i==0?x:i==1?y:z;}
  V operator+(V b) const {return {x+b.x,y+b.y,z+b.z};}
  V operator-(V b) const {return {x-b.x,y-b.y,z-b.z};}
  V operator*(float s) const {return {x*s,y*s,z*s};}
  V operator*(V b) const {return {x*b.x,y*b.y,z*b.z};}
};
V min3(V a,V b){return {min(a.x,b.x),min(a.y,b.y),min(a.z,b.z)};}
V max3(V a,V b){return {max(a.x,b.x),max(a.y,b.y),max(a.z,b.z)};}
float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
V cross(V a,V b){return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
V unit(V v){return v*(1.f/sqrtf(max(1e-18f,dot(v,v))));}
struct Face {V a,b,c;float albedo,warm,layer;};
struct Light {V p;float watts;};
struct Node {V lo,hi;int first,n;};
vector<Node> tree;
vector<Face> faces;
vector<Light> lights;
int build(int l,int h){
  V lo={1e6,1e6,1e6},hi=lo*(-1);
  for(int i=l;i<h;i++){
    auto &f=faces[i];
    lo=min3(lo,min3(f.a,min3(f.b,f.c)));
    hi=max3(hi,max3(f.a,max3(f.b,f.c)));
  }
  int id=tree.size();
  tree.push_back({lo,hi,l,h-l});
  if(h-l<=6){
    for(int i=l;i<h;i++){
      auto &f=faces[i];f.b=f.b-f.a;f.c=f.c-f.a;
    }
  }else{
    V range=hi-lo;
    int k=range.x>range.y?0:1;if(range.z>range[k])k=2;
    int m=(l+h)/2;
    nth_element(faces.begin()+l,faces.begin()+m,faces.begin()+h,[k](const Face&a,const Face&b){
      return a.a[k]+a.b[k]+a.c[k]<b.a[k]+b.b[k]+b.c[k];
    });
    build(l,m);
    int right=build(m,h);
    tree[id].first=right;tree[id].n=-k;
  }
  return id;
}
inline float inv(float v){return 1.f/(abs(v)<1e-9f?1e-9f:v);}
inline int trace(V p,V d,float& limit,bool any=false){
  int stack[48],n=0,id=0,hit=-1;
  V r={inv(d.x),inv(d.y),inv(d.z)};
  for(;;){
    const auto &node=tree[id];
    V a=(node.lo-p)*r,b=(node.hi-p)*r;
    V low=min3(a,b),high=max3(a,b);
    float farT=min(limit,min(high.x,min(high.y,high.z)));
    if(farT>=max(.001f,max(low.x,max(low.y,low.z)))){
      if(node.n<=0){
        bool reverse=d[-node.n]<0;
        stack[n++]=reverse?id+1:node.first;
        id=reverse?node.first:id+1;
        continue;
      }
      for(int j=node.first;j<node.first+node.n;j++){
        const Face &f=faces[j];V h=cross(d,f.c);
        float det=dot(f.b,h);
        if(abs(det)<1e-8f)continue;
        float k=1.f/det;
        V s=p-f.a;
        float u=dot(s,h)*k;
        if(u<0||u>1)continue;
        V q=cross(s,f.b);
        float v=dot(d,q)*k;
        if(v<0||u+v>1)continue;
        float t=dot(f.c,q)*k;
        if(t>.002f&&t<limit){
          limit=t;hit=j;if(any)return hit;
        }
      }
    }
    if(!n)break;
    id=stack[--n];
  }
  return hit;
}

constexpr int X=64,Y=18,Z=96,EDGE=9;
constexpr int COLUMNS=20,ROWS=18;
using Pixel=array<uint8_t,4>;
const V origin={-64,-16,-96};
vector<Pixel> indexMap(X*Y*Z);
struct Block {int x,y,z; V base;};
vector<Block> blocks;
int at(int x,int y,int z){return (z*Y+y)*X+x;}
void mark(V a,V b,int layer,float pad){
  const V s={pad,pad,pad};
  V l=(a-s-origin)*.5f,h=(b+s-origin)*.5f;
  for(int z=max(0,int(l.z));z<=min(Z-1,int(h.z));z++)
  for(int y=max(0,int(l.y));y<=min(Y-1,int(h.y));y++)
  for(int x=max(0,int(l.x));x<=min(X-1,int(h.x));x++)
    indexMap[at(x,y,z)][3]|=layer;
}
void buildPages(){
  for(int z=0;z<Z;z++)for(int y=0;y<Y;y++)for(int x=0;x<X;x++){
    auto &pix=indexMap[at(x,y,z)];
    if(!pix[3])continue;
    int i=blocks.size();
    pix[0]=i%COLUMNS;pix[1]=(i/COLUMNS)%ROWS;pix[2]=i/(COLUMNS*ROWS);
    blocks.push_back({pix[0],pix[1],pix[2],origin+V{2.f*x,2.f*y,2.f*z}});
  }
}
constexpr int RAYS=24;
V dir[RAYS];
const V sun=unit({-.83f,.56f,.55f});
uint8_t encode(float x){return uint8_t(clamp(int(x*63+.5f),0,63)*4);}
Pixel gather(V p,const vector<Light>& nearLights){
  float access=0,contact=0,bounce=0,lamps=0;
  // A stratified sphere estimates daylight and how tightly enclosed a point
  // is. A second, shadow-tested segment gathers reflected warm sunlight.
  for(int i=0;i<RAYS;i++){
    V d=dir[i];float t=12.f;
    int id=trace(p,d,t);
    if(id<0){access+=max(d.y+.15f,0.f);continue;}
    const Face &f=faces[id];
    float ao=max(0.f,1-t/1.28f);
    contact+=ao*ao;
    access+=max(d.y+.15f,0.f)*min(.35f,t*.035f);
    if(t<.025f)continue;
    V nor=unit(cross(f.b,f.c));
    if(dot(nor,d)>0)nor=nor*(-1);
    float lit=dot(nor,sun);
    float sky=.076f+.087f*max(nor.y,0.f);
    if(lit>0){
      float s=14;
      if(trace(p+d*t+nor*.014f,sun,s,true)<0)sky+=lit*1.06f;
    }
    bounce+=f.albedo*(1+f.warm*.29f)*sky;
  }
  for(const auto& l:nearLights){
    V v=l.p-p;float q=dot(v,v);
    if(q>36)continue;
    float d=sqrtf(q),t=d-.17f;
    float w=1-q/36;
    if(d<.26f||trace(p,unit(v),t,true)<0)
      lamps+=l.watts*w*w/(.36f+q);
  }
  return {encode(access/(.331f*RAYS)),encode(contact/RAYS),encode(3.35f*bounce/RAYS),
          encode(sqrtf(lamps/(4.f+lamps)))};
}
struct Sheet {float x,y,z,u,v,w,h;};
using FloorLight=array<uint8_t,2>;
// Sample the hemisphere over the walkable plane. A short ray records
// contact and a longer ray distinguishes a window from a nearby wall.
FloorLight floorLight(V p,const array<V,48>& rays){
  float shadow=0,window=0;
  for(auto d:rays){
    float t=14;
    if(trace(p,d,t)<0)window+=1;
    else{
      float near=max(0.f,1-t/1.64f);
      shadow+=near*near;
    }
  }
  return {encode(shadow/rays.size()),encode(window/rays.size())};
}

int main(int argc,char**argv){
  if(argc!=3)return 1;
  ifstream in(argv[1],ios::binary);
  uint32_t nf=0,nl=0;
  in.read((char*)&nf,4);in.read((char*)&nl,4);
  faces.resize(nf);lights.resize(nl);
  in.read((char*)faces.data(),sizeof(Face)*nf);in.read((char*)lights.data(),sizeof(Light)*nl);
  vector<float> floor(257*385);
  in.read((char*)floor.data(),floor.size()*4);
  uint32_t atlas[3];
  in.read((char*)atlas,sizeof(atlas));
  if(!in||atlas[0]!=2048||atlas[1]>4096||atlas[2]>256)return 2;
  vector<Sheet> sheets(atlas[2]);
  in.read((char*)sheets.data(),sizeof(Sheet)*sheets.size());
  if(!in)return 2;
  for(const auto &f:faces){
    if(f.layer)mark(min3(f.a,min3(f.b,f.c)),max3(f.a,max3(f.b,f.c)),int(f.layer),.51f);
    else {V p=f.a;p.y-=3;mark(p,p,4,.08f);}
  }
  for(auto l:lights)mark(l.p,l.p,4,1.16f);
  for(int j=0;j<384;j++)for(int i=0;i<256;i++){
    auto pt=[&](int x,int z){return V{x*.5f-64,floor[z*257+x],z*.5f-96};};
    V a=pt(i,j),b=pt(i,j+1),c=pt(i+1,j),d=pt(i+1,j+1);
    faces.push_back({a,b,c,.23f,.24f,0});faces.push_back({b,d,c,.23f,.24f,0});
  }
  buildPages();
  const int nx=COLUMNS*EDGE,ny=ROWS*EDGE,nz=((blocks.size()+COLUMNS*ROWS-1)/(COLUMNS*ROWS))*EDGE;
  if(nz>252||nz==0){cerr<<"Check light atlas dimensions "<<nz<<endl;return 3;}
  cout<<"Tracing "<<blocks.size()<<" blocks on "<<faces.size()<<" faces. Volume "<<nx<<" x "<<ny<<" x "<<nz<<endl;
  tree.reserve(faces.size()/2);
  build(0,faces.size());
  for(int i=0;i<RAYS;i++){
    float y=2*(i+.5f)/RAYS-1,r=sqrtf(1-y*y),a=2.399963f*i;
    dir[i]={r*cosf(a),y,r*sinf(a)};
  }
  vector<Pixel> probes(nx*ny*nz);
  atomic<int> next{0};
  auto worker=[&](){
    for(;;){
      int i=next.fetch_add(1);
      if(i>=int(blocks.size()))break;
      auto &block=blocks[i];
      vector<Light> nearby;
      for(const auto& l:lights){
        V v=l.p-(block.base+V{1,1,1});
        if(dot(v,v)<61)nearby.push_back(l);
      }
      for(int z=0;z<EDGE;z++)for(int y=0;y<EDGE;y++)for(int x=0;x<EDGE;x++){
        const int dst=((block.z*EDGE+z)*ny+block.y*EDGE+y)*nx+block.x*EDGE+x;
        probes[dst]=gather(block.base+V{x*.25f,y*.25f,z*.25f},nearby);
      }
    }
  };
  vector<thread> jobs;
  for(unsigned k=0;k<min(10u,max(1u,thread::hardware_concurrency()));k++)jobs.emplace_back(worker);
  for(auto &job:jobs)job.join();
  cout<<"Tracing contacts on "<<sheets.size()<<" floors, "<<atlas[0]<<" x "<<atlas[1]<<endl;
  array<V,48> hemi;
  for(unsigned j=0;j<hemi.size();j++){
    float y=sqrtf((j+.5f)/hemi.size()),r=sqrtf(1-y*y),a=2.399963f*j;
    hemi[j]={r*cosf(a),y,r*sinf(a)};
  }
  vector<FloorLight> contacts(atlas[0]*atlas[1]);
  next=0;
  auto groundWorker=[&](){
    for(;;){
      int row=next.fetch_add(1);
      if(row>=int(atlas[1]))break;
      for(auto &s:sheets){
        if(row<s.v||row>=s.v+s.h)continue;
        for(int i=0;i<s.w;i++){
          const V p={s.x+(i+.5f)*.04f,s.y+.048f,s.z+(row-s.v+.5f)*.04f};
          contacts[row*atlas[0]+int(s.u)+i]=floorLight(p,hemi);
        }
      }
    }
  };
  jobs.clear();
  for(unsigned k=0;k<min(10u,max(1u,thread::hardware_concurrency()));k++)jobs.emplace_back(groundWorker);
  for(auto &job:jobs)job.join();
  uint32_t header[]={0x41535432,X,Y,Z,(uint32_t)nx,(uint32_t)ny,(uint32_t)nz,EDGE};
  ofstream out(argv[2],ios::binary);
  out.write((char*)header,sizeof(header));
  out.write((char*)indexMap.data(),indexMap.size()*4);
  out.write((char*)probes.data(),probes.size()*4);
  out.write((char*)atlas,sizeof(atlas));
  out.write((char*)contacts.data(),contacts.size()*2);
  return out?0:4;
}
