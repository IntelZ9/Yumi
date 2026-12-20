const $=id=>document.getElementById(id),run=bridge.run
let config,dispose,ctx,player,events=[],canvas=document.querySelector('canvas')
let requestId=0
const paths={
 sound:'M3 9h4l5-4v14l-5-4H3z M16 8q4 4 0 8 M19 5q7 7 0 14',
 menu:'M4 6h16M4 12h11M4 18h16',
 users:'M14 20v-1a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v1 M12 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M16 4a3.5 3.5 0 0 1 0 7 M17 14q5 1 5 6',
 chat:'M21 11.5a9 9 0 0 1-12.5 8.3L3 21l1.3-5A9 9 0 1 1 21 11.5Z M8 10h8M8 14h5',
 cube:'M12 2 3 7v10l9 5 9-5V7z M3 7l9 5 9-5M12 12v10',
 camera:'M3 7h4l2-3h6l2 3h4q1 0 1 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 1-2Z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 history:'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l3 2',
 settings:'M9 3l.7-1h4.6l.6 2 2.2 1.3 2.4-.3 2.2 3.8-1.6 2V13l1.6 2.2-2.2 3.8-2.4-.3-2.2 1.3-.6 2H9.7L9 20l-2-1.3-2.5.3-2.2-3.8L4 13v-2L2.3 8.8 4.5 5l2.4.3L9 4z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
 pin:'M14 3l7 7-3 1-4 4v4l-9-9h4l4-4z M9 15l-6 6',
 cc:'M5 5h14q3 0 3 3v8q0 3-3 3H5q-3 0-3-3V8q0-3 3-3 M10 10a2.8 2.8 0 1 0 0 4 M18 10a2.8 2.8 0 1 0 0 4',
 eye:'M2 12Q12-3 22 12 12 27 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 11v1a7 7 0 0 0 14 0v-1M12 19v3',
 up:'M12 20V4m-7 7 7-7 7 7',close:'M5 5l14 14M19 5 5 19',plus:'M4 12h16M12 4v16',
 chevron:'M6 9l6 6 6-6',focus:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6 M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0'}
for(let b of document.querySelectorAll('[data-icon]')){
 b.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[b.dataset.icon]+'"/></svg>')
 if(b.title)b.setAttribute('aria-label',b.title)
}
for(let [n,v] of [5,10,16,9,20,13,7,14,9,5].entries()){
 let i=document.createElement('i');i.style.height=v+'px';i.style.animationDelay=-n*.126+'s';$('waveform').append(i)
}
let opened='',captions=localStorage.getItem('yumi.captions')!=='off',timer,frameNo=0,calling=false,busy=false,listening=false,session=0,speechRun=0
function note(t){clearTimeout(timer);$('note').textContent=t;if(t)timer=setTimeout(()=>$('note').textContent='',6500)}
// Reveal short lines. Audio cues follow the energy of the decoded voice.
let fullCaption='',captionRun=0,liveText='',liveCount=0,liveTimer=0,liveDone=false
function ccState(){
 $('subtitle').hidden=!captions
 $('cc').classList.toggle('on',captions)
 $('cc').setAttribute('aria-pressed',String(captions))
}
function resetCaption(){
 clearTimeout(liveTimer);liveTimer=0;liveText='';liveCount=0;liveDone=false
 return ++captionRun
}
function caption(text){resetCaption();fullCaption=text;$('subtitle').textContent=text;ccState()}
function words(text){return text.trim().split(/\s+/).filter(Boolean).flatMap(w=>w.match(/.{1,40}/gu)||[])}
function showLine(list,n){
 let line=''
 for(let i=n-1;i>=0;i--){
  if(line&&line.length+list[i].length>56)break
  line=list[i]+(line?' '+line:'')

 }
 $('subtitle').textContent=line
 $('subtitle').title='Read full reply in History'
 ccState()
}
function pace(word){
 return (105+Math.min(11,word.length)*17+(/[.!?]$/.test(word)?200:/[,;:]$/.test(word)?92:0))*100/+$('speed').value
}
function fillLive(text,done=false){
 liveText=text;liveDone=done
 if(done)fullCaption=text
 if(liveTimer)return
 const token=captionRun
 function step(){
  liveTimer=0
  if(token!==captionRun)return
  const list=words(liveText)
  const ready=list.length-(!liveDone&&!/\s$/.test(liveText)?1:0)
  if(liveCount>=ready)return
  showLine(list,++liveCount)
  liveTimer=setTimeout(step,pace(list[liveCount-1]))
 }
 step()
}
let partial=''
bridge.delta?.(chunk=>{
 if(!busy||typeof chunk!=='string')return
 partial+=chunk;fillLive(partial)
})
function spokenCaption(text,buffer,source){
 const token=resetCaption()
 fullCaption=text
 const list=words(text.slice(0,600))
 if(!list.length)return
 const voice=buffer.getChannelData(0),hop=Math.max(1,Math.floor(buffer.sampleRate*.02))
 const intensity=[],cumulative=[]
 for(let i=0;i<voice.length;i+=hop){
  let s=0
  for(let j=i;j<Math.min(voice.length,i+hop);j++)s+=voice[j]*voice[j]
  intensity.push(Math.sqrt(s/hop))
 }
 const sorted=[...intensity].sort((a,b)=>a-b),norm=sorted[Math.floor(sorted.length*.8)]||.01
 let total=0,time=0
 for(const x of intensity){total+=.045+Math.min(1,Math.sqrt(x/norm));cumulative.push(total)}
 const weights=list.map(w=>1+Math.min(w.length,12)*.29+(/[.!?,]$/.test(w)?.65:0)),sum=weights.reduce((a,b)=>a+b,0)
 let cursor=0
 const cues=weights.map(w=>{
  while(cursor<cumulative.length-1&&cumulative[cursor]<time*total/sum)cursor++
  time+=w
  return cursor*hop/buffer.sampleRate
 })
 let index=0
 const start=ctx.currentTime+.035
 function advance(){
  if(token!==captionRun)return
  const before=index
  while(index<cues.length&&cues[index]<=ctx.currentTime-start+.05)index++
  if(index!==before)showLine(list,index)
  if(index<list.length)liveTimer=setTimeout(advance,22)
  else liveTimer=0
 }
 source.addEventListener('ended',()=>{
  if(token!==captionRun)return
  clearTimeout(liveTimer);liveTimer=0
  showLine(list,list.length)
  if(text.length>600)fillLive(text.slice(600),true)
 })
 advance()
}
function tab(id='home'){
 if(small&&id!=='home')return windowMode('desktop').then(()=>tab(id))
 if(id!=='home'&&(calling||listening))endCall()
 if(opened==='sound')sound.cancel();if(id==='sound')sound.refresh();opened=id==='home'?'':id
 $('stage').inert=!!opened;$('rail').classList.remove('wide');$('quick').hidden=true
 $('panel').hidden=$('backdrop').hidden=!opened
 for(let el of document.querySelectorAll('section'))el.hidden=el.id!==opened
 for(let b of document.querySelectorAll('nav [data-open],#home'))b.classList.toggle('selected',opened?b.dataset.open===opened:b.id==='home')
 if(opened==='peers'){unread.delete(selectedIP);updateFriends();inbox()}
 if(opened==='chat'||opened==='peers'){const l=$(opened==='chat'?'history':'inbox');l.scrollTop=l.scrollHeight}
 if(!opened&&!listening&&!document.body.classList.contains('focus'))$('prompt').focus({preventScroll:true});else if(opened)$('close').focus({preventScroll:true})
 note('')
}
function connected(good=false){
 $('linkText').textContent=good?'Connected':config?.model&&config?.url?'AI configured':'Set up AI'
 $('connection').classList.toggle('good',good)
}
function resizeInput(){
 const p=$('prompt');p.style.height='auto';p.style.height=Math.min(100,p.scrollHeight)+'px'
 $('compose').classList.toggle('filled',!!p.value.trim())
}
function cameraView(n){
 if(canvas.hidden){tab('avatar');return}
 frameNo=n;window.reframe?.(n);tab()
}
for(let b of document.querySelectorAll('[data-open]'))b.onclick=()=>tab(opened===b.dataset.open?'home':b.dataset.open)
for(let b of document.querySelectorAll('[data-frame]'))b.onclick=()=>cameraView(+b.dataset.frame)
$('menu').onclick=()=>{if(opened)tab();$('rail').classList.toggle('wide')}
$('home').onclick=$('close').onclick=$('backdrop').onclick=()=>tab()
$('last').onclick=$('subtitle').onclick=()=>tab('chat')
$('plus').onclick=()=>{$('quick').hidden=!$('quick').hidden}
$('camera').onclick=()=>cameraView((frameNo+1)%3)
$('reset').onclick=()=>cameraView(0)
$('prompt').oninput=resizeInput
$('cc').onclick=()=>{captions=!captions;localStorage.setItem('yumi.captions',captions?'on':'off');ccState()}
$('focus').onclick=()=>{if(calling||listening)endCall();tab();document.body.classList.toggle('focus');$('focus').focus()}
$('inputName').onclick=()=>tab('sound')
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#quick,#plus'))$('quick').hidden=true;if(!e.target.closest('nav'))$('rail').classList.remove('wide')})
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(listening||calling)endCall();else {tab();document.body.classList.remove('focus')}}})
for(let name of ['Wave','Nod','Shake head','Think','Listen','Explain','Cheer','Wink']){
 const value=name.toLowerCase().split(' ')[0],btn=document.createElement('button')
 $('gesture').add(new Option(name,value));btn.textContent=name;btn.onclick=()=>{tab();yumiMotion.play(value)}
 $('gestures').append(btn)
}
function mood(text){$('mood').textContent=text||'Here with you'}
function talking(on){
 $('stopwrap').hidden=!on;document.body.classList.toggle('speaking',on)
 mood(on?'Speaking':null)
}
function silence(){if(document.body.classList.contains('speaking'))resetCaption();requestId++;player?.stop();talking(false)}
$('stop').onclick=()=>{if(calling)endCall();else silence()}
function endCall(){
 session++;$('mic').title='Dictate a message';sound.cancel();calling=false;listening=false;run('cancelListen').catch(()=>{})
 $('call').textContent='Start call';$('call').classList.remove('on');$('mic').classList.remove('recording')
 $('callhint').textContent='Hands-free voice call';$('mic').disabled=false
 silence()
}
async function listen(loop=false){
 if(listening||busy)return
 const token=++session;listening=true;$('mic').title='Click to finish · Esc to cancel'
 $('mic').classList.add('recording');$('callhint').textContent='Listening · Esc to stop';mood('Listening');yumiMotion.play('listen')
 try{
  const pcm=await sound.capture(()=>{$('callhint').textContent='Hearing audio… pause to finish';mood('Listening')})
  if(token!==session)return
  if(pcm){$('callhint').textContent='Transcribing…';mood('Transcribing')}
  const result=pcm?await run('listen',pcm):''
  if(token!==session||document.hidden&&!window.motionCheck)return
  if(!result){endCall();note(sound.unclear);return}
  if(loop&&$('prompt').value.trim()){endCall();return note('Call ended. Your draft is still here.')}
  if(loop){listening=false;$('prompt').value=result;resizeInput();$('ask').click()}
  else {$('prompt').value=[$('prompt').value,result].filter(Boolean).join(' ');resizeInput();$('prompt').focus()}
 }catch(e){if(token===session){endCall();note(e.message.split('Error: ').pop())}}
 finally{if(token===session){listening=false;$('mic').title='Dictate a message';$('mic').classList.remove('recording');$('callhint').textContent=calling?'Call in progress':'Hands-free voice call';if(!busy)mood()}}
}
$('mic').onclick=()=>{wakeOff();if(listening)return sound.finish();if(busy)return;silence();listen()}
$('call').onclick=()=>{wakeOff();
 if(calling||listening)return endCall()
 if(busy||$('prompt').value.trim())return note('Finish your message before starting a call.')
 if(!config?.url||!config.model){tab('settings');return note('Set up your AI connection first.')}
 if(!config.hasFish&&!(config.tts==='local'&&config.reference)){tab('settings');return note('Set up a voice provider for calls.')}
 if(!confirm('Start a hands-free call? Whisper transcribes your selected microphone locally in English. Each recognized phrase is sent to your configured chat provider. Replies use your saved voice provider. Press Esc to end.'))return
 silence();calling=true;$('call').textContent='End call';$('call').classList.add('on');$('mic').disabled=true;listen(true)
}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(calling||listening))endCall()})
async function speak(text,preview=false,subtitle=false,mail=false){
 const id=++requestId;window.yumiMotion.react(text)
 if(!config.auto&&!preview&&!calling&&!mail){
  if(subtitle)fillLive(text,true)
  return
 }
 if(subtitle&&!partial)caption('…')
 try{
  const bus=await sound.route()
  if(id!==requestId)return
  const buffer=await ctx.decodeAudioData(await run('speak',text.slice(0,600)))
  if(id!==requestId)return
  player?.stop();player=ctx.createBufferSource();player.buffer=buffer
  player.connect(bus)
  window.yumiMotion.startAudio(buffer,player,ctx);talking(true)
  if(subtitle)spokenCaption(text,buffer,player)
  player.addEventListener('ended',()=>{if(id===requestId){talking(false);if(calling)setTimeout(()=>{if(calling&&id===requestId&&!busy)listen(true)},400)}})
  if(preview)note('Voice preview playing.')
 }catch(e){if(id===requestId){
  if(calling)endCall()
  if(subtitle){resetCaption();fillLive(text,true)}
  note('Voice unavailable. '+e.message.split('Error: ').pop())
 }}
}
click('testVoice',async()=>{note('Testing saved voice settings...');await speak('Hi, I am Yumi.',true)})
click('ask',async()=>{
 const a=$('prompt').value.trim();if(!a||busy)return
 wakeOff()
 if(document.body.classList.contains('focus'))return
 if(calling&&listening)return note('End the call before typing a new message.')
 const request=directRequest(a);if(request)return handleDirect(request)
 if(listening&&!calling)endCall()
 silence();busy=true;mood('Thinking…');window.yumiMotion.think(true)
 $('clear').disabled=true;$('prompt').value='';resizeInput();bubble('history',a,true);$('lastline').textContent=a;caption('…');note('')
 try{
  partial=''
  let result=await run('assist',a)
  if(!result){
   if(!config?.url||!config.model)throw Error('Enter your endpoint and model in Settings first.')
   result=await run('chat',{text:a,stream:!config.auto&&!calling})
   connected(true)
  }
  config.history=result.history;historyView()
  showStatus(result.results||result.observations)
  let reply=config.history.at(-1).content
  if(result.proposal){
   preview(result.proposal)
   reply+=' Say “confirm” or “cancel”.'
  }
  mood();speak(reply,false,true)
 }catch(e){if(calling)endCall();connected();mood();caption('');historyView();if(!$('prompt').value)$('prompt').value=a;resizeInput();throw e}
 finally{busy=false;window.yumiMotion.think(false);$('clear').disabled=false}
})

