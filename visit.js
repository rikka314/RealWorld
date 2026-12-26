import {avatar,unpack} from './avatar.js?v=2'
import {Walker,readMap,clamp} from './motion.js'
import {stage,building,dispose} from './stage.js?v=3'
import {company} from './company.js?v=3'
const $ = s=>document.querySelector(s)
const paint = ()=>new Promise(resolve=>requestAnimationFrame(resolve))

export async function visit({scene,role,roles,floor,signal,progress,home}){
  const prefix='./assets/scenes/'+scene.id
  const src=ext=>prefix+ext+'?v='+scene.version
  let model=0,nav=0
  const update=()=>progress(2+model*63+nav*9,'加载模型与碰撞数据')
  let character,world,output
  try{
    const [buffer,grid]=await Promise.all([
      unpack(src('.bin'),signal,v=>{model=v;update()}),
      unpack(src('.nav'),signal,v=>{nav=v;update()}),
      avatar(role,signal).then(a=>{character=a;if(signal.aborted)dispose(a.root)})
    ])
    signal.throwIfAborted()
    const player=new Walker(readMap(grid),scene,character.eye,floor)
    progress(77,'布置场景')
    await paint()
    world=await building(buffer,signal)
    progress(92,'准备画面')
    await paint()
    signal.throwIfAborted()
    output=stage(world,character)
    output.render(player,0,0)
    progress(100,'准备就绪')
    return control({scene,player,role,roles,output,home})
  }catch(error){
    if(output)output.close()
    else{
      if(world)dispose(world)
      if(character)dispose(character.root)
    }
    throw error
  }
}

