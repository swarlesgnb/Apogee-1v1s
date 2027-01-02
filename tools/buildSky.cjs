// The pixel sky behind the client: a dusk with the little pilot on a rock, and a night.
//   node tools/buildSky.cjs            writes ridge.webp and night.webp into the renderer
//   node tools/buildSky.cjs <folder>   writes them somewhere else, with 2x PNGs to look at
// Every pixel is drawn here, so change the numbers and run it again. Needs ffmpeg on PATH.
// The client shows these at whole multiples (1x, 2x, 3x) so the pixels stay square.
const path=require('node:path')
const out=process.argv[2]||path.join(__dirname,'../src/app/renderer/assets')
const {execFileSync}=require('node:child_process')
const W=600,H=200, OX=80, OY=16, buf=Buffer.alloc(W*H*3)
let seed=12027
function rand(){seed=seed*16807%2147483647;return seed/2147483647}
const {sin,cos,pow,sqrt,exp,abs,floor,round,hypot,min,max,PI}=Math
const clamp=x=>min(1,max(0,x)), lerp=(a,b,t)=>a+(b-a)*clamp(t)
const colors=new Map()
function rgb(c) {if(typeof c!=='string')return c; if(!colors.has(c))colors.set(c,c.match(/../g).map(n=>parseInt(n,16)));return colors.get(c)}
function mix(c,d,a){const b=rgb(d);return rgb(c).map((v,i)=>round(lerp(v,b[i],a)))}
function dot(x,y,c,alpha=1) {
 x=round(x)+OX;y=round(y)+OY;if(x<0||y<0||x>=W||y>=H)return
 const i=3*(W*y+x);c=rgb(c)
 for(let k=0;k<3;k++)buf[i+k]=round(lerp(buf[i+k],c[k],alpha))
}
function noise(x){
 const h=n=>{const z=sin(n*12.9898+724)*43758.5453; return z-floor(z)-.5}
 return lerp(h(floor(x)),h(floor(x)+1),x-floor(x))
}
function ramp(stops,t) {
 for(let k=1;k<stops.length;k++)if(t<stops[k][0])return mix(stops[k-1][1],stops[k][1],(t-stops[k-1][0])/(stops[k][0]-stops[k-1][0]))
 return rgb(stops.at(-1)[1])
}
function glow(x,y,r,c,a) {
 for(let u=-r;u<=r;u++)for(let v=-r;v<=r;v++)dot(x+u,y+v,c,a*clamp(1-hypot(u,v)/r)**2)
}
function paint(day) {
 seed=12027
 const sx=day?326:311, sy=day?119:121
 const sky=day?[[0,'080e23'],[40,'19204a'],[77,'554076'],[94,'aa547e'],[111,'f77769'],[126,'ffb669'],[160,'40254e']]:
  [[0,'080f24'],[45,'142750'],[78,'32548d'],[114,'7099d1'],[140,'97eff6']]
 const cx=day?391:424, cy=day?60:70, rad=day?42:64, tilt=day?-.34:-.23
 for(let y=-OY;y<H-OY;y++)for(let x=-OX;x<W-OX;x++){
  const d=hypot((x-sx)*.54,y-sy),j=y+((y+x)%2?.72:-.72)+rand()*.8
  let c=ramp(sky,2*round(j/2))
  c=mix(c,day?'ff7851':'6d99ff',pow(clamp(1-d/115),1.85))
  c=mix(c,day?'ffe98b':'fff7df',clamp(1-d/49)**1.55)
  c=mix(c,day?'ff875b':'407fff',clamp(1-(hypot(x-cx,y-cy)-rad)/34)**2*.43)
  dot(x,y,c)
 }
 // Clusters of stars and a couple of meteors
 for(let i=0;i<640;i++){
  const x=floor(rand()*W)-OX,y=floor(rand()*(108+OY))-OY,b=rand()
  dot(x,y,'f9e9ff',(.25+.67*b)*(1-(y/114)**3))
  if(b>.956&&y<80) {
   glow(x,y,5,'bdd5ff',.47)
   for(let l=-2;l<=2;l++){dot(x+l,y,'fff1d2',1-abs(l)*.41);dot(x,y+l,'fff1d2',1-abs(l)*.38)}
  }
 }
 for(const [x,y,n] of [[291,55,34],[456,85,24],[195,31,17],[334,26,13]])for(let k=0;k<n;k++){
  dot(x+k,y-k*.49,'ffdfc3',.9*(1-k/n));if(!k)glow(x,y,4,'fff0bf',.7)
 }
 function ring(front){
  for(let y=-OY;y<H-OY;y++)for(let x=-OX;x<W-OX;x++){
   const u=(x-cx)*cos(tilt)+(y-cy)*sin(tilt), v=-(x-cx)*sin(tilt)+(y-cy)*cos(tilt)
   if((v>=0)!==front)continue
   const t=hypot(u,v*5.4)/rad
   if(t<1.17||t>2.28)continue
   let c=day?'ffc281':'9ad9ff',a=.18
   if(t>1.29&&t<1.69){ a=.69+noise(t*45)*.34; if(t>1.52)c=day?'ff8752':'7398ff' }
   else if(t>1.74&&t<1.8||abs(t-2.08)<.016) a=.78
   else if(t>1.69&&t<1.75||t>1.96)continue
   if(u>0&&u<.96*rad)a*=.32
   dot(x,y,c,a)
  }
 }
 ring(false)
 for(let y=-rad;y<=rad;y++)for(let x=-rad;x<=rad;x++){
  const r=hypot(x,y)/rad
  if(r>1)continue
  const z=sqrt(1-r*r)
  const u=(x*cos(tilt)+y*sin(tilt))/rad
  const v=((-x*sin(tilt)+y*cos(tilt))/rad-.163*z)*rad
  const bands=noise(v*.19)*.36+noise(floor(v)*13)*.088+noise(v*.07)*.25
  const light=(-x*.66+y*.8)/rad-z*.47
  let c=ramp(day?[[0,'36214f'],[.25,'713067'],[.5,'ca4b62'],[.83,'ff774c'],[1.1,'ffbf72']]:
    [[0,'151e49'],[.25,'343879'],[.6,'525ba6'],[.8,'638de3'],[1,'96edff']],round((light*.7+.36+bands+.025*((x+y)%2))*19)/19)
  c=mix(c,day?'ffa677':'b9f4ff',r**18*(light+1)*.49)
  if(r>.979)c=day?(light>.2?'ffdc8f':'e66d70'):(light>.2?'defdff':'6095ee')
  dot(cx+x,cy+y,c)
 }
 ring(true)
 // Thin strips of lit cloud
 for(let i=0;i<98;i++){
  const x=floor(rand()*W)-OX,y=round(76+rand()*41),w=round(rand()*36+6)
  const t=rand()*.5
  for(let k=0;k<w;k++)for(let l=0;l<1+noise((x+k)*.39+y)+sin(PI*k/w)*2;l++)dot(x+k,y-l,day?(l?'a44465':'ffcf81'):(l?'49589c':'b9fcff'),t*sin(PI*k/w))
 }
 glow(sx,sy,day?35:27,day?'fffab7':'c4ecff',.9)
 const disc=day?10:6
 for(let y=-disc;y<=disc;y++)for(let x=-disc;x<=disc;x++)if(hypot(x,y)<disc)dot(sx+x,sy+y,day?'fff6bc':'f3fcff')
 for(let i=-41;i<42;i++){const c=day?'fffccc':'e4f8ff';dot(sx+i,sy-2,c,1-abs(i)/42);dot(sx+i,sy+4,c,1-abs(i)/29)}
 // Lit faces, ridges and pine silhouettes
 const shades=day?[['aa4a6d','ff9362'],['723969','e26466'],['402857','934563'],['241c43','5c3258'],['11152c','3e284b']]:
 [['4c78b1','bce5ff'],['395a90','839fdb'],['263960','7caadd'],['192646','5163a0'],['0d1833','2a3f67']]
 const hill=(x,k)=>{
   const n=x+137*k
   return 119+k*9 -min(46,abs(x-sx)*.215)*(.85+sin(x*.048)*.23)
     +noise(n/35)*33+noise(n/13)*9+noise(n*.35)*5+noise(n*2)*2
 }
 for(let k=0;k<5;k++)for(let x=-OX;x<W-OX;x++){
  let top=round(hill(x,k))
  if(k<2)top=max(top,121-abs(x-sx)*.48)
  const [shade,lit]=shades[k]
  for(let y=round(top);y<H-OY;y++){
    const t=y-top
    const grad=hill(x+3+t*.43,k)-hill(x-3+t*.43,k)
    const sun=clamp(1-hypot((x-sx)*.62,(y-sy)*1.7)/70)
    let c=mix(shade,lit,clamp(.1+grad*(x>sx?-.18:.18)+noise(x*.71+t*.4)*.44)*clamp(1-t/22))
    c=mix(c,day?'ff944e':'a9caff',sun**1.75*.83)
    if(k===1&&rand()<.025&&t>3&&t<9) c='ffdf97'
    dot(x,y,c)
  }
  if(k>1&&rand()<.24){
   const height=round((k-1)*(1+rand()**3*3))
   for(let i=0;i<height;i++)for(let j=-floor(i/4);j<=floor(i/4);j++)dot(x+j,top-height+i+2,shade)
  }
 }
 // The rock he stands on: one solid mass, flat under his boots, dropping off toward the sun.
 const rock=[[338,190],[345,179],[352,175],[357,164],[364,160],[368,149],[375,145],[379,140],[386,139],[430,139],[441,141],[452,138],[466,131],[482,125],[500,117],[520,113]]
 const crest=x=>{
   for(let i=1;i<rock.length;i++)if(x<=rock[i][0]){const [px,py]=rock[i-1],[qx,qy]=rock[i];return lerp(py,qy,(x-px)/(qx-px))}
   return 999
 }
 const flat=x=>x>383&&x<424
 const top=x=>round(crest(x)+(flat(x)?0:noise(x/2.3)*3.4))
 for(let x=338;x<W-OX;x++)for(let y=top(x);y<H-OY;y++){
   const d=y-top(x), drop=top(x-2)-top(x), lip=x<452
   // His own rock is brightest; the light runs out as the ground goes back to the trees.
   const lit=clamp((452-x)/38)
   // Slabs: the cracks lean the way the rock does, so it reads as stone and not as static.
   const slab=noise((x*.9+y*.5)/9)+noise((y*1.1-x*.3)/6)*.7+noise(x/2+y)*.22
   let c=day?(slab>.4?'3f2848':slab>.1?'241c3b':'10142b'):(slab>.4?'253763':slab>.1?'192647':'0d1631')
   c=mix(c,'0a1026',clamp((y-150)/40)*.75)
   if(lip){
     const sun=day?'ffb463':'b4e6ff',warm=day?'b3494f':'5f7fc4'
     if(d<1)c=mix(mix(c,warm,.5),sun,lit)
     else if(d<3)c=mix(c,warm,(1-(d-1)*.4)*lit)
     // The side facing the light catches it all the way down.
     else if(x<384&&d<5+drop*1.5)c=mix(warm,c,clamp(d/(9+drop))*.9)
   } else if(d<1)c=mix(c,day?'8a4560':'51689f',.8)
   dot(x,y,c)
 }
 function pine(x,y,h){
   for(let i=0;i<h;i++)for(let j=-round(i*.16);j<=round(i*.16);j++)if(abs(j)<1||rand()>.32)dot(x+j,y-h+i+round(abs(j)*.55),'090f24')
 }
 for(let i=0;i<49;i++){const x=450+rand()*72;pine(x,138-(x-450)*.32,rand()*27+5)}
 if(day){
   // Hand-drawn pilot. Visor faces left, the scarf trails off to the right.
   const pilot=[
    '       kkkkkkk',
    '     kkwwwwwllkk',
    '    kwpppwwwwllsk',
    '   kwbvvvvbwwwlssk',
    '  kwvvrhhvvbwllssk',
    '  kvrhhhvvvvdwlldk',
    '  kvhhvvvvvvdwlldk',
    '  kvvvvvvvvdwllsdk',
    '   kvvvvvddwllsdk',
    '   kwbbbbwwllsskk        ooo',
    '    kkwwllsskkkooo     ooorrro',
    '     koooooooorrroooooorr   rrro',
    '    kkorrrrrrrk  rrrrrr',
    '    kwpwwlllddkkk',
    '   kwplllwwlldkllk',
    '   kwlkkwwwwldkslk',
    '  kwllkkswwllsksdk',
    '  koookkslllooksdk',
    '  kllskkddddddkddk',
    '   kkkkwwllssdkkk',
    '     kwllllddsk',
    '     kwlsskllldk',
    '    kwllskkllsdk',
    '    koook  koook',
    '    kllsk  kllsk',
    '   kwwllk  kullsk',
    '   kkkkkk  kkkkkk']
   const pal={k:'0a0e21',w:'fff1c6',p:'ffffff',l:'b6c4da',s:'697395',d:'384367',o:'ff932e',r:'e54122',v:'161934',b:'3f284a',h:'ff9149',u:'ffe4ae'}
   pilot.forEach((row,j)=>[...row].forEach((ch,i)=>{if(pal[ch])dot(390+i,112+j,pal[ch])}))
   for(let i=0;i<24;i++){
    const x=436+rand()*48,y=119+rand()*15
    dot(x,y,'ff9149',.65)
   }
 }
 for(let x=-OX;x<W-OX;x++)for(let y=-OY;y<H-OY;y++)dot(x,y,'091124',.95*clamp(1-x/300)**.62)
 const name=day?'ridge':'night'
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',W+'x'+H,'-i','-','-frames:v','1','-lossless','1',path.join(out,name+'.webp')],{input:buf})
 if(process.argv[2])execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',path.join(out,name+'.webp'),'-vf','scale=iw*2:-1:flags=neighbor',path.join(out,name+'.png')])
}
paint(true);paint(false)
