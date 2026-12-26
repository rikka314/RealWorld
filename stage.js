import * as T from 'three'
import {GLTFLoader} from './vendor/loaders/GLTFLoader.js'

// Keep the original triangles and transform repeated meshes with instance matrices.
// Splitting large groups into local clusters keeps the frustum test useful indoors.
export async function building(buffer,signal) {
  const {scene,parser} = await new GLTFLoader().parseAsync(buffer,'')
  const dense=parser.json.extensionsUsed?.includes('EXT_mesh_gpu_instancing')
  scene.updateMatrixWorld(true)
  const clusters = new Map()
  const batched = []
  const center = new T.Vector3()
  scene.traverse(mesh=>{
    if(!mesh.isMesh)return
    const {geometry,material} = mesh
    // For large instanced buildings approximate refraction with tinted alpha.
    // A full second render of the building for each frame makes walking choppy.
    if(dense && material.transmission>0){
      if(material.transparent){
        material.color.multiply(new T.Color(0xffffff).lerp(material.color,material.transmission))
      }else{
        material.transparent=true
        material.opacity=1-material.transmission
      }
      material.transmission=0
    }
    if(material.transparent)material.depthWrite=false
    if(material.map)material.map.anisotropy=4
    if(mesh.isInstancedMesh){
      mesh.computeBoundingSphere()
      batched.push(mesh)
      return
    }
    if(!geometry.boundingSphere)geometry.computeBoundingSphere()
    const p = center.copy(geometry.boundingSphere.center).applyMatrix4(mesh.matrixWorld)
    const tile = [Math.floor(p.x/18),Math.floor(p.y/5),Math.floor(p.z/18)]
    const key = [geometry.id,material.id,...tile].join('/')
    if(!clusters.has(key))clusters.set(key,[])
    clusters.get(key).push(mesh)
  })
  const result = new T.Group()
  for(const mesh of batched){
    mesh.matrixAutoUpdate=false
    mesh.matrix.copy(mesh.matrixWorld)
    result.add(mesh)
  }
  for(const group of clusters.values()){
    const first = group[0]
    let draw
    if(group.length===1){
      draw=new T.Mesh(first.geometry,first.material)
      draw.matrix.copy(first.matrixWorld)
    }else{
      draw=new T.InstancedMesh(first.geometry,first.material,group.length)
      group.forEach((item,i)=>draw.setMatrixAt(i,item.matrixWorld))
      draw.computeBoundingSphere()
    }
    draw.matrixAutoUpdate=false
    result.add(draw)
  }
  if(signal.aborted){dispose(result);signal.throwIfAborted()}
  return result
}

export function dispose(root) {
  const resources = new Set()
  root.traverse(o=>{
    if(o.isInstancedMesh)resources.add(o)
    if(o.geometry)resources.add(o.geometry)
    if(o.material)for(const m of [].concat(o.material)) {
      resources.add(m)
      for(const value of Object.values(m))if(value?.isTexture)resources.add(value)
    }
  })
  for(const res of resources) {
    if(res.isTexture)res.source?.data?.close?.()
    res.dispose()
  }
  root.clear()
}

