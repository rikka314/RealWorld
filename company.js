import * as T from 'three'
import {avatar} from './avatar.js?v=2'
import {dispose} from './stage.js?v=3'
import {relay} from './relay.js'
import {descriptions,levelOf,meet,record,sample,snapshot,validPacket} from './peers.js'

const $=s=>document.querySelector(s)
const newID=()=>Array.from(crypto.getRandomValues(new Uint8Array(8)),v=>v.toString(16).padStart(2,'0')).join('')
const label=(role,id)=>role.toUpperCase()+' · '+id.slice(-3).toUpperCase()
const timeout=9500
const maxPeers=32

// The name tag belongs to the 3D scene. Depth testing hides it behind walls.
function badge(name){
  const image=document.createElement('canvas')
  image.width=288;image.height=76
  const ctx=image.getContext('2d')
  const map=new T.CanvasTexture(image)
  map.colorSpace=T.SRGBColorSpace
  const sprite=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthTest:true,depthWrite:false}))
  sprite.scale.set(.78,.206,1)
  let text
  function set(state){
    const caption=name+(state==='fly'?'  飞行':'')
    if(text===caption)return
    text=caption
    ctx.clearRect(0,0,288,76)
    ctx.font='600 31px "Segoe UI","Microsoft YaHei",sans-serif'
    const width=ctx.measureText(text).width+46
    ctx.fillStyle='rgba(31,26,20,.87)'
    ctx.beginPath()
    ctx.roundRect((288-width)/2,6,width,64,32)
    ctx.fill()
    ctx.fillStyle=state==='fly'?'#ffda96':'#fff9e8'
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    ctx.fillText(text,144,38)
    map.needsUpdate=true
  }
  return {sprite,set}
}

