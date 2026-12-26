// MQTT 3.1.1 over WSS. Public, anonymous, clean sessions, QoS 0, no retained
// positions. The browser never forwards a received message to another transport.
const url = 'wss://broker.emqx.io:8084/mqtt'
const encoder = new TextEncoder(), decoder = new TextDecoder()
const join = (...items) => {
  const bytes = new Uint8Array(items.reduce((sum,item)=>sum+item.length,0))
  let offset=0
  for(const item of items){bytes.set(item,offset);offset+=item.length}
  return bytes
}
function field(value){
  const bytes=encoder.encode(value)
  return join([bytes.length>>8,bytes.length&255],bytes)
}
function packet(type,...parts){
  const data=join(...parts), header=[type]
  let n=data.length
  do{
    const digit=n%128
    n=Math.floor(n/128)
    header.push(n?digit|128:digit)
  }while(n)
  return join(header,data)
}

export function relay(topic,id,receive,change) {
  const name=field(topic)
  let socket,local,retry,handshake,ping,failures=0,closed=false,active=false
  // Also useful for separate tabs on a local preview while offline. Both routes
  // use the same sequence numbers, so a packet can only advance an avatar once.
  try{
    local=new BroadcastChannel(topic)
    local.onmessage=event=>{if(!closed)receive(event.data)}
  }catch{}
  function failed(){
    if(closed)return
    clearTimeout(handshake)
    clearInterval(ping)
    active=false
    const old=socket
    socket=null
    old?.close()
    change('retry')
    const delay=Math.min(30000,1200*2**Math.min(failures++,5))
    clearTimeout(retry)
    retry=setTimeout(connect,delay+Math.random()*400)
  }
  function connect(){
    if(closed||socket)return
    clearTimeout(retry)
    change('connecting')
    let ws
    try{ws=socket=new WebSocket(url,'mqtt')}catch{failed();return}
    let buffer=new Uint8Array(), phase=0, lastResponse=performance.now()
    const live=()=>!closed && socket===ws
    ws.binaryType='arraybuffer'
    ws.onerror=ws.onclose=()=>{if(live())failed()}
    // The public hostname resolves to multiple addresses. On Windows Chromium
    // can take ~21 s to try the next address. Don't cancel its TCP fallback.
    handshake=setTimeout(()=>{if(live())failed()},35000)
    ws.onopen=()=>{
      if(!live())return
      clearTimeout(handshake)
      handshake=setTimeout(()=>{if(live())failed()},10000)
      ws.send(packet(16,field('MQTT'),[4,2,0,30],field('rw'+id)))
    }
    function handle(type,body){
      if(type===32 && phase===0){
        if(body.length!==2||body[1]!==0)return failed()
        phase=1
        ws.send(packet(130,[0,1],name,[0]))
      }else if(type===144 && phase===1){
        if(body.length!==3||body[0]!==0||body[1]!==1||body[2]!==0)return failed()
        phase=2
        active=true
        lastResponse=performance.now()
        failures=0
        clearTimeout(handshake)
        ping=setInterval(()=>{
          if(!live())return
          if(performance.now()-lastResponse>25500||ws.readyState!==1)return failed()
          ws.send(packet(192))
        },10000)
        change('online')
      }else if(type===208 && body.length===0){
        lastResponse=performance.now()
      }else if(type===48 && active && body.length>name.length && body.length<=name.length+512 &&
               name.every((v,i)=>body[i]===v)){
        let msg
        try{msg=JSON.parse(decoder.decode(body.subarray(name.length)))}catch{return}
        receive(msg)
      }
    }
    ws.onmessage=({data})=>{
      if(!live())return
      if(!(data instanceof ArrayBuffer)||data.byteLength>131072)return failed()
      buffer=join(buffer,new Uint8Array(data))
      while(buffer.length>=2&&live()){
        let length=0, i=1, factor=1
        do{
          if(i>4)return failed()
          if(i>=buffer.length)return
          length+=(buffer[i]&127)*factor
          factor*=128
        }while(buffer[i++]&128)
        if(length>65535)return failed()
        if(i+length>buffer.length)return
        const type=buffer[0],body=buffer.subarray(i,i+length)
        buffer=buffer.subarray(i+length)
        handle(type,body)
      }
    }
  }
  const resume=()=>{if(!closed&&!socket)connect()}
  window.addEventListener('online',resume)
  connect()
  return {
    send(msg){
      if(closed)return
      local?.postMessage(msg)
      if(active&&socket?.readyState===1&&socket.bufferedAmount<8192)
        socket.send(packet(48,name,encoder.encode(JSON.stringify(msg))))
    },
    close(){
      if(closed)return
      closed=true
      clearTimeout(handshake)
      clearTimeout(retry)
      clearInterval(ping)
      window.removeEventListener('online',resume)
      local?.close()
      if(socket?.readyState===1)socket.send(packet(224))
      socket?.close()
    }
  }
}
