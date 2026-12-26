import * as T from 'three'

export async function unpack(url, signal, progress = () => {}) {
  const response = await fetch(url, {signal})
  if (!response.ok) throw Error('资源加载失败 · HTTP ' + response.status)
  const size = Number(response.headers.get('content-length'))
  let loaded = 0
  const meter = new TransformStream({
    transform(chunk, controller) {
      loaded += chunk.byteLength
      if (size) progress(Math.min(1, loaded / size))
      controller.enqueue(chunk)
    }
  })
  const stream = response.body.pipeThrough(meter).pipeThrough(new DecompressionStream('gzip'))
  const data = await new Response(stream).arrayBuffer()
  progress(1)
  return data
}

// Only the local first-person model omits the head. Remote visitors and portraits
// use the complete model including the hair opacity map.
export async function avatar(id, signal, full = false) {
  const dir = './assets/people/'
  const data = await unpack(dir + id + '.bin', signal)
  let offset = 4 + new DataView(data).getUint32(0, true)
  const {count, groups, clips} = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, offset - 4)))
  const geometry = new T.BufferGeometry()
  const positions = new T.BufferAttribute(new Float32Array(count*3), 3).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position', positions)
  geometry.setAttribute('uv', new T.BufferAttribute(new Float32Array(data, offset, count*2), 2))
  offset += count * 8
  let total = 0
  groups.forEach(([,length], i) => {
    geometry.addGroup(total, length, i)
    total += length
  })
  geometry.setIndex(new T.BufferAttribute(new Uint16Array(data, offset, total), 1))
  offset += total * 2
  for (const clip of Object.values(clips)) {
    clip.data = new Int16Array(data, offset, count * 3 * clip.n)
    offset += clip.data.byteLength
  }
  const loader = new T.TextureLoader()
  const materials = await Promise.all(groups.map(async ([file]) => {
    if (!full && !file.includes('-body')) return new T.MeshBasicMaterial({visible:false})
    const map = await loader.loadAsync(dir + file)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    return new T.MeshStandardMaterial({map, side:T.DoubleSide, roughness:.79, alphaTest:file.includes('opacity') ? .38 : 0})
  }))
  const mesh = new T.Mesh(geometry, materials)
  mesh.frustumCulled = false
  mesh.rotation.x = -Math.PI / 2
  const root = new T.Group()
  root.add(mesh)
  let gait = 0, elapsed = 0, first = true
  function pose(dt, distance, crouched, airborne = false) {
    elapsed += dt
    gait += distance / 1.54
    const walking = distance > .00001 && !crouched && !airborne
    const clip = crouched ? clips.down : walking ? clips.walk : clips.idle
    const time = walking ? (gait%1)*clip.n : (1-Math.abs(elapsed/clip.time%2-1))*(clip.n-1)
    const frame = Math.floor(time), frac = time-frame
    const base = frame*count*3, next = (frame+1)%clip.n*count*3
    const mix = first ? 1 : 1-Math.exp(-dt*25)
    const v = positions.array
    for (let i=0; i<v.length; i++) {
      let val = .0001*(clip.data[base+i]*(1-frac) + clip.data[next+i]*frac)
      // Blend in the rig's bent knees and raise the feet when airborne.
      if(airborne)val=.78*val+.22*.0001*clips.down.data[i]+(i%3===2?.128:0)
      v[i] += (val-v[i])*mix
    }
    first = false
    positions.needsUpdate = true
    geometry.computeVertexNormals()
  }
  pose(0,0,false)
  geometry.computeBoundingBox()
  const height = geometry.boundingBox.max.z
  return {root, pose, height, eye: height-.119}
}