export function company({scene,player:w,role,roles,guests,tell,release,refresh,on,canvas}){
  const online=$('#online'),panel=$('#gather'),list=$('#members'),switcher=$('#switchNet')
  const preference=$('#shared')
  const host=location.hostname==='rikka314.github.io'?'pages':'preview'
  const topic=['rikka314','RealWorld','walk-v1',host,scene.id,scene.version].join('/')
  const peers=new Map(),departed=new Map()
  const allowed=new Set(roles)
  let id,start,seq,warp,link,timer,state='solo',lastSent,lastKey,spawnKey,arrival
  let lastDraw=0,shownCount=0
  function status(){
    const joined=state==='online'
    online.dataset.state=state
    online.dataset.count=state==='solo'?0:peers.size+1
    online.querySelector('span').textContent=joined?(peers.size+1)+' 人在线':
      state==='solo'?'单人':state==='retry'?'重连中':'连接中'
    switcher.textContent=state==='solo'?'加入公开联机':'切换单人'
    $('#myName').textContent=state==='solo'?role.toUpperCase():label(role,id)
    $('#netStatus').textContent=state==='solo'?'当前仅自己可见。':joined?
      (peers.size?'选择同伴，可直接前往对方身边。':'等候其他访客进入同一版本的场景。'):
      '正在连接公共中继，可继续漫游。'
    if(panel.open)updateList()
  }
  function updateList(){
    for(const peer of peers.values()){
      const p=peer.latest
      peer.info.textContent=levelOf(w,p.y)+'F · '+(peer.model?descriptions[p.state]:'加载角色中')
      if(!peer.row.isConnected)list.append(peer.row)
    }
  }
  function makeRow(peer){
    const row=peer.row=document.createElement('button')
    const img=new Image(),name=document.createElement('b'),go=document.createElement('span')
    peer.info=document.createElement('small')
    img.src='./assets/people/'+peer.role+'-portrait.webp'
    img.alt=''
    name.textContent=label(peer.role,peer.id)
    go.textContent='到身边'
    row.append(img,name,peer.info,go)
    row.onclick=()=>{
      if(!peers.has(peer.id))return
      panel.close()
      if(!meet(w,peer,peers)){tell('附近空间不足，请让同伴移到开阔处');return}
      relocated()
      tell('已到达 '+label(peer.role,peer.id)+' 身边')
    }
  }
  function send(force=false){
    if(!link)return
    const now=performance.now(), p=snapshot(w,warp)
    const key=p.join('/')
    if(spawnKey!==key)spawnKey=null
    if(!force&&key===lastKey&&now-lastSent<1500)return
    lastSent=now;lastKey=key
    link.send({id,seq:++seq,start,t:Math.round(now-arrival),role,p})
  }
  function relocated(){
    spawnKey=null
    warp++
    refresh()
    send(true)
  }
  function separate(){
    for(const peer of peers.values())if(meet(w,peer,peers,true))return true
    return false
  }
  function reset(){
    if(!link)return
    separate()
    relocated()
  }
  function remove(peer){
    peers.delete(peer.id)
    peer.controller.abort()
    peer.row.remove()
    if(peer.model){
      guests.remove(peer.model.root)
      dispose(peer.model.root)
    }
    refresh()
  }
  async function load(peer){
    peer.retryAt=Infinity
    const signal=peer.controller.signal
    try{
      const model=await avatar(peer.role,signal,true)
      if(signal.aborted){dispose(model.root);return}
      peer.badge=badge(label(peer.role,peer.id))
      model.root.add(peer.badge.sprite)
      model.root.visible=false
      model.root.name='visitor-'+peer.id
      peer.model=model
      guests.add(model.root)
      refresh()
    }catch{
      if(!signal.aborted)peer.retryAt=performance.now()+6000
    }
  }
  function receive(msg){
    if(!link||!validPacket(msg,allowed,w)||msg.id===id||departed.has(msg.id))return
    const now=performance.now()
    let peer=peers.get(msg.id)
    if(peer && msg.seq<=peer.seq)return
    if(msg.leave===true){
      if(peer){
        remove(peer)
        departed.set(msg.id,now)
        status()
      }
      return
    }
    const fresh=!peer
    if(fresh){
      if(peers.size>=maxPeers)return
      peer={id:msg.id,start:msg.start,role:msg.role,controller:new AbortController()}
      peers.set(msg.id,peer)
      makeRow(peer)
    }else if(peer.role!==msg.role||peer.start!==msg.start||msg.t<peer.latest.t)return
    const movedSlot=fresh||msg.p[6]!==peer.latest.warp
    record(peer,msg,now)
    // A slow handshake or simultaneous joins can put several newcomers at one spot.
    // Only the later visitor can move, and only while they haven't begun exploring.
    const older=msg.start<start || (msg.start===start && msg.id<id)
    if(movedSlot&&older&&spawnKey===snapshot(w,warp).join('/')&&meet(w,peer,peers,true)){
      spawnKey=snapshot(w,++warp).join('/')
      if(!fresh)send(true)
    }
    if(fresh){
      load(peer)
      status()
      send(true)
    }
    refresh()
  }
  function poll(){
    const now=performance.now()
    for(const [key,t] of departed)if(now-t>30000)departed.delete(key)
    for(const peer of peers.values()){
      if(now-peer.seen>timeout){remove(peer);status()}
      else if(now>peer.retryAt)load(peer)
    }
    send()
    if(panel.open)updateList()
  }
  function startSession(){
    if(link)return
    id=newID()
    start=Date.now()
    arrival=performance.now()
    seq=warp=lastSent=0
    spawnKey=snapshot(w,warp).join('/')
    lastKey=''
    link=relay(topic,id,receive,value=>{
      state=value
      status()
      if(state==='online')send(true)
    })
    send(true)
    timer=setInterval(poll,66)
  }
  function stop(){
    clearInterval(timer)
    if(link){
      link.send({id,seq:++seq,leave:true})
      link.close()
      link=null
    }
    for(const peer of peers.values())remove(peer)
    departed.clear()
    state='solo'
    status()
    canvas.dataset.guests='[]'
  }
  function tick(time){
    if(!peers.size){
      if(shownCount){shownCount=0;canvas.dataset.guests='[]'}
      return false
    }
    if(time-lastDraw<32)return false
    const dt=Math.min(.15,(time-lastDraw)/1000)
    lastDraw=time
    const visible=[]
    for(const peer of peers.values()){
      if(!peer.model)continue
      const model=peer.model,root=model.root
      const p=sample(peer,time),prev=peer.shown
      const distance=Math.hypot(p.x-prev.x,p.z-prev.z)
      const flying=p.state==='fly',crouch=p.state==='down'
      const airborne=flying||p.state==='jump'||p.state==='fall'
      root.visible=Math.hypot(w.x-p.x,w.z-p.z)>.38 || Math.abs(w.y-p.y)>1.9
      root.position.set(p.x,p.y,p.z)
      root.rotation.y=p.yaw+Math.PI
      peer.shown=p
      if(root.visible){
        model.pose(dt,Math.min(distance,.45),crouch,airborne)
        peer.badge.sprite.position.y=(crouch?1.18:model.height)+.19
        peer.badge.set(p.state)
        visible.push([peer.role,...root.position.toArray().map(n=>+n.toFixed(3)),p.state,+p.yaw.toFixed(3)])
      }
    }
    // A small, anonymous snapshot of the rendered meshes for browser regression checks.
    const changed=visible.length!==shownCount
    shownCount=visible.length
    canvas.dataset.guests=JSON.stringify(visible)
    return changed||shownCount>0
  }
  function open(){
    release()
    status()
    updateList()
    panel.showModal()
  }
  on(online,'click',open)
  on(panel,'close',()=>{if(canvas.isConnected)canvas.focus({preventScroll:true})})
  on(switcher,'click',()=>{
    preference.checked=!link
    preference.dispatchEvent(new Event('change'))
    if(link)stop()
    else startSession()
  })
  on(window,'pagehide',stop)
  on(window,'pageshow',()=>{if(preference.checked)startSession()})
  canvas.dataset.guests='[]'
  if(preference.checked)startSession()
  else status()
  return {tick,reset,open,stop}
}