function click(id,fn){$(id).onclick=async()=>{try{$(id).disabled=true;await fn()}catch(e){note(e.message.split('Error: ').pop())}finally{$(id).disabled=false}}}
function bubble(id,text,mine=false){
 const el=document.createElement('div');el.className='bubble'+(mine?' mine':'');el.textContent=text;$(id).append(el);$(id).scrollTop=$(id).scrollHeight
}
function historyView(){
 $('history').replaceChildren()
 if(!config.history.length){bubble('history','Hey '+(config.name||'there')+'! I’m Yumi. ✦\nWhat are we playing tonight?')
 if(!config.model){let btn=document.createElement('button');btn.textContent='Connect your AI →';btn.onclick=()=>tab('settings');$('history').append(btn)}}
 for(let m of config.history)bubble('history',m.content,m.role==='user')
}
let selectedIP='',pendingMessage=null,previewTimer
const unread=new Map()
function make(tag,cls,text){
 const node=document.createElement(tag);node.className=cls
 if(text!=null)node.textContent=text
 return node
}
function friends(){return (config?.peers||[]).filter(p=>p.ip&&p.name)}
function addFriend(p={}){
 const row=make('div','row friendRow')
 for(const [key,label,hint] of [['name','Friend name','Name'],['ip','ZeroTier IPv4','IPv4 address']]){
  const field=make('label','',label),input=make('input',key)
  input.placeholder=hint;input.value=p[key]||'';input.autocomplete='off'
  field.append(input);row.append(field)
 }
 const remove=make('button','removeFriend','×')
 remove.title='Remove friend';remove.setAttribute('aria-label','Remove friend')
 remove.onclick=()=>row.remove()
 row.append(remove);$('friendRows').append(row)
 return row
}
$('addFriend').onclick=()=>addFriend().querySelector('input').focus()
function readFriends(){
 return Array.from($('friendRows').children,row=>({name:row.querySelector('.name').value.trim(),ip:row.querySelector('.ip').value.trim()})).filter(p=>p.name||p.ip)
}
function updateFriends(){
 const peers=friends(),list=$('friendList')
 if(!peers.some(p=>p.ip===selectedIP))selectedIP=peers[0]?.ip||''
 list.replaceChildren()
 for(const p of peers){
  const btn=make('button','friend'),count=unread.get(p.ip)||0
  btn.setAttribute('aria-pressed',String(selectedIP===p.ip))
  btn.append(make('span','initial',Array.from(p.name)[0].toUpperCase()),make('span','friendName',p.name))
  const seen=presenceMap.get(p.name)
  if(seen){const online=seen.state==='online';btn.classList.add(online?'reachable':'uncertain');btn.title=online?'Yumi replied within the last minute':'Not confirmed';btn.setAttribute('aria-label',p.name+' '+btn.title)}
  if(count)btn.append(make('span','unread',String(count)))
  btn.onclick=()=>{selectedIP=p.ip;unread.delete(p.ip);updateFriends();inbox()}
  list.append(btn)
 }
 document.querySelector('nav [data-open="peers"]').classList.toggle('hasMail',peers.some(p=>unread.get(p.ip)))
 const peer=peers.find(p=>p.ip===selectedIP)
 $('logTitle').textContent=peer?'Log · '+peer.name:'No friends yet'
 $('logTip').textContent=peer?'Try “Tell '+peer.name+' I’m online” in your conversation with Yumi.':'Add a friend in Settings → ZeroTier to get started.'
}
function inbox(){
 const box=$('inbox');box.replaceChildren()
 const peer=friends().find(p=>p.ip===selectedIP)
 if(!peer)return
 const logs=events.filter(e=>e.ip===selectedIP)
 if(!logs.length)box.append(make('small','emptyLog','No messages this session.'))
 for(const e of logs){
  const line=make('div','logLine')
  line.append(make('time','',e.time),make('strong',e.mine?'outgoing':'',e.mine?'You':peer.name),make('span','',e.text))
  box.append(line)
 }
 box.scrollTop=box.scrollHeight
}
function recordMessage(ip,text,mine){
 events.push({ip,text,mine,time:new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})})
 if(events.length>500)events.shift()
 if(!mine&&(opened!=='peers'||ip!==selectedIP))unread.set(ip,(unread.get(ip)||0)+1)
 if(opened==='peers'&&ip===selectedIP)inbox()
 updateFriends()
}
function incoming({name,message,ip}){
 if(!friends().some(p=>p.ip===ip))return
 recordMessage(ip,message,false)
 const area=$('mailOverlay'),card=make('article','mailCard')
 card.append(make('strong','',name),make('p','',message))
 area.append(card)
 while(area.children.length>2)area.firstChild.remove()
 setTimeout(()=>card.remove(),6500)
 if(config.readMail&&!passive&&!wake&&!calling&&!listening&&!busy&&!pendingMessage&&!document.body.classList.contains('speaking'))speak(name+' says, '+message,false,false,true)
}
bridge.receive(incoming)
let recentPeer=null
const presenceMap=new Map()
function showStatus(results){
 if(!results?.length)return
 const now=Date.now()
 recentPeer=results.length===1?{name:results[0].name,at:now}:null
 for(const result of results)presenceMap.set(result.name,{...result,at:now})
 updateFriends()
 setTimeout(()=>{for(const [name,item] of presenceMap)if(item.at===now)presenceMap.delete(name);updateFriends()},60000)
}
function addShortcut(item={}){
 const row=make('div','shortcut')
 for(const [key,title,placeholder] of [['name','Name','Movie night'],['description','When to use it','When I want to watch something'],['target','App or HTTPS link','https://… or browse below']]){
  const label=make('label','',title),input=make('input',key)
  input.value=item[key]||'';input.placeholder=placeholder
  input.maxLength=key==='name'?64:key==='description'?240:2048
  label.append(input);row.append(label)
 }
 const browse=make('button','','Browse apps'),remove=make('button','','Remove')
 browse.onclick=async()=>{
  try{
   const file=await run('pickApp')
   if(file){row.querySelector('.target').value=file.target;row.querySelector('.name').value||=file.name}
  }catch{note('Could not open the app picker.')}
 }
 remove.onclick=()=>row.remove()
 row.append(browse,remove);$('shortcuts').append(row)
 return row
}
function readShortcuts(){
 return Array.from($('shortcuts').children,row=>Object.fromEntries(['name','description','target'].map(key=>[key,row.querySelector('.'+key).value.trim()]))).filter(x=>x.name||x.target||x.description)
}
$('addShortcut').onclick=()=>addShortcut().querySelector('input').focus()
$('systemPrompt').oninput=()=>$('promptCount').textContent=$('systemPrompt').value.length+' / 8000'
$('resetPersona').onclick=()=>{$('systemPrompt').value=config.defaultPrompt||'';$('systemPrompt').oninput()}
function agentSettings(s){
 providerView(s)
 $('systemPrompt').value=s.systemPrompt||s.defaultPrompt||'';$('systemPrompt').oninput()
 $('agentMode').value=s.agentMode||'auto'
 $('allowApps').checked=!!s.allowApps
 $('shareRoster').checked=!!s.shareRoster
 $('presence').checked=s.presence!==false
 $('shortcuts').replaceChildren();(s.shortcuts||[]).forEach(addShortcut)
 presenceMap.clear();recentPeer=null
 if(pendingMessage?.kind==='shortcut')preview(null)
}

