const $ = s=>document.querySelector(s)
const symbol = name => '<svg aria-hidden="true"><use href="#i-'+name+'"/></svg>'
const check = '<i class="check">'+symbol('tick')+'</i>'
const element = (tag, cls, text) => {
  const el = document.createElement(tag)
  el.className = cls
  if (text) el.textContent = text
  return el
}
const titleOf=scene=>[scene.name,scene.model,scene.variant].filter(Boolean).join(' · ')
const prefs = {
  get(key){try{return localStorage.getItem('realworld.'+key)}catch{return null}},
  set(key,value){try{localStorage.setItem('realworld.'+key,value)}catch{}}
}
let scenes, ids, selected, role, near = false, trip, pending
const groups = {f:'f07',m:'m10'}
function selectRole(id) {
  if(!ids.includes(id))return
  const group = id[0]
  const changed = role?.[0] !== group
  role = id
  groups[group] = id
  if(changed){
    for(const btn of document.querySelectorAll('[data-group]'))
      btn.setAttribute('aria-pressed',btn.dataset.group === group)
    const roster = $('#roles')
    roster.replaceChildren()
    for(const code of ids.filter(c=>c[0]===group)){
      const btn = element('button','role')
      btn.dataset.code = code
      btn.setAttribute('aria-label',code.toUpperCase())
      const img = new Image()
      img.alt = ''
      img.src = './assets/people/'+code+'-portrait.webp'
      btn.innerHTML = check
      btn.append(img, element('span','code',code.toUpperCase()))
      btn.onclick = ()=>selectRole(code)
      roster.append(btn)
    }
    const dice = element('button','role dice')
    dice.innerHTML = symbol('dice')+'随机角色'
    dice.onclick = ()=>{
      const choices=ids.filter(c=>c!==role && c[0]===group)
      selectRole(choices[Math.floor(Math.random()*choices.length)])
    }
    roster.append(dice)
  }
  for(const btn of document.querySelectorAll('[data-code]'))
    btn.setAttribute('aria-pressed',btn.dataset.code===id)
  $('#roleCode').textContent = id.toUpperCase()
  const label = near?'看全身':'看近照'
  $('#preview').classList.toggle('closeup',near)
  $('#preview').setAttribute('aria-label',label)
  $('.view').innerHTML = symbol(near?'person':'zoom')+label
  $('#person').src = './assets/people/'+id+(near?'-portrait.webp':'-look.webp')
  $('#person').alt = id.toUpperCase()+(near?' 近照':' 全身')
}
function selectScene(scene) {
  selected = scene
  $('#wall').style.setProperty('--image','url("./assets/scenes/'+scene.id+'.webp")')
  $('#venue').innerHTML = symbol('pin')
  $('#venue').append(scene.place)
  for(const btn of document.querySelectorAll('[data-scene]')) btn.setAttribute('aria-pressed',btn.dataset.scene===scene.id)
  const url = new URL(location.href)
  url.searchParams.set('scene',scene.id)
  history.replaceState(null,'',url)
}
function renderScenes() {
  const singlePlace = new Set(scenes.map(s=>s.place)).size===1
  for(const list of [$('#scenes'),$('#options')]){
    for(const scene of scenes){
      const btn=element('button','scene')
      btn.dataset.scene = scene.id
      btn.setAttribute('aria-label',titleOf(scene))
      const img = new Image()
      img.alt = ''
      img.src = './assets/scenes/'+scene.id+'-thumb.webp'
      const label = element('span','')
      label.append(element('b','',singlePlace?scene.variant:scene.name),element('small','',singlePlace?scene.model:[scene.variant,scene.model].filter(Boolean).join(' · ')))
      btn.innerHTML = check
      btn.append(img,label)
      btn.onclick=()=>{
        if(list.id==='options'){
          $('#pick').close()
          if(selected!==scene) start(scene, selected.place===scene.place ? trip.floor : scene.start)
        }else selectScene(scene)
      }
      list.append(btn)
    }
  }
}
function errorMessage(err){
  console.error(err)
  $('#home').hidden = true
  $('#opening').hidden = false
  $('#openingTitle').textContent = '加载未完成'
  $('#status').textContent = /WebGL|context/i.test(err.message) ? '请检查浏览器是否开启了 WebGL 2 和硬件加速。' : '请检查网络后重试。'+err.message
}
function home(){
  pending?.abort()
  pending = null
  trip?.close()
  trip = null
  $('#opening').hidden = $('#game').hidden = $('#bar').hidden = true
  document.body.classList.remove('touring')
  $('#home').hidden = false
  document.title = 'RealWorld · 场景漫游'
}
async function start(scene, floor = scene.start){
  if(pending)return
  home()
  selectScene(scene)
  prefs.set('role',role)
  prefs.set('scene',scene.id)
  const controller = new AbortController()
  pending = controller
  const {signal} = controller
  $('#home').hidden = true
  $('#opening').hidden = false
  $('#openingTitle').textContent = titleOf(scene)
  const progress=(value,message)=>{
    if(signal.aborted)return
    $('.progress i').style.width = value+'%'
    $('#status').textContent = message+' · '+Math.round(value)+'%'
  }
  progress(0,'准备场景')
  try{
    if(!window.DecompressionStream)throw Error('请使用新版 Chrome、Edge、Safari 或 Firefox。')
    const {visit} = await import('./visit.js?v=3')
    if(signal.aborted)return
    const game = await visit({scene,role,roles:ids,floor,signal,progress,home})
    if(signal.aborted){game.close();return}
    trip = game
    pending = null
    $('#opening').hidden = true
    document.body.classList.add('touring')
    $('#game').hidden = $('#bar').hidden = false
    $('#place').replaceChildren(element('span','venueName',scene.name+' · '),element('span','series',scene.model),scene.variant)
    $('#swap').setAttribute('aria-label','切换场景，当前为'+titleOf(scene))
    $('#levelKeys').textContent = '1 – '+scene.floors.length
    $('#profile img').src='./assets/people/'+role+'-portrait.webp'
    $('#profile span').textContent=role.toUpperCase()
    document.title = titleOf(scene)+' | RealWorld'
    game.play()
  } catch(err) {
    if(signal.aborted)return
    pending = null
    controller.abort()
    home()
    errorMessage(err)
  }
}
async function setup(){
  const load=async p=>{
    const result=await fetch('./'+p,{cache:'no-cache'})
    if(!result.ok)throw Error('无法读取清单')
    return result.json()
  }
  ;[scenes,ids] = await Promise.all([load('scenes.json'),load('assets/people/roles.json')])
  const requested = new URLSearchParams(location.search).get('scene') || prefs.get('scene')
  const saved = prefs.get('role')
  $('#shared').checked=prefs.get('shared')!=='off'
  $('#shared').onchange=()=>prefs.set('shared',$('#shared').checked?'on':'off')
  renderScenes()
  selectScene(scenes.find(s=>s.id===requested)||scenes[0])
  selectRole(ids.includes(saved)?saved:groups.f)
  for(const btn of document.querySelectorAll('[data-group]'))btn.onclick=()=>selectRole(groups[btn.dataset.group])
  $('#preview').onclick = ()=>{near = !near;selectRole(role)}
  $('#begin').disabled=false
  $('#begin').onclick=()=>start(selected)
  $('#return').onclick=$('#profile').onclick=home
  $('#reset').onclick=()=>trip?.reset()
  $('#swap').onclick=()=>{trip?.release();$('#pick').showModal()}
  $('#help').onclick=()=>{trip?.release();$('#guide').showModal()}
  for(const dialog of document.querySelectorAll('dialog')){
    dialog.querySelector('.head button').onclick=()=>dialog.close()
    dialog.onclick=e=>{
      const {left,top,right,bottom}=dialog.getBoundingClientRect()
      if(e.target===dialog&&(e.clientX<left||e.clientX>right||e.clientY<top||e.clientY>bottom))dialog.close()
    }
  }
  $('#full').hidden = !document.fullscreenEnabled
  $('#full').onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    }catch{ $('#full').hidden=true }
  }
  document.addEventListener('fullscreenchange',()=>{
    const btn=$('#full')
    btn.innerHTML=symbol(document.fullscreenElement?'small':'full')
    btn.title=document.fullscreenElement?'退出全屏':'全屏'
    btn.setAttribute('aria-label',btn.title)
  })
  addEventListener('keydown',e=>{
    if(e.repeat||e.metaKey||e.ctrlKey||e.altKey||$('dialog[open]'))return
    if(e.code==='Escape'&&!$('#opening').hidden)home()
    if(e.code==='Enter'&&!$('#home').hidden && document.activeElement===document.body)start(selected)
    if(e.code==='KeyJ'&&trip)home()
  })
}
$('#cancel').onclick=()=>{if(!scenes)location.reload();else home()}
setup().catch(errorMessage)
