// Positions are feet in GLB world coordinates. Each browser owns its own walker.
// A monotonic sequence orders the two transports and distinguishes late frames.
const round = n=>Math.round(n*1000)/1000
export const stateOf = w=>w.fly?'fly':w.crouch?'down':w.grounded?'walk':w.vy>0?'jump':'fall'
export const descriptions={walk:'漫游',down:'下蹲',jump:'跳跃',fall:'下落',fly:'飞行'}
export function snapshot(w,warp){
  return [round(w.x),round(w.y),round(w.z),round(Math.atan2(Math.sin(w.yaw),Math.cos(w.yaw))),round(w.pitch),stateOf(w),warp]
}

export function validPacket(m,roles,w){
  if(!m || typeof m.id!=='string'||!/^[a-f0-9]{16}$/.test(m.id) ||
    !Number.isSafeInteger(m.seq)||m.seq<1)return false
  if(m.leave===true)return true
  if(!roles.has(m.role)||!Number.isSafeInteger(m.start)||m.start<=0||
    !Number.isSafeInteger(m.t)||m.t<0 ||!Array.isArray(m.p)||m.p.length!==7)return false
  const [x,y,z,yaw,pitch,state,warp]=m.p
  const [left,right,front,back]=w.map.limits
  return [x,y,z,yaw,pitch].every(Number.isFinite)&&
    x>=left-.1&&x<=right+.1&&z>=front-.1&&z<=back+.1&&
    y>=w.map.bottom-.5&&y<=w.stops.at(-1).y+49&&Math.abs(yaw)<3.143&&Math.abs(pitch)<1.58&&
    typeof state==='string'&&Object.hasOwn(descriptions,state)&&Number.isSafeInteger(warp)&&warp>=0
}

export function levelOf(w,y){
  let floor=1
  for(let i=1;i<w.stops.length;i++)if(y>=(w.stops[i-1].y+w.stops[i].y)/2)floor=i+1
  return floor
}

export function record(peer,m,now){
  const [x,y,z,yaw,pitch,state,warp]=m.p
  const next={x,y,z,yaw,pitch,state,warp,t:m.t}
  const prev=peer.latest
  const snap=!prev || warp!==prev.warp || m.t-prev.t>3000 ||
    Math.hypot(x-prev.x,y-prev.y,z-prev.z)>3.8
  // Minimum observed transit offset handles different clocks on the two clients.
  if(snap){
    peer.samples=[]
    peer.offset=now-m.t
    peer.shown={...next}
    peer.renderTime=m.t
  }
  peer.offset=Math.min(peer.offset+.3,now-m.t)
  peer.samples.push(next)
  if(peer.samples.length>16)peer.samples.shift()
  peer.seq=m.seq
  peer.seen=now
  peer.latest=next
}

// Interpolate in sender time rather than advancing an avatar by a fixed amount
// per rendered frame. Never extrapolate past the last confirmed position.
export function sample(peer,now){
  const q=peer.samples
  const t=Math.min(peer.latest.t,Math.max(peer.renderTime,now-peer.offset-115))
  peer.renderTime=t
  while(q.length>1 && q[1].t<=t)q.shift()
  const [a,b]=q
  if(!b)return a
  // An idle heartbeat may be over a second old. Don't smear the first step over that gap.
  const span=Math.max(1,Math.min(150,b.t-a.t))
  const f=Math.max(0,1-(b.t-t)/span)
  const turn=b.yaw-a.yaw
  return {x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f,z:a.z+(b.z-a.z)*f,
    yaw:a.yaw+Math.atan2(Math.sin(turn),Math.cos(turn))*f,
    pitch:a.pitch+(b.pitch-a.pitch)*f,state:f<.5?a.state:b.state}
}

// Place a joining visitor at eye contact distance in the host's field of view.
// Reject walls, insufficient clearance and places occupied by another visitor.
export function meet(w,peer,peers,automatic=false){
  const p=peer.latest
  if(automatic && (w.fly||!w.grounded||p.state!=='walk'||Math.hypot(w.x-p.x,w.y-p.y,w.z-p.z)>.68))return false
  const flying=p.state==='fly'
  for(const angle of [0,.35,-.35,.62,-.62,1,-1,1.57,-1.57,Math.PI]){
    const dx=-Math.sin(p.yaw+angle),dz=-Math.cos(p.yaw+angle)
    const max=flying?3.2:3.6
    let distance=0,ground=p.y
    for(let i=1;i<=18;i++){
      const d=max*i/18
      const {floor,ceiling}=w.map.room(p.x+dx*d,p.z+dz*d,p.y,.25,.28)
      if(flying){
        if(ceiling-p.y<w.eye+.2||floor>p.y+.15)break
      }else{
        if(Math.abs(floor-p.y)>.35||ceiling-floor<w.eye+.2)break
        ground=floor
      }
      distance=d
    }
    if(distance<1.6)continue
    const x=p.x+dx*distance,z=p.z+dz*distance
    if([...peers.values()].some(({latest:q})=>Math.hypot(x-q.x,ground-q.y,z-q.z)<.9))continue
    Object.assign(w,{x,y:ground,z,yaw:Math.atan2(x-p.x,z-p.z),pitch:-.155,
      cameraY:ground+w.eye,fly:flying,crouch:false,grounded:!flying,vy:0,lastTap:-Infinity})
    if(!flying)w.saved=w.level
    return true
  }
  return false
}