function preview(value){
 clearTimeout(previewTimer)
 if(value)previewTimer=setTimeout(()=>{preview(null);caption('Preview expired. Nothing was run.')},90000)
 pendingMessage=value
 $('preview').hidden=!value
 const opening=value?.kind==='shortcut',task=value?.kind==='task'
 $('confirmDM').textContent=task?'Review':opening?'Open':'Send'
 $('previewTo').textContent=task?'Desktop task':value?(opening?'Open ':'To ')+value.name:''
 $('previewBody').textContent=(opening?value.target:value?.message)||''
}
function directRequest(text){
 if(pendingMessage){
  if(/^(?:yes|confirm|go ahead|review)[.!?\s]*$/i.test(text)||(pendingMessage.kind==='shortcut'?/^(?:yes,? )?open(?: it)?[.!?\s]*$/i:/^(?:yes,? )?send(?: it)?[.!?\s]*$/i).test(text))return {confirmed:pendingMessage}
  if(/^(?:cancel(?: it)?|no|never mind|nevermind|don’t send it|don't send it)[.!?\s]*$/i.test(text))return {cancel:true}
  preview(null)
 }
 if(recentPeer&&Date.now()-recentPeer.at<120000&&friends().some(p=>p.name===recentPeer.name))
  text=text.replace(/^(tell|message|ask|text|dm) (him|her|them)\b/i,(_,verb)=>verb+' '+recentPeer.name)
 return friendIntent(text,friends())
}
async function handleDirect(request){
 if(request.error){if(calling)endCall();caption(request.error);note(request.error);return}
 if(listening)endCall()
 silence();busy=true;partial='';$('prompt').value='';resizeInput();note('')
 let reply
 try{
  if(request.cancel){preview(null);reply='Cancelled.'}
  else if(request.confirmed?.kind==='task'){
   const goal=request.confirmed.message;preview(null)
   if(calling)endCall()
   if(small)await windowMode('desktop')
   if(taskRunning)return note('Finish the current task first.')
   $('taskGoal').value=goal;tab('tasks');await windowsList();return
  }
  else if(request.confirmed?.kind==='shortcut'){
   preview(null)
   try{const result=await run('launch',request.confirmed.id);config.history=result.history;historyView();reply=result.reply}
   catch{reply='Could not open that shortcut. Check the target or ask again.'}
  }
  else if(request.confirmed){
   const {ip,name,message}=request.confirmed
   preview(null)
   try{
    await run('send',{ip,name,message})
    recordMessage(ip,message,true)
    reply='Delivered to '+name+'.'
   }catch(e){
    if(calling)endCall()
    reply='Delivery unconfirmed. Check both ZeroTier settings before retrying.'
    if(!$('prompt').value){$('prompt').value='Tell '+name+': '+message;resizeInput()}
   }
  }else{
   preview(request);reply='Send this to '+request.name+'? Say “send it” or “cancel”.'
  }
  $('lastline').textContent=reply;caption(reply);mood()
  if(calling||config.auto)await speak(reply)
 }finally{busy=false}
}
function decide(text){
 if(!pendingMessage||busy)return
 if(listening)endCall()
 const draft=$('prompt').value
 handleDirect(directRequest(text)).catch(e=>note(e.message))
 if(draft){$('prompt').value=draft;resizeInput()}
}
$('confirmDM').onclick=()=>decide('confirm')
$('cancelDM').onclick=()=>decide('cancel')

function render(s){
 config=s;agentSettings(s);connected();$('welcome').hidden=!!s.name
 for(let k of ['name','model','url','voice','reference','transcript','tts'])$(k).value=s[k]||(k==='tts'?'fish':'')
 $('auto').checked=!!s.auto;$('readMail').checked=!!s.readMail
 for(let k of ['key','fish']){$(k).value='';$(k).placeholder=(k==='key'?s.hasKey:s.hasFish)?'Saved ••••••':'Optional';$(k+'Clear').checked=false}
 $('ip').replaceChildren(new Option('Off',''),...s.ips.map(x=>new Option(x,x)));$('ip').value=s.ip||''
 $('status').textContent=s.status+ (s.ip?'  ·  '+s.ip:'')
 $('friendRows').replaceChildren();s.peers.filter(p=>p.name||p.ip).forEach(addFriend)
 if(pendingMessage&&!friends().some(p=>p.ip===pendingMessage.ip&&p.name===pendingMessage.name))preview(null)
 events=events.filter(e=>friends().some(p=>p.ip===e.ip))
 for(const ip of unread.keys())if(!friends().some(p=>p.ip===ip))unread.delete(ip)
 updateFriends();inbox();historyView()

}
click('save',async()=>{
 let a={visionUrl:$('visionUrl').value.trim(),visionModel:$('visionModel').value.trim(),visionSecret:$('visionSecret').value.trim(),forgetVision:$('forgetVision').checked,allowApps:$('allowApps').checked,systemPrompt:$('systemPrompt').value.trim(),agentMode:$('agentMode').value,shortcuts:readShortcuts(),shareRoster:$('shareRoster').checked,presence:$('presence').checked,auto:$('auto').checked,readMail:$('readMail').checked,keyClear:$('keyClear').checked,fishClear:$('fishClear').checked,peers:readFriends()}
 for(let k of ['name','model','url','voice','reference','transcript','tts','key','fish','ip'])a[k]=$(k).value.trim()
 if(!a.name)return note('Enter your name.')
 const first=!config.name;render(await run('settings',a));if(first){caption('Hey '+a.name+'!');tab()}note('Saved on this PC. '+config.status)
})
click('clear',async()=>{if(confirm('Delete this PC’s chat history?')){config.history=await run('clear');historyView();caption('');$('lastline').textContent=''}})
$('prompt').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('ask').click()}}
click('pin',async()=>{const on=await run('pin');$('pin').classList.toggle('on',on);note(on?'Window pinned':'Window unpinned')})
async function avatar(show){
 $('avatar-credit').textContent='';dispose?.();dispose=null;$('gesture').hidden=true;$('animations').hidden=true;$('cameraTools').hidden=true;$('modelHint').hidden=false;canvas.hidden=true;$('art').hidden=false;$('portrait').hidden=!show;$('mode').textContent='CHARACTER ART'
 if(show){note('Loading avatar…');dispose=await window.attach(canvas,await run('avatar'));if(small)window.reframe?.(1);$('gesture').hidden=false;$('animations').hidden=false;$('cameraTools').hidden=false;$('modelHint').hidden=true;frameNo=0;canvas.hidden=false;$('art').hidden=true;$('mode').textContent='3D  /  DRAG TO ORBIT';note('')}
}
for(let k of ['amount','motion','face']){
 const input=$(k)
 input.value=yumiMotion.get(k)
 const update=()=>{$(k+'Value').textContent=Math.round(+input.value*100)+'%'}
 update();input.oninput=()=>{yumiMotion.set(k,input.value);update()}
}
$('gesture').onchange=()=>{yumiMotion.play($('gesture').value);$('gesture').selectedIndex=0}
click('pick',async()=>avatar(await run('pick')))
click('portrait',async()=>{await run('portrait');await avatar(false)})
for(const name of ['Smile','Laugh','Curious','Surprise','Concern','Tease','Annoyed']){
  const b=document.createElement('button');b.textContent=name;b.onclick=()=>{tab();yumiMotion.emote(name)}
  $('expressions').append(b)
 }
