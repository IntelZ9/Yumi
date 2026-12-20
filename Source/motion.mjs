import {expressiveFace,feeling} from './expression.mjs'
import * as T from 'three'
import {voiceTrack} from './speech-track.mjs'
const {sin,cos,PI,exp,min,max}=Math
const clip=x=>max(0,min(1,x))
const smooth=x=>clip(x)**2*(3-2*clip(x))
const ramp=(t,a,b)=>smooth((t-a)/(b-a))
const V=(...x)=>new T.Vector3(...x)
const Q=()=>new T.Quaternion()
const vowels=['aa','ih','ou','ee','oh']
const duration={wave:2.9,nod:1.75,think:3.3,cheer:2.65,wink:1.65,shake:2.1,explain:2.6,listen:2.5}
const opts={amount:1.35,motion:1,face:1}
for(const k of Object.keys(opts)){
 const value=localStorage.getItem('yumi.'+k)
 if(value!==null&&Number.isFinite(+value))opts[k]=Math.max(.5,Math.min(2,+value))
}
let live=null,voice=null,thinking=false
window.yumiMotion={
 startAudio(buffer,source,ctx){
  const at=voiceTrack(buffer),start=ctx.currentTime+.035
  const session=voice={at,start,ctx}
  source.onended=()=>{if(voice===session)voice=null}
  source.start(start)
 },
 play(name){live?.play(name)},
 think(on){thinking=on},
 emote(name){live?.cue(name)},
 react(text){
  live?.cue(feeling(text))
  if(/\b(hey|hello|hi|welcome)\b/i.test(text.slice(0,35)))live?.play('wave')
  else if(/\b(haha|yay|awesome|congrats|amazing|hahaha|lol)\b/i.test(text))live?.play('cheer')
  else if(/\b(nope|nah|no way)\b/i.test(text.slice(0,25)))live?.play('shake')
  else if(text.includes('?'))live?.play('listen')
  else live?.play(Math.random()<.54?'nod':'explain')
 },
 get(k){return opts[k]},
 set(k,v){if(k in opts){opts[k]=+v;localStorage.setItem('yumi.'+k,v)}}
}
export function animateYumi(vrm){
 const sign=vrm.meta?.metaVersion==='0'?-1:1
 const bone=n=>vrm.humanoid.getNormalizedBoneNode(n)
 const face=vrm.expressionManager,has=n=>!!face?.getExpression(n)
 const set=(name,w)=>{if(has(name))face.setValue(name,clip(w))}
 const move=(name,x,y,z)=>{const b=bone(name);if(b)b.rotation.set(x*sign,y,z*sign,'YXZ')}
 const arms=[1,-1].map(side=>{
  const prefix=side>0?'left':'right'
  const upper=bone(prefix+'UpperArm'),lower=bone(prefix+'LowerArm'),hand=bone(prefix+'Hand')
  const axis=V(side*sign,0,0)
  const vec=([x,y,z])=>V(x*side*sign,y,z*sign).normalize()
  // Interpolate the arm direction through the space in front of the torso.
  // Interpolating only the rotations sends the wrist through a sideways T-pose.
  const turn=(q,target,w,orientTo=null)=>{
   if(w<=0)return
   const aim=vec(target)
   const dir=axis.clone().applyQuaternion(q).lerp(aim,clip(w)).normalize()
   q.slerp(orientTo||Q().setFromUnitVectors(axis,aim),clip(w))
   q.premultiply(Q().setFromUnitVectors(axis.clone().applyQuaternion(q),dir))
  }
  function orient(fingers,palm){
   const x=vec(fingers).multiplyScalar(side*sign),z=x.clone().cross(vec(palm).negate()).normalize()
   return Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x,z.clone().cross(x),z))
  }
  return (t,wave,ponder,cheer,talk,present,breath,tilt)=>{
   const sway=sin(1.7*t+side)
   const qa=Q().setFromUnitVectors(axis,vec([.31+.023*sway,-1,-.04+.04*breath]))
   const qb=Q().setFromUnitVectors(axis,vec([.05+.035*sway,-1,.3+.08*sway]))
   const qh=qb.clone()
   let curl=.26,spread=0
   function pose(u,l,f,palm,w,c=0){
    if(w<=0)return
    turn(qa,u,w); turn(qb,l,w)
    turn(qh,f,w,orient(f,palm))
    curl+=(c-curl)*w;spread=max(spread,w*(1-c))
   }
   const beat=sin(t*3.7+side)*.12+talk*.13
   if(side<0){
    pose([.28,-1,.17],[-.22,.41+beat,1],[.41,.2+beat,1],[.1,1,-.32],present,.15)
    pose([.31,-1,.12],[-.04,-.9,.45],[-.05,-1,.27],[-1,.1,-.15],ponder*.34,.24)
   }else{
    pose([.28,-1,.08],[-.18,-.34+beat,.9],[-.12,-.55,1],[-1,.3,0],talk*.54,.3)
    pose([.21,-1,.39],[-.44,1,.38],[-.27,1,-.47],[-1,-.1,-.3],ponder,.29)
   }
   pose([.34,-1,.17],[-.12,.94,.65],[.05,1,.14],[-1,0,-.26],cheer,1.14)
   if(side>0){
    const sw=sin(tilt*7.7)*wave
    const arc=4*wave*(1-wave)
    pose([.32-.22*arc,-1,.27],[-.04+.12*sw-.14*arc,.92,.50],[.03+.34*sin(tilt*7.7-.58)*wave-.12*arc,1,.13+.3*arc],[0,-.1,1],wave)
   }
   upper.quaternion.copy(qa)
   lower.quaternion.copy(qa.invert().multiply(qb))
   hand.quaternion.copy(qb.invert().multiply(qh))
   const names=['Index','Middle','Ring','Little']
   for(let j=0;j<4;j++){
    const f=prefix+names[j]
    const bend=curl*(.83+j*.11)
    const b=bone(f+'Proximal')
    if(b)b.rotation.set(0,side*(j-1.35)*(.025+spread*.075),-side*sign*bend)
    for(const segment of ['Intermediate','Distal']){
     const b=bone(f+segment)
     if(b)b.rotation.z=-side*sign*bend*(segment==='Intermediate'?1.3:.66)
    }
   }
  }
 })
 let t=0,act='wave',beg=.45,next=9,blink=2.3,breathe=0,wait=0,chat=0,accent=0
 let lastAuto=-1,glance=0,beat=0
 const mouth=vowels.map(()=>0)
 const bones=Object.keys(vrm.humanoid.humanBones).map(bone).filter(Boolean)
 const previous=bones.map(b=>b.quaternion.clone())
 let fresh=true
 const emotions=expressiveFace(vrm,clip)
 const controller=live={
 cue:emotions.cue,applyFace:emotions.apply,
 play(name){if(duration[name]){act=name;beg=t;next=t+8+Math.random()*6}},
 dispose(){if(live===controller)live=null},
 tick(dt){
  t+=dt
  const damp=(a,b,k)=>a+(b-a)*(1-exp(-k*dt))
  const audio=voice?.at(voice.ctx.currentTime-voice.start)||[0,0,0,0,0]
  const energy=audio.reduce((s,x)=>s+x,0)
  const target=min(1,energy*opts.amount)
  let weight=0
  vowels.forEach((v,i)=>{
   let want=energy>0?audio[i]*target/energy:0
   if(!has(v))want=0
   mouth[i]=damp(mouth[i],want,want>mouth[i]?46:30)
   weight+=mouth[i]
  })
  vowels.forEach((v,i)=>set(v,i===0?(mouth[0]+max(0,target-weight)*.85)/max(1,weight):mouth[i]/max(1,weight)))
  if(!has('aa')&&bone('jaw'))bone('jaw').rotation.x=sign*.23*target
  chat=damp(chat,voice?1:0,5)
  accent=damp(accent,target,10)
  wait=damp(wait,thinking?1:0,4)
  const level=opts.motion
  breathe=sin(1.81*t)+.21*sin(3.62*t-.4)
  if(t>next&&!voice&&!thinking){
   const choices=['listen','nod','wink','think']
   lastAuto=(lastAuto+1+Math.floor(Math.random()*3))%4
   controller.play(choices[lastAuto]);next=t+12+Math.random()*10
  }
  if(t>blink+.25)blink=t+2.25+Math.random()*2.75
  const age=t-beg
  function env(key,up=.4,down=.5){
   if(act!==key)return 0
   return ramp(age,0,up)*ramp(duration[key]-age,0,down)
  }
  const wave=env('wave',.65,.68),yes=env('nod'),no=env('shake'),question=env('listen')
  const cheer=env('cheer',.55,.6),wink=env('wink'),ponder=max(wait,env('think',.74,.65))
  
  const present=max(env('explain',.54,.6),chat*ramp(sin(t*1.65),-.6,.45))*(1-cheer)*(1-ponder)
  const pitch=sin(age*7.15-.9)*yes*.157+.065*yes+.06*question-.09*ponder+.067*wink
  const turn=.24*sin(age*6.66)*no+.14*ponder+.045*sin(t*1.1)+.07*sin(t*.64)*chat
  const roll=.17*question-.12*wave+.14*ponder+.18*wink+.036*sin(t*.94)
  const bounce=cheer*sin(age*9.1)
  const bias=.035*sin(.82*t)+.016*sin(.41*t)+.035*present-.024*wave
  const nod=chat*(.053*sin(t*4.55)+.05*accent)
  move('spine',level*(.011*breathe+.059*question+.027*bounce),level*(.034*sin(.87*t)+.046*wave),level*bias)
  move('chest',level*(-.023*breathe+.036*ponder+.035*nod),level*(-.05*present+.043*sin(.7*t+.9)),level*(-.44*bias+.025*wave))
  move('neck',.26*pitch,.28*turn,.28*roll)
  move('head',.74*pitch+level*(nod+.025*sin(2.07*t)+.051*bounce),.72*turn,.72*roll+.027*sin(1.41*t))
  glance=damp(glance,sin(1.05*t)>.91?.095:cos(.69*t)>.935?-.078:0,13)
  for(const [side,name] of [[1,'left'],[-1,'right']]){
   move(name+'Shoulder',0,0,side*(.033*breathe+.073*cheer+.029*accent+(side===1?.095*wave:0)))
   const eye=bone(name+'Eye')
   if(eye)eye.rotation.set(sign*(-.13*ponder+.025*sin(t*1.47)),glance-.35*turn,0)
  }
  for(const arm of arms)arm(t,wave,ponder,cheer,chat,present,breathe,age)
  const closed=ramp(t-blink,-.085,.012)*ramp(t-blink,.152,.025)
  emotions.tick(dt,{wait,chat,accent,closed,question,cheer,wave,wink,ponder,age,voice})
  for(let i=0;i<bones.length;i++){
   const q=bones[i].quaternion
   if(!fresh)q.copy(previous[i].slerp(q,1-exp(-dt*17)))
   else previous[i].copy(q)
  }
  fresh=false
 }
 }
 return controller
}