function control({scene,player,role,roles,output,home}) {
  const {canvas}=output
  const touch=matchMedia('(pointer:coarse)').matches
  const events=new AbortController()
  const on=(el,name,fn)=>el.addEventListener(name,fn,{signal:events.signal})
  const keys=new Set()
  const stick={x:0,y:0,id:null}
  const floors=$('#floors'), hint=$('#notice'), mode=$('#mode'),air=$('#air')
  let raf, timer, companions, closed=false, drag=null, last=0, previousLevel, previousMode, dirty=true
  function tell(text){
    clearTimeout(timer)
    hint.textContent=text
    hint.style.opacity=1
    timer=setTimeout(()=>{hint.style.opacity=0},3200)
  }
  function updateHUD(){
    if(previousLevel!==player.level){
      previousLevel=player.level
      for(const button of floors.children)button.setAttribute('aria-pressed',Number(button.dataset.level)===previousLevel)
    }
    const state=player.fly?'飞行':player.crouch?'下蹲':player.grounded?'步行':player.vy>0?'跳跃':'下落'
    if(previousMode!==state){
      mode.hidden=!(player.fly||player.crouch)
      mode.textContent=player.fly?(touch?'飞行中':'飞行中 · 空格上升 / Shift 下降'):'下蹲'
      air.setAttribute('aria-pressed',player.fly)
      if(previousMode==='飞行'&&!player.fly)tell('已退出飞行')
      previousMode=state
    }
    canvas.dataset.floor=player.level
    canvas.dataset.mode=state
    canvas.dataset.eye=[player.x,player.cameraY,player.z].map(n=>n.toFixed(3)).join(',')
    canvas.dataset.yaw=player.yaw.toFixed(4)
  }
  function go(level){
    if(!player.stops[level-1])return
    player.teleport(level)
    companions?.reset()
    dirty=true
    tell(level+'F · '+scene.place)
    canvas.focus({preventScroll:true})
  }
  function clean(){
    keys.clear()
    player.lastTap=-Infinity
    stick.id=null
    stick.x=stick.y=0
    $('#stick i').style.transform=''
    drag=null
  }
  function release(){
    if(document.pointerLockElement===canvas)document.exitPointerLock()
    clean()
  }
  function look(dx,dy,factor){
    player.turn(clamp(dx,-300,300)*factor,clamp(dy,-300,300)*factor)
    dirty=true
  }
  const accepted=/^(Key[WASDCR]|Digit[1-9]|Arrow(Left|Right|Up|Down)|Space|Shift(Left|Right))$/
  function keydown(e){
    if(e.code==='KeyP'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!$('dialog[open]')){
      companions.open()
      return
    }
    if(e.metaKey||e.altKey||e.ctrlKey||$('dialog[open]')||!accepted.test(e.code))return
    if(e.code==='Space' && e.target.closest?.('button') && e.target.matches(':focus-visible'))return
    e.preventDefault()
    if(e.repeat||keys.has(e.code))return
    keys.add(e.code)
    if(e.code==='Space')player.space(e.timeStamp)
    if(e.code==='KeyR')go(player.level)
    if(e.code.startsWith('Digit'))go(Number(e.code.slice(-1)))
    dirty=true
  }
  function pointer(){
    on(canvas,'pointerdown',e=>{
      if(e.button!==0||document.pointerLockElement||drag)return
      canvas.setPointerCapture(e.pointerId)
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,distance:0}
    })
    on(canvas,'pointermove',e=>{
      if(!drag||drag.id!==e.pointerId||document.pointerLockElement)return
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y
      drag.x=e.clientX;drag.y=e.clientY;drag.distance+=Math.abs(dx)+Math.abs(dy)
      look(dx,dy,e.pointerType==='touch'?.0052:.0035)
    })
    on(canvas,'pointerup',async e=>{
      if(!drag||drag.id!==e.pointerId)return
      const lock=drag.distance<5&&e.pointerType==='mouse'
      drag=null
      if(lock){
        try{await canvas.requestPointerLock()}
        catch{tell('按住鼠标拖动可转向')}
      }
    })
    on(canvas,'pointercancel',()=>{drag=null})
    on(document,'mousemove',e=>{
      if(document.pointerLockElement===canvas)look(e.movementX,e.movementY,.00205)
    })
    on(document,'pointerlockchange',()=>{
      drag=null
      if(document.pointerLockElement===canvas)tell('按 Esc 释放鼠标')
      else clean()
    })
  }
  function joystick(){
    const pad=$('#stick'),thumb=pad.querySelector('i')
    function steer(e){
      if(e.pointerId!==stick.id)return
      const box=pad.getBoundingClientRect()
      let x=e.clientX-box.left-box.width/2,y=e.clientY-box.top-box.height/2
      const scale=Math.max(1,Math.hypot(x,y)/36)
      x/=scale;y/=scale
      thumb.style.transform='translate('+x+'px,'+y+'px)'
      stick.x=x/36;stick.y=-y/36
    }
    on(pad,'pointerdown',e=>{
      e.preventDefault()
      stick.id=e.pointerId
      pad.setPointerCapture(stick.id)
      steer(e)
    })
    on(pad,'pointermove',steer)
    on(pad,'lostpointercapture',e=>{
      if(stick.id===e.pointerId){stick.id=null;stick.x=stick.y=0;thumb.style.transform=''}
    })
    on(air,'click',()=>{player.toggleFlight();dirty=true})
    for(const [id,key] of [['#jump','Space'],['#down','KeyC']]){
      const el=$(id)
      on(el,'pointerdown',e=>{
        e.preventDefault()
        el.setPointerCapture(e.pointerId)
        keys.add(key)
        if(key==='Space')player.space(e.timeStamp)
        dirty=true
      })
      on(el,'lostpointercapture',()=>keys.delete(key))
    }
  }
  function frame(time){
    if(closed)return
    raf=requestAnimationFrame(frame)
    const dt=last?Math.min(.09,Math.max(0,(time-last)/1000)):0
    last=time
    if(document.hidden||$('dialog[open]'))return
    if(companions.tick(time))dirty=true
    const k=key=>Number(keys.has(key))
    const controls={
      strafe:k('KeyD')-k('KeyA')+stick.x,
      forward:k('KeyW')-k('KeyS')+stick.y,
      shift:!!(k('ShiftLeft')||k('ShiftRight')),
      up:!!k('Space'),down:!!k('KeyC')
    }
    if(keys.size || stick.id!==null || (!player.grounded&&!player.fly) || player.crouch!==controls.down ||
      Math.abs(player.cameraY-player.y-(player.crouch?1.016:player.eye))>.001)dirty=true
    if(!dirty&&player.pitch>-.36)return
    player.turn((k('ArrowRight')-k('ArrowLeft'))*dt*1.75,(k('ArrowDown')-k('ArrowUp'))*dt*1.45)
    const steps=Math.max(1,Math.ceil(dt*100))
    let distance=0
    for(let i=0;i<steps;i++)distance+=player.move(dt/steps,controls)
    output.render(player,dt,distance)
    updateHUD()
    dirty=false
  }
  function play(){
    $('#renderer').replaceChildren(canvas)
    floors.replaceChildren()
    scene.floors.forEach((_,index)=>{
      const button=document.createElement('button')
      button.textContent=(index+1)+'F'
      button.dataset.level=index+1
      on(button,'click',()=>go(index+1))
      floors.append(button)
    })
    on(window,'keydown',keydown)
    on(window,'keyup',e=>keys.delete(e.code))
    on(window,'blur',clean)
    on(document,'visibilitychange',clean)
    on(window,'resize',()=>{output.resize();dirty=true})
    on(canvas,'webglcontextlost',()=>{if(!closed){home();alert('图形设备已重置，请重新进入场景。')}})
    pointer()
    joystick()
    output.resize()
    canvas.focus({preventScroll:true})
    updateHUD()
    companions=company({scene,player,role,roles,guests:output.guests,tell,release,on,canvas,refresh:()=>{dirty=true}})
    tell(touch?'左侧摇杆移动 · 滑动转向 · 连点 ↑ 飞行':'单击锁定视角 · WASD 移动 · 双击空格飞行')
    raf=requestAnimationFrame(frame)
  }
  function close(){
    if(closed)return
    closed=true
    companions?.stop()
    if($('#gather').open)$('#gather').close()
    events.abort()
    release()
    cancelAnimationFrame(raf)
    clearTimeout(timer)
    output.close()
  }
  return {play,release,close,reset:()=>go(player.level),get floor(){return player.level}}
}