let taskApproval=null,taskRunning=false
const desk=(op,data)=>run('desktop',{op,data})
function providerView(s){
 $('visionUrl').value=s.visionUrl||'';$('visionModel').value=s.visionModel||''
 $('visionSecret').value='';$('visionSecret').placeholder=s.hasVision?'Saved on this PC':'Optional'
 $('forgetVision').checked=false
 $('agentInfo').textContent=s.visionUrl&&s.visionModel?s.visionModel+' · '+new URL(s.visionUrl).host:'Set up your custom agent provider first.'
}
async function windowsList(id){
 const list=await desk('list')
 $('taskWindow').replaceChildren(new Option('Choose a window',''),...list.map(w=>new Option(w.title,w.id)))
 if(id)$('taskWindow').value=id
}
function taskState(e){
 taskApproval=e.id||null;taskRunning=e.state!=='end'
 for(const key of ['taskWindow','taskGoal','taskPolicy','taskMax','taskImage','openPage','refreshTasks'])$(key).disabled=taskRunning
 $('haltNow').hidden=!taskRunning;$('startTask').hidden=taskRunning;$('approveTask').hidden=!taskApproval;$('stopTask').hidden=!taskRunning
 document.body.classList.toggle('taskActive',taskRunning)
 const log=$('taskLog')
 log.append(make('article',e.state,[e.title,e.text,e.why].filter(Boolean).join('\n')))
 if(opened==='tasks')$('tasks').scrollTop=$('tasks').scrollHeight
 else if(taskApproval||!taskRunning)note(taskApproval?'Review the next step in Desktop tasks.':e.text)
}
bridge.onTask(taskState)
$('desktopTasks').onclick=()=>{
 if(opened==='tasks')return tab()
 tab('tasks')
 if(!taskRunning)windowsList().catch(e=>note(e.message))
}
$('agentSetup').addEventListener('click',()=>{$('visionBox').open=true;$('visionBox').scrollIntoView();$('visionUrl').focus()})
click('refreshTasks',()=>windowsList())
click('openPage',async()=>{const id=await desk('browser',$('pageAddress').value.trim());await windowsList(id)})
click('startTask',async()=>{
 const id=$('taskWindow').value,goal=$('taskGoal').value.trim(),image=$('taskImage').checked
 if(!config?.visionUrl||!config.visionModel)return note('Set up the desktop agent provider first.')
 if(!id||!goal)return note('Choose a window and describe your task.')
 const title=$('taskWindow').selectedOptions[0].text
 const provider=new URL(config.visionUrl).host
 if(!confirm('Share “'+title+'” with '+provider+' for this task?\n\nThis sends your task, window title, visible text and control labels'+(image?' and screenshots of this window.':' without screenshots.')+'\n\nAvoid private data. Stop from the task panel or tray.'))return
 $('taskLog').replaceChildren()
 await desk('start',{id,goal,image,max:$('taskMax').value,mode:$('taskPolicy').value})
})
click('approveTask',async()=>{
 const id=taskApproval;if(!id)return
 $('approveTask').hidden=true
 await desk('approve',id)
})
$('haltNow').onclick=$('stopTask').onclick=()=>desk('stop')

