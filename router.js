// Qom's routable road segments are bundled with the site so quotes can be computed without external routing services.
let localRoads;
async function roadNetwork(){
 if(localRoads)return localRoads;
 const source=await fetch('./qom.json.gz');
 if(!source.ok)throw Error('فایل مسیرهای قم بارگیری نشد.');
 const stream=source.body.pipeThrough(new DecompressionStream('gzip'));
 const [xy,edges,restrictions]=JSON.parse(await new Response(stream).text());
 const node=Int32Array.from(xy),segments=Int32Array.from(edges),count=edges.length/3;
 const first=new Int32Array(xy.length/2).fill(-1),next=new Int32Array(count*2),length=new Float64Array(count);
 for(let i=0;i<count;i++){
  const a=edges[i*3],b=edges[i*3+1],arc=2*i;
  const rad=Math.PI/180e6,dlat=(xy[b*2+1]-xy[a*2+1])*rad,dlon=(xy[b*2]-xy[a*2])*rad;
  const h=Math.sin(dlat/2)**2+Math.cos(xy[a*2+1]*rad)*Math.cos(xy[b*2+1]*rad)*Math.sin(dlon/2)**2;
  length[i]=12742000*Math.asin(Math.sqrt(h));
  next[arc]=first[a];first[a]=arc;
  if(edges[i*3+2]){next[arc+1]=first[b];first[b]=arc+1}
 }
 const forbidden=new Map();
 for(const [prev,via,to] of restrictions){
  if(!forbidden.has(via))forbidden.set(via,new Set());
  forbidden.get(via).add(prev*first.length+to);
 }
 localRoads={node,segments,first,next,length,forbidden};return localRoads;
}
function snapToRoad(g,[lat,lon]){
 const scale=Math.cos(lat*Math.PI/180),mx=lon*1e6,my=lat*1e6;
 let best=(500/0.11132)**2,match=null;
 for(let i=0;i<g.length.length;i++){
  const a=g.segments[3*i]*2,b=g.segments[3*i+1]*2;
  const x=(g.node[a]-mx)*scale,y=g.node[a+1]-my,dx=(g.node[b]-g.node[a])*scale,dy=g.node[b+1]-g.node[a+1];
  const size=dx*dx+dy*dy;if(!size)continue;
  const t=Math.max(0,Math.min(1,-(x*dx+y*dy)/size));
  const dist=(x+t*dx)**2+(y+t*dy)**2;
  if(dist<best){best=dist;match={i,t,coord:[(g.node[a]+t*(g.node[b]-g.node[a]))/1e6,(g.node[a+1]+t*dy)/1e6]}}
 }
 return match;
}
class RouteQueue{
 constructor(){this.items=[]}
 push(entry){const h=this.items;let i=h.length;h.push(entry);while(i){const p=(i-1)>>1;if(h[p][0]<=entry[0])break;h[i]=h[p];i=p}h[i]=entry}
 pop(){const h=this.items,first=h[0],last=h.pop();if(!h.length)return first;let i=0;while(i*2+1<h.length){let c=i*2+1;if(c+1<h.length&&h[c+1][0]<h[c][0])c++;if(h[c][0]>=last[0])break;h[i]=h[c];i=c}h[i]=last;return first}
}
async function routeLocally(points){
 const g=await roadNetwork(),s=snapToRoad(g,points[0].pos),t=snapToRoad(g,points[1].pos);
 if(!s||!t)return null;
 const geometry=coordinates=>({type:'LineString',coordinates});
 if(s.i===t.i&&(s.t<=t.t||g.segments[3*s.i+2]))return {distance:Math.abs(t.t-s.t)*g.length[s.i],geometry:geometry([s.coord,t.coord])};
 const source=arc=>g.segments[3*(arc>>1)+(arc&1)],target=arc=>source(arc^1);
 const length=new Float64Array(g.next.length).fill(Infinity),parent=new Int32Array(g.next.length).fill(-1),queue=new RouteQueue();
 const relax=(arc,cost,prev)=>{
  if(cost>=length[arc])return;
  length[arc]=cost;parent[arc]=prev;
  const n=target(arc)*2;
  // Lower bound throughout the province (east-west at 36 degrees north).
  const h=Math.hypot((g.node[n]/1e6-t.coord[0])*89000,(g.node[n+1]/1e6-t.coord[1])*110000);
  queue.push([cost+h,cost,arc]);
 };
 // At a junction the taxi may depart on any legal outgoing road.
 const startNode=s.t<1e-8?source(s.i*2):s.t>1-1e-8?target(s.i*2):-1;
 const endNode=t.t<1e-8?source(t.i*2):t.t>1-1e-8?target(t.i*2):-1;
 if(startNode>=0){
  for(let arc=g.first[startNode];arc!==-1;arc=g.next[arc])relax(arc,g.length[arc>>1],-1);
 }else{
  relax(s.i*2,g.length[s.i]*(1-s.t),-1);
  if(g.segments[s.i*3+2])relax(s.i*2+1,g.length[s.i]*s.t,-1);
 }
 let best=Infinity,end=-1;
 while(queue.items.length){
  const [estimate,cost,arc]=queue.pop();if(estimate>=best)break;if(cost!==length[arc])continue;
  const via=target(arc),prev=source(arc),blocked=g.forbidden.get(via);
  if(via===endNode){best=cost;end=arc;break}
  for(let n=g.first[via];n!==-1;n=g.next[n]){
   if(blocked?.has(prev*g.first.length+target(n)))continue;
   if((n>>1)===t.i){const price=cost+g.length[t.i]*((n&1)?1-t.t:t.t);if(price<best){best=price;end=arc}}
   relax(n,cost+g.length[n>>1],arc);
  }
 }
 if(end===-1)return null;
 const coords=[t.coord];for(let arc=end;arc!==-1;arc=parent[arc]){const n=target(arc)*2;coords.push([g.node[n]/1e6,g.node[n+1]/1e6])}
 coords.push(s.coord);return {distance:Math.round(best*10)/10,geometry:geometry(coords.reverse())};
}
