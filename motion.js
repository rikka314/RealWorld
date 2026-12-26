// The map is indexed by X/Z in metres. Each cell refers to an ordered list of
// occupied height intervals. Use a cylinder, so one cell can serve all six floors.
export function readMap(buffer) {
  const [w,h,x0,y0,z0,cell,step,version] = new Float32Array(buffer,0,8)
  if(version!==2)throw Error('请刷新页面以更新场景数据。')
  const cells = new Uint32Array(buffer,32,w*h)
  const spans = new Uint16Array(buffer,32+w*h*4)
  function room(x,z,y,up=.26,radius=.205){
    const cx = (x-x0)/cell, cz=(z-z0)/cell
    const r = radius/cell
    const limit = (y+up-y0)/step+.0001
    let floor=-Infinity, ceiling=Infinity
    for(let row=Math.floor(cz-r);row<=cz+r;row++){
      if(row<0||row>=h)continue
      const dz=Math.max(0,Math.abs(row+.5-cz)-.5)
      for(let col=Math.floor(cx-r);col<=cx+r;col++){
        if(col<0||col>=w)continue
        const dx=Math.max(0,Math.abs(col+.5-cx)-.5)
        if(dx*dx+dz*dz>r*r)continue
        for(let i=cells[row*w+col];spans[i]!==65535;i+=2){
          if(spans[i+1]<=limit)floor=Math.max(floor,spans[i+1])
          else {ceiling=Math.min(ceiling,spans[i]);break}
        }
      }
    }
    return {floor:floor*step+y0,ceiling:ceiling*step+y0}
  }
  return {room, bottom:y0-1, limits:[x0-35,x0+cell*w+35,z0-35,z0+cell*h+35]}
}

export const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
export const doubleTap=300
export function spawn(map, [x,y,z,tx,ty,tz]) {
  // Resolve nominal camera points to open ground, never onto a desk or a void.
  let best, score=Infinity
  for(let ring=0;ring<=90;ring++){
    for(let i=0;i<=ring*8;i++){
      const a=ring ? Math.PI*2*i/(ring*8) : 0
      const px=x+.1*ring*Math.cos(a), pz=z+.1*ring*Math.sin(a)
      const {floor,ceiling}=map.room(px,pz,y,.25,.31)
      if(Math.abs(floor-y)>.105 || ceiling-floor<2.01)continue
      const center=map.room(px,pz,y,.2,.01)
      if(Math.abs(center.floor-y)>.105)continue
      const ahead=map.room(px,pz,y,.26,.54)
      const cost=ring+(ahead.ceiling-ahead.floor<2.01?4:0)
      if(cost>=score)continue
      score=cost
      best={x:px,y:floor,z:pz,yaw:Math.atan2(px-tx,pz-tz),pitch:Math.atan2(ty-y-1.6,Math.hypot(tx-px,tz-pz))}
    }
    if(ring>=score)return best
  }
  throw Error('这个楼层没有足够的站立空间。')
}

export class Walker{
  constructor(map,scene,eye,level){
    this.map=map
    this.eye=eye
    this.stops=scene.floors.map(v=>spawn(map,v))
    this.teleport(level)
  }
  get level(){
    let index=0
    for(let i=1;i<this.stops.length;i++){
      if(this.y>=(this.stops[i-1].y+this.stops[i].y)/2)index=i
    }
    return index+1
  }
  get height(){return this.crouch?1.16:this.eye+.1}
  teleport(level){
    const dest=this.stops[level-1]
    if(!dest)return
    Object.assign(this,dest)
    this.saved=level
    this.cameraY=this.eye+this.y
    this.fly=this.crouch=false
    this.grounded=true
    this.vy=0
    this.lastTap=-Infinity
  }
  toggleFlight(){
    this.fly=!this.fly
    this.lastTap=-Infinity
    this.vy=0
    this.grounded=false
    this.crouch=false
    if(this.fly)return
    // Return gracefully from outside, or from inside glass or a ceiling.
    for(let lift=0;lift<=2;lift+=.08){
      const {floor,ceiling}=this.map.room(this.x,this.z,this.y+lift,.24)
      const y=Math.max(floor,this.y+lift)
      if(!Number.isFinite(floor)||ceiling-y<this.height)continue
      this.y=y
      this.grounded=Math.abs(this.y-floor)<.001
      return
    }
    this.teleport(this.saved)
  }
  space(time){
    if(time-this.lastTap<=doubleTap){this.toggleFlight();return}
    this.lastTap=time
    if(!this.fly&&this.grounded){
      this.vy=4.95
      this.grounded=false
    }
  }
  turn(horizontal,vertical){
    this.yaw-=horizontal
    this.pitch=clamp(this.pitch-vertical,-1.525,1.525)
  }
  move(dt,controls){
    let {strafe,forward,shift,up,down}=controls
    const len=Math.max(1,Math.hypot(strafe,forward))
    const speed=this.fly?7.6:down?1.4:shift?4.9:2.85
    const dx=(strafe*Math.cos(this.yaw)-forward*Math.sin(this.yaw))*speed*dt/len
    const dz=(-forward*Math.cos(this.yaw)-strafe*Math.sin(this.yaw))*speed*dt/len
    const x=this.x,z=this.z
    if(this.fly){
      const [left,right,front,back]=this.map.limits
      this.x=clamp(x+dx,left,right)
      this.z=clamp(z+dz,front,back)
      this.y=clamp(this.y+(Number(up)-Number(shift||down))*5.4*dt,this.map.bottom+1,this.stops.at(-1).y+48)
    }else{
      const step=this.grounded?.29:.018
      let gap=this.map.room(x,z,this.y,step)
      this.crouch=down || (this.crouch && gap.ceiling-this.y<this.eye+.1)
      const tryMove=(nx,nz)=>{
        const to=this.map.room(nx,nz,this.y,step)
        const feet=Math.max(this.y,to.floor)
        if(to.ceiling-feet<this.height || (this.grounded&&to.floor===-Infinity))return false
        this.x=nx;this.z=nz;gap=to
        return true
      }
      if((dx||dz)&&!tryMove(x+dx,z+dz)){
        if(dx)tryMove(x+dx,z)
        if(dz)tryMove(this.x,z+dz)
      }
      this.vy-=15.4*dt
      let next=this.y+this.vy*dt
      if(next+this.height>gap.ceiling){
        next=gap.ceiling-this.height
        this.vy=Math.min(0,this.vy)
      }
      if(next<=gap.floor || (this.grounded&&next-gap.floor<.32)){
        this.y=gap.floor
        this.grounded=true
        this.saved=this.level
        this.vy=0
      }else{
        this.grounded=false
        this.y=next
      }
      if(this.y<this.map.bottom)this.teleport(this.saved)
    }
    const target=this.y+(this.crouch?1.016:this.eye)
    this.cameraY+=(target-this.cameraY)*(1-Math.exp(-dt*(this.grounded?19:37)))
    return Math.hypot(this.x-x,this.z-z)
  }
}