let small=false,passive=false,bubbleTimeout,wake=false,wakeGeneration=0
function compactState(state){
 const changed=small!==state.mini
 if(state.stopKey===false)$('shareNotice').textContent='Starting shares your task, visible text and control labels with your agent provider. Stop hotkey unavailable. Use Stop task or the tray menu.'
 small=state.mini;passive=state.pass
 document.body.classList.toggle('mini',small);document.body.classList.toggle('pass',passive)
 if(changed){
  document.body.classList.remove('focus','talkBar')
  if(opened)tab()
  window.reframe?.(small?1:frameNo)
 }
 if(!small||passive){wakeOff();if(passive&&(calling||listening))endCall()}
 if(passive)document.activeElement?.blur()
}
bridge.onMode(compactState)
bridge.onSuspend(()=>{wakeOff();endCall()})
const windowMode=async op=>compactState(await run('windowMode',op))
$('smallMode').onclick=()=>windowMode('mini')
$('miniFull').onclick=()=>windowMode('desktop')
$('miniHide').onclick=()=>windowMode('hide')
$('miniPass').onclick=()=>windowMode('pass')
$('miniSize').onclick=()=>windowMode('size')
$('grip').onpointerdown=e=>{e.preventDefault();$('grip').setPointerCapture(e.pointerId);run('windowMode','drag')}
$('grip').onlostpointercapture=()=>run('windowMode','drop')
function talkBar(){
 wakeOff()
 if(document.body.classList.toggle('talkBar'))$('prompt').focus()
 else $('prompt').blur()
}
$('miniTalk').onclick=$('miniSummon').onclick=talkBar
new MutationObserver(()=>{
 if(!small)return
 clearTimeout(bubbleTimeout);document.body.classList.add('fresh')
 bubbleTimeout=setTimeout(()=>document.body.classList.remove('fresh'),8000)
}).observe($('subtitle'),{childList:true,characterData:true,subtree:true})
function wakeOff(){
 if(!wake)return
 wake=false;wakeGeneration++;sound.cancel();run('cancelListen').catch(()=>{})
 $('wake').textContent='Wake';$('wake').classList.remove('armed')
}
$('wake').onclick=async()=>{
 if(wake)return wakeOff()
 if(!small||busy||listening||calling||pendingMessage||$('prompt').value.trim())return note('Finish the current conversation first.')
 if(!confirm('Listen locally for “Hey Yumi” until stopped or you leave companion mode? The microphone will stay active. Wake phrases are not sent to your chat provider.'))return
 wake=true;const token=++wakeGeneration
 $('wake').textContent='Mic on';$('wake').classList.add('armed')
 try{
  while(wake&&token===wakeGeneration){
   let pcm
   try{pcm=await sound.capture(()=>{})}catch(e){if(!/Mic signal too low/.test(e.message))throw e}
   if(!wake||token!==wakeGeneration)return
   if(!pcm)continue
   const words=await run('listen',pcm)
   if(!wake||token!==wakeGeneration)return
   if(/\b(?:hey|hi|hello)[,\s]+(?:yumi|yummy|yumiya|you me)\b/i.test(words)){
    wakeOff();document.body.classList.add('talkBar');caption("I'm here. What do you need?")
    $('prompt').focus();listen();return
   }
  }
 }catch(e){if(token===wakeGeneration){wakeOff();note('Wake listening stopped. Check microphone settings.')}}
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'){wakeOff();if(small)document.body.classList.remove('talkBar')}})
document.addEventListener('visibilitychange',()=>{if(document.hidden)wakeOff()})

tab('home')
const ready=run('state').then(s=>{render(s);caption(s.name?'Hey '+s.name+'!':'Hey, I’m Yumi!');$('lastline').textContent='Your conversation';if(!s.name){tab('settings');$('name').focus()}return avatar(s.avatar).catch(()=>note('Could not load model. Choose another VRM.'))})
window.check=async()=>{
 await ready;let img=new Image();await new Promise((ok,fail)=>{img.onload=ok;img.onerror=fail;img.src='yumi.webp'});
 await windowMode('mini');await new Promise(r=>setTimeout(r,200));if(innerWidth>600||!small||!document.body.classList.contains('mini'))throw Error('Mode switch failed')
 await windowMode('size');await windowMode('desktop');await new Promise(r=>setTimeout(r,250));if(innerWidth<640||small)throw Error('Desktop restore failed')
 const cleanProfile=config
 if(!$('systemPrompt').value||$('agentMode').value!=='auto')throw Error('assistant settings')
 $('systemPrompt').value='changed';$('resetPersona').click();if($('systemPrompt').value!==config.defaultPrompt)throw Error('persona reset')
 $('addShortcut').click();if(!$('shortcuts').firstChild)throw Error('shortcut editor')
 const check=(ok,msg)=>{if(!ok)throw Error(msg)}
 const a={name:'Alex',ip:'127.0.0.2'},b={name:'Jo',ip:'127.0.0.3'}
 render({...config,peers:[a,b]});tab('settings')
 $('addFriend').click();check($('friendRows').children.length===3,'add row')
 $('friendRows').lastChild.querySelector('button').click();check(readFriends().length===2,'remove row')
 tab();$('prompt').value='Tell Alex hello';await $('ask').onclick()
 check(!$('preview').hidden&&pendingMessage?.message==='hello','conversation preview')
 $('prompt').value='cancel';await $('ask').onclick();check(!pendingMessage,'cancel preview')
 $('prompt').value='Unfinished draft';const focus=document.activeElement
 incoming({...b,message:'hi there'})
 check(!opened&&$('panel').hidden&&$('prompt').value==='Unfinished draft'&&document.activeElement===focus&&$('mailOverlay').children.length===1,'quiet overlay')
 check(unread.get(b.ip)===1,'unread')
 tab('peers');check($('friendList').children.length===2&&!$('peers').querySelector('textarea,select'),'friend list')
 $('friendList').lastChild.click();check($('inbox').textContent.includes('hi there')&&!unread.has(b.ip),'read log')
 incoming({...a,message:'hi again'});check(selectedIP===b.ip&&opened==='peers','incoming did not change friend')
 render(cleanProfile);$('prompt').value='';$('mailOverlay').replaceChildren();
 let sizes={};for(let id of ['settings','peers','chat']){tab(id);sizes[id]=$(id).clientWidth}
 return {modeChecks:true,friendChecks:true,portrait:!$('art').hidden,clean:!config.hasVision&&!config.hasKey&&!config.hasFish&&!config.ip&&!config.name&&!config.history.length&&!config.peers.some(p=>p.ip||p.name),credit:document.getElementById("avatar-credit").textContent,mode:document.getElementById("mode").textContent,sizes,image:img.width,viewer:typeof window.attach,zeroTier:config.ips.length,chat:$('history').innerText.slice(0,50)}
}