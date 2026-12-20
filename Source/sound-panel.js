// Routing for Yumi only. Capture starts on an explicit listen or mic-test action.
const sound=(()=>{
 const media=navigator.mediaDevices, pref='yumi.sound.'
 const read=(k,f='')=>localStorage.getItem(pref+k)??f
 const write=(k,v)=>localStorage.setItem(pref+k,String(v))
 let selected={input:read('input'),output:read('output')},master,sourceCtx,job,listing=0
 const message=t=>$('soundInfo').textContent=t
 const defaults={input:'Default microphone',output:'Default speakers'}
 const label=(k,name)=>{if(k==='input'){$('deviceLabel').textContent=name;$('inputName').title=name+' · Sound manager'}}
 async function list(){
  const rev=++listing,devices=await media.enumerateDevices()
  if(rev!==listing)return
  let hidden=false
  for(const k of ['input','output']){
   const select=$(k+'Device'),items=devices.filter(x=>x.kind==='audio'+k)
   const fallback=items.find(x=>x.deviceId==='default')
   const options=[new Option(fallback?.label||defaults[k],'')]
   for(const d of items){
    if(!d.label||!d.deviceId){hidden=true;continue}
    if(d.deviceId!=='default')options.push(new Option(d.label,d.deviceId))
   }
   let pick=options.find(o=>o.value===selected[k])
   if(!pick){pick=new Option((read(k+'Name')||'Selected device')+' (unavailable)',selected[k]);options.push(pick)}
   select.replaceChildren(...options);select.value=pick.value
   label(k,selected[k]?pick.text:defaults[k])
  }
  $('identify').hidden=!hidden
  if(hidden)message('Windows may hide device names until you allow microphone access.')
  else message('Changes are saved on this PC and only affect Yumi.')
 }
 async function refresh(){try{await list()}catch{message('Device list unavailable. Check Windows audio permissions.')}}
 async function setOutput(id){
  if(!ctx)return
  if(typeof ctx.setSinkId==='function'){if(ctx.sinkId!==id)await ctx.setSinkId(id)}
  else if(id)throw Error('Output switching unavailable in this version of Electron.')
 }
 async function route(){
  if(!ctx||ctx.state==='closed'){
   ctx=new AudioContext()
   master=ctx.createGain();master.gain.value=+$('volume').value/100;master.connect(ctx.destination)
  }
  await ctx.resume()
  try{await setOutput(selected.output)}catch{throw Error('Select an available speaker in Sound manager.')}
  return master
 }
 for(const k of ['input','output']){
  $(k+'Device').onchange=async e=>{
   const el=e.currentTarget, id=el.value, name=el.selectedOptions[0].text
   try{
    if(k==='input')cancel()
    if(k==='output')await setOutput(id)
    selected[k]=id;write(k,id);write(k+'Name',name);label(k,id?name:defaults[k])
    message('Saved for future calls and previews.')
   }catch{el.value=selected[k];message('Could not switch devices. Try refreshing the list.')}
  }
 }
 $('refresh').onclick=refresh
 $('identify').onclick=async()=>{
  try{
   const stream=await media.getUserMedia({audio:true,video:false})
   try{await list()}finally{stream.getTracks().forEach(t=>t.stop())}
  }catch{message('Allow Yumi to use the microphone in Windows privacy settings.')}
 }
 for(const k of ['volume','speed']){
  const el=$(k);el.value=read(k,'100')
  const sync=()=>{$(k+'Value').textContent=el.value+'%'}
  el.oninput=()=>{write(k,el.value);sync();if(k==='volume'&&master)master.gain.setTargetAtTime(+el.value/100,ctx.currentTime,.015)}
  sync()
 }
 $('tone').onclick=async()=>{
  try{
   const bus=await route()
   for(let i=0;i<2;i++){
    const start=ctx.currentTime+.04+i*.2,node=ctx.createOscillator(),gain=ctx.createGain()
    node.frequency.value=i?660:440
    gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(.12,start+.025);gain.gain.exponentialRampToValueAtTime(.0001,start+.27)
    node.connect(gain);gain.connect(bus);node.start(start);node.stop(start+.28)
   }
   message(+$('volume').value?'Playing a two-note test.':'Volume is at zero.')
  }catch(e){message(e.message)}
 }
 function meter(rms){$('level').style.width=Math.min(100,Math.sqrt(rms)*260)+'%'}
 let trial=0,testing=false
 const quiet='Mic signal too low. Check the selected input and its volume in Sound manager.'
 const unclear='Audio received, but no clear English words came through. Try Test dictation in Sound manager.'
 function cancel(){
  trial++
  if(testing){testing=false;run('cancelListen').catch(()=>{});$('dictateTest').textContent='Test dictation'}
  job?.cancel()
 }
 function begin(test,onVoice){
  const current=job={ended:false}
  return new Promise((resolve,reject)=>{
   let stream,context,source,processor,timeout,peak=0,hot=0,started=false,last=0,count=0
   const frames=[],recent=[]
   function done(value,err){
    if(current.ended)return
    current.ended=true
    clearTimeout(timeout)
    if(job===current){job=null;meter(0);$('monitor').textContent='Test mic';$('monitor').classList.remove('on')}
    if(processor){processor.port.onmessage=null;processor.port.close();processor.disconnect()}
    source?.disconnect()
    stream?.getTracks().forEach(t=>t.stop())
    if(context&&context.state!=='closed')context.close().catch(()=>{})
    err?reject(err):resolve(value)
   }
   function finish(){
    if(current.ended)return
    if(!count)return done(null,Error('No audio frames arrived. Select another input in Sound manager.'))
    if(test)return done(peak)
    if(peak<.00028||frames.length<4)return done(null,Error(quiet))
    const pcm=new Int16Array(frames.length*512)
    let i=0
    for(const frame of frames)for(const x of frame)pcm[i++]=Math.round(Math.max(-1,Math.min(1,x))*32767)
    done(new Uint8Array(pcm.buffer))
   }
   current.cancel=()=>done(null)
   current.finish=finish
   async function connect(){
    const id=selected.input
    stream=await media.getUserMedia({video:false,audio:{...(id?{deviceId:{exact:id}}:{}),channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}})
    if(current.ended){stream.getTracks().forEach(t=>t.stop());return}
    const track=stream.getAudioTracks()[0]
    if(id&&track.getSettings().deviceId&&track.getSettings().deviceId!==id)throw Error('Selected microphone unavailable.')
    track.onended=()=>done(null,Error('Microphone disconnected.'))
    context=new AudioContext({sampleRate:16000})
    await Promise.all([context.resume(),context.audioWorklet.addModule('yumi-input.js')])
    if(current.ended)return
    source=context.createMediaStreamSource(stream)
    processor=new AudioWorkletNode(context,'yumi-input',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]})
    processor.onprocessorerror=()=>done(null,Error('The microphone processor stopped. Try again.'))
    processor.port.onmessage=({data})=>{
     if(current.ended)return
     count++
     let sum=0;for(const x of data)sum+=x*x
     const rms=Math.sqrt(sum/data.length)
     peak=Math.max(peak,rms)
     meter(rms)
     if(test){if(count>=219)finish();return}
     frames.push(data)
     // Use the recent quiet frames to estimate the noise floor. The full clip
     // reaches Whisper even when the automatic endpoint detector misses a phrase.
     recent.push(rms);if(recent.length>95)recent.shift()
     const floor=recent.length>=16?[...recent].sort((a,b)=>a-b)[Math.floor(recent.length*.15)]:0
     const gate=Math.max(.0007,Math.min(.018,2.4*floor),Math.min(.005,.035*peak))
     if(rms>gate){
      hot++;last=count
      if(hot>=3&&!started){started=true;onVoice?.()}
     }else hot=Math.max(0,hot-1)
     if((started&&count-last>=36)||(!started&&count>=313)||count>=750)finish()
    }
    source.connect(processor);processor.connect(context.destination)
    timeout=setTimeout(finish,test?7800:25500)
   }
   connect().catch(e=>done(null,Error(e.name==='NotAllowedError'?'Microphone permission denied.':context?'Could not start microphone processing. '+e.message:'Check your selected microphone in Sound manager.')))
  })
 }
 $('monitor').onclick=async()=>{
  if(job||testing){cancel();message('Mic test stopped.');return}
  cancel()
  $('monitor').textContent='Stop test';$('monitor').classList.add('on')
  message('Listening for 7 seconds. This test stays on your PC.')
  try{const peak=await begin(true);if(peak!==null)message(peak>.0007?'Signal detected. Try Test dictation to check speech recognition.':quiet)}
  catch(e){message(e.message)}
 }
 $('dictateTest').onclick=async()=>{
  if(testing){cancel();message('Dictation test stopped.');return}
  cancel()
  const id=trial
  testing=true
  $('dictateTest').textContent='Stop test'
  message('Speak a short English phrase and pause. This test stays on your PC.')
  try{
   const pcm=await begin(false,()=>message('Hearing audio… pause when you’re done.'))
   if(id!==trial||!pcm)return
   message('Transcribing locally…')
   const text=await run('listen',pcm)
   if(id===trial)message(text?'Heard “'+text+'”':unclear)
  }catch(e){if(id===trial)message(e.message.split('Error: ').pop())}
  finally{if(id===trial){testing=false;$('dictateTest').textContent='Test dictation'}}
 }

 media?.addEventListener('devicechange',refresh)
 window.addEventListener('pagehide',cancel)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()})
 label('input',selected.input?read('inputName')||defaults.input:defaults.input)
 return {refresh,route,cancel,unclear,finish:()=>job?.finish(),capture:onVoice=>{cancel();return begin(false,onVoice)}}
})()
