import { chromium } from 'playwright'
import { readFileSync, existsSync, mkdirSync, createReadStream } from 'node:fs'
import { createServer } from 'node:http'
import { resolve, extname } from 'node:path'
const carNames = JSON.parse(readFileSync('public/cars/manifest.json'))
const selection = process.argv.slice(2)
const seams = process.env.CLOSE === '1'
const rear = process.env.CLOSE === '2'
const targets = [...carNames.players, ...carNames.traffic].filter(
  (c) => !selection.length || selection.includes(c.id),
)
const html = `<!doctype html><html><head><meta charset="utf-8"><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script></head><body style="margin:0; background:#14232e"><main style="display:grid;grid-template-columns:repeat(3,1fr);gap:1px"></main>
<script type="module">
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
const canvas=document.createElement('canvas')
const r=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true})
const w=520,h=268
r.setSize(w,h)
r.toneMapping=T.ACESFilmicToneMapping
const s=new T.Scene()
s.background=new T.Color('#202835')
s.environment=new T.PMREMGenerator(r).fromScene(new RoomEnvironment()).texture
s.environmentIntensity=.32
const camera=new T.PerspectiveCamera(31,w/h,.01,35)
const key=new T.DirectionalLight(0xcedeef,.69)
key.position.set(-5,5,4);s.add(key)
const fill=new T.DirectionalLight(0xff85b3,.52)
fill.position.set(4,4,-2);s.add(fill);r.toneMappingExposure=.77
const plane=new T.Mesh(new T.PlaneGeometry(90,90),new T.MeshStandardMaterial({color:0x172231}));plane.rotation.x=-Math.PI/2
s.add(plane)
const shots=${rear ? '[[0,1.2,4.67]]' : seams ? '[[5.4,.66,0], [2.2,.62,4.2],[-2.15,.6,-4.35]]' : '[[4.95,2.3,5.5], [0,1.58,6.3],[-4.9,2.3,-5.55]]'}
for(const item of ${JSON.stringify(targets)}){
 const g=(await new GLTFLoader().loadAsync('/public/cars/'+item.file)).scene;s.add(g)
 for(const shot of shots){
 const photo=document.createElement('canvas');photo.width=w;photo.height=h
 const c=photo.getContext('2d')
 camera.position.set(...shot);camera.lookAt(0,item.height*.50,shot[0]===0?1:0)
 r.render(s,camera)
 c.drawImage(canvas,0,0)
 c.fillStyle='#fff';c.font='14px Arial';c.fillText(item.name,14,h-14)
 document.querySelector('main').appendChild(photo)
 }
 s.remove(g);g.traverse(n=>{if(n.isMesh){n.geometry.dispose(); n.material.dispose()}})
}
window.reviewed=true
</script></body></html>`
const server = createServer((req, res) => {
  const path = resolve('.' + new URL(req.url, 'http://localhost').pathname)
  if (req.url === '/') {
    res.setHeader('Content-Type', 'text/html')
    return res.end(html)
  }
  if (
    (!path.startsWith(resolve('node_modules/three/') + '/') &&
      !path.startsWith(resolve('public/cars/') + '/')) ||
    !existsSync(path)
  ) {
    res.writeHead(404)
    return res.end()
  }
  res.setHeader('Content-Type', extname(path) === '.js' ? 'text/javascript' : 'model/gltf-binary')
  createReadStream(path).pipe(res)
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const p = await browser.newPage({ viewport: { width: 1562, height: 810 } })
  p.on('pageerror', (e) => console.log('Error', e))
  await p.goto('http://127.0.0.1:' + server.address().port + '/')
  await p.waitForFunction(() => window.reviewed, null, { timeout: 30000 })
  mkdirSync('.local/cars', { recursive: true })
  await p.screenshot({
    path: rear ? '.local/cars/rear.jpg' : seams ? '.local/cars/seams.jpg' : '.local/cars/review.jpg',
    fullPage: true,
    quality: 96,
  })
} finally {
  await browser.close()
  server.close()
}