// A depth-based contact shadow pass. Sample a fixed radius in view space.
// Render directly on small devices to avoid a multisampled full-size depth target.
function contacts(renderer,camera){
  const target = new T.WebGLRenderTarget(1,1,{
    samples:Math.min(renderer.capabilities.maxSamples,4),
    depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType),
    colorSpace:T.SRGBColorSpace
  })
  const pass = new T.Scene(), ortho=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const uniforms = {
    viewMap:{value:target.texture}, depthMap:{value:target.depthTexture},
    pixel:{value:new T.Vector2()}, proj:{value:new T.Vector2()},
    range:{value:new T.Vector2(camera.near,camera.far)}
  }
  const material = new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 vUv;void main(){ vUv=uv;gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader:'varying vec2 vUv;uniform sampler2D viewMap,depthMap;uniform vec2 pixel,proj,range;\n'+
    'vec3 point(vec2 uv){float d=texture2D(depthMap,uv).r;float z=range.x*range.y/(range.y+(range.x-range.y)*d);return vec3((2.*uv-1.)*proj,-1.)*z;}\n'+
    'void main(){vec3 c=texture2D(viewMap,vUv).rgb; vec3 p=point(vUv);float a=0.;\n'+
    'if(p.z> -64.){vec3 dx=point(vUv+vec2(pixel.x,0.))-p; vec3 lx=p-point(vUv-vec2(pixel.x,0.));\n'+
    'vec3 dy=point(vUv+vec2(0.,pixel.y))-p;vec3 ly=p-point(vUv-vec2(0.,pixel.y));\n'+
    'vec3 n=normalize(cross(abs(lx.z)<abs(dx.z)?lx:dx,abs(ly.z)<abs(dy.z)?ly:dy));\n'+
    'float angle=6.2831853*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));vec2 r=vec2(cos(angle),sin(angle));\n'+
    'for(int i=0;i<16;i++){float d=(float(i)+.5)/16.;r=mat2(-.737,.676,-.676,-.737)*r;\n'+
    'vec2 q=vUv+r*min(.09, .44/(-p.z))*(.035+.96*d*d)/proj;vec3 delta=point(q)-p;float len=length(delta);\n'+
    'a+=max(0.,dot(n,delta)-.004)/(len+.009)*(1.-smoothstep(.05,.85,len));}}\n'+
    'gl_FragColor=vec4(c*max(.38,1.-.115*a),1.);\n#include <colorspace_fragment>\n}'
  })
  pass.add(new T.Mesh(new T.PlaneGeometry(2,2),material))
  return {
    resize(w,h){
      target.setSize(w,h)
      uniforms.pixel.value.set(1/w,1/h)
      uniforms.proj.value.set(1/camera.projectionMatrix.elements[0],1/camera.projectionMatrix.elements[5])
    },
    render(world){
      renderer.setRenderTarget(target)
      renderer.render(world,camera)
      renderer.setRenderTarget(null)
      renderer.render(pass,ortho)
    },
    dispose(){target.dispose();dispose(pass)}
  }
}

export function stage(world, character) {
  const low = matchMedia('(pointer:coarse)').matches || navigator.deviceMemory<=4
  const renderer = new T.WebGLRenderer({antialias:low, powerPreference:'high-performance'})
  const canvas = renderer.domElement
  canvas.setAttribute('aria-label','第一人称漫游，单击锁定鼠标或拖动转向')
  canvas.tabIndex = 0
  const camera = new T.PerspectiveCamera(72,1,.042,320)
  const scene = new T.Scene()
  const guests = new T.Group()
  scene.add(guests)
  scene.background = new T.Color(0xcfe2ee)
  scene.fog = new T.Fog(0xcfe2ee,65,220)
  scene.add(world,character.root,new T.HemisphereLight(0xfffdfa,0xd7dae4,1.9))
  for(const [color,intensity,x,y,z] of [[0xfff1dd,1.63,4,8,6],[0xe4efff,.82,-6,3,-4],[0xffe6ca,.31,-4,1,2]]){
    const sun=new T.DirectionalLight(color,intensity)
    sun.position.set(x,y,z)
    scene.add(sun)
  }
  const effects = low ? null : contacts(renderer,camera)
  function resize() {
    const area = low ? 1050000 : 2600000
    const ratio=Math.min(devicePixelRatio,Math.sqrt(area/(innerWidth*innerHeight)))
    renderer.setPixelRatio(ratio)
    renderer.setSize(innerWidth,innerHeight,false)
    camera.aspect=innerWidth/innerHeight
    camera.fov=camera.aspect<.9?84:72
    camera.updateProjectionMatrix()
    effects?.resize(canvas.width,canvas.height)
  }
  resize()
  function render(player,dt,distance){
    const {x,y,z,cameraY,yaw,pitch,crouch,fly}=player
    camera.rotation.set(pitch,yaw,0,'YXZ')
    camera.position.set(x,cameraY,z)
    character.root.visible=!fly && pitch<-.36
    if(character.root.visible){
      character.root.rotation.y=yaw+Math.PI
      const lean=.14+.18*T.MathUtils.smoothstep(-pitch,.8,1.52)
      character.root.position.set(x+Math.sin(yaw)*lean,y,z+Math.cos(yaw)*lean)
      character.pose(dt,distance,crouch)
    }
    if(effects)effects.render(scene)
    else renderer.render(scene,camera)
  }
  function close(){
    effects?.dispose()
    dispose(scene)
    renderer.dispose()
    renderer.forceContextLoss()
    canvas.remove()
  }
  return {canvas,guests,resize,render,close}
}
