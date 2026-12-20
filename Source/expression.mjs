// Expression accents blend with speech. Standard presets also work on other VRMs.
const faces={Smile:4.8,Laugh:3.1,Curious:3.8,Surprise:2.6,Concern:5,Tease:3.7,Annoyed:3.4}
function feeling(line){
 const s=String(line)
 if(/\b(sorry|hurt|rough|upset|unfortunately|sad|worry|worried|awful|tough|miss you|feel better|that sucks)\b/i.test(s))return 'Concern'
 if(/\b(haha\w*|lol|lmao|yay|hooray|amazing|hilarious|congrats|awesome)\b|[😂🤣]/iu.test(s))return 'Laugh'
 if(/\b(ugh|annoying|unfair|ridiculous|angry|annoyed)\b|😤/iu.test(s))return 'Annoyed'
 if(/\b(woah|wow|wait what|no way|really|omg|whoa|surprise)\b|[!?]{2,}|😮/iu.test(s))return 'Surprise'
 if(/\b(hehe\w*|sneaky|bet you|teasing|kidding|brat|cheeky|of course you|as if)\b|[😉😏]/iu.test(s))return 'Tease'
 if(s.includes('?'))return 'Curious'
 return 'Smile'
}
function expressiveFace(vrm,clip){
 const set=(n,w)=>{const ex=vrm.expressionManager?.getExpression(n);if(ex)vrm.expressionManager.setValue(n,clip(w))}
 const extras=[]
 vrm.scene.traverse(mesh=>{
  if(!mesh.morphTargetDictionary||!mesh.morphTargetInfluences)return
  const dict=mesh.morphTargetDictionary
  // This VRM stores shape names on glTF primitives, so Three.js exposes numeric keys.
  const numeric=vrm.meta?.title==='Yi Xuan' && mesh.morphTargetInfluences.length===41 && dict['40']===40
  const ids=numeric?[1,37,39,14,9]:['1.笑い','37.にこり','39.上','14.下眼上','9.じと目'].map(n=>dict[n])
  if(ids.every(Number.isInteger))extras.push({ids,values:mesh.morphTargetInfluences})
 })
 let clock=0,tag='Smile',since=0,holds=3,live={},raw=[],oldVoice=false
 function cue(name){if(!faces[name])return;since=clock;tag=name;holds=faces[name]}
 return {cue,
 tick(dt,{wait,chat,accent,closed,question,cheer,wave,wink,ponder,age,voice}){
  clock+=dt
  if(voice&&!oldVoice&&clock-since<12&&clock-since>1.8)since=clock-.3
  oldVoice=!!voice
  const elapsed=clock-since
  const smooth=(x,y,k=5)=>x+(y-x)*(1-Math.exp(-dt*k))
  const strength=clip((holds-elapsed)/.9)
  for(const name in faces)live[name]=smooth(live[name]||0,name===tag?strength*(1-wait):0)
  const {Smile,Laugh,Curious,Surprise,Concern,Tease,Annoyed}=live
  const osc=Math.sin(clock*1.17),spark=Math.sin(clock*2.7+.3)
  const scale=window.yumiMotion.get('face')
  const bright=Math.max(cheer,Laugh),focus=Math.max(Curious,question),concern=Math.max(Concern,.29*ponder)
  const attention=clip(1-concern-.93*Annoyed-.67*Surprise)
  const grin=clip((.46+.085*osc+.22*Smile+.18*wave+.19*chat+.3*wink)*scale)*attention
  const laughEyes=clip((bright-.28)*1.5)*(.81+.17*spark)*scale
  const brow=clip((.12+.09*osc+.48*focus+.18*accent+.57*Surprise+.12*chat+.13*ponder)*scale)
  const winkLeft=clip((wink-.6)*2.5)*clip((1.18-age)/.30)
  const blink=closed*(1-winkLeft)*(1-clip(laughEyes))
  const speech=1-.91*accent
  const pleased=clip((.32*Smile+.19*wave+.86*bright+.12*chat)*scale)*attention
  const wide=clip((.58*Surprise+.23*focus+.08*accent)*scale)*(1-closed)*(1-wink)
  set('blink',blink)
  set('blinkLeft',winkLeft)
  set('relaxed',grin*(1-.65*accent)*(1-.68*pleased))
  set('happy',pleased*speech)
  set('angry',.73*Annoyed*scale*(1-closed)*(1-.48*accent))
  set('sad',.7*concern*scale*(1-.6*accent))
  set('hehe',(.57*Tease+.12*grin+.21*wink)*speech*scale)
  set('surprised',wide*speech)
  set('Surprised',wide*speech)
  set('-_-',.32*Tease*(1-closed)*(1-winkLeft)*scale)
  raw=[clip(laughEyes)*(1-winkLeft),clip((grin*.70+bright*.32+.14*spark)*attention),brow*(1-concern)*(1-Annoyed),(.18*grin+.29*Tease+.15*chat)*(1-wide)*(1-closed),.06*Math.max(0,-osc)*(1-wide)]
 },
 apply(){
  for(const {ids,values} of extras){
   // The expression manager rewrites the three shared shapes on each update.
   values[ids[0]]=raw[0]||0;values[ids[1]]=raw[1]||0
   for(let i=2;i<5;i++)values[ids[i]]=clip(Math.max(values[ids[i]],raw[i]||0))
  }
 }
 }
}
export {expressiveFace,feeling}
