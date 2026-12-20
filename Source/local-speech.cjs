// English dictation on this PC. Input WAV and output text travel through pipes only.
const path=require('node:path')
const {spawn}=require('node:child_process')
const dir=path.join(process.resourcesPath&&__dirname.endsWith('app.asar')?process.resourcesPath:__dirname,'stt')
const cli=path.join(dir,'b5907','Release','whisper-cli.exe')
const model=path.join(dir,'ggml-base.en.bin')
const vad=path.join(dir,'ggml-silero-v6.2.0.bin')
let active=null
function stopListening(){
 const p=active
 if(p){active=null;p.kill()}
}
function wave(pcm){
 const src=Buffer.from(pcm)
 // Normalize quiet headsets based on voiced 20ms frames, ignoring single-sample clicks.
 const levels=[]
 for(let i=0;i<src.length;i+=640){
  let sum=0,n=0
  for(let j=i;j<Math.min(i+640,src.length);j+=2){const x=src.readInt16LE(j);sum+=x*x;n++}
  levels.push(Math.sqrt(sum/n))
 }
 levels.sort((a,b)=>b-a)
 const rms=levels[Math.min(4,levels.length-1)]
 if(rms<6)return null
 const gain=Math.max(1,Math.min(96,3000/rms))
 const len=Math.max(48000,src.length+12800)
 const wav=Buffer.alloc(44+len)
 wav.write('RIFF');wav.writeUInt32LE(36+len,4);wav.write('WAVEfmt ',8)
 wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22)
 wav.writeUInt32LE(16000,24);wav.writeUInt32LE(32000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34)
 wav.write('data',36);wav.writeUInt32LE(len,40)
 for(let i=0;i<src.length;i+=2)wav.writeInt16LE(Math.round(Math.min(32767,Math.max(-32768,src.readInt16LE(i)*gain))),44+4800+i)
 return wav
}
async function recognize(pcm){
 if(!(pcm instanceof Uint8Array)||!pcm.length||pcm.length%2||pcm.length>1000000)throw Error('Invalid microphone recording.')
 if(active)throw Error('Already transcribing. Please wait.')
 const input=wave(pcm)
 if(!input)return ''
 const args=['-m',model,'-l','en','-t','5','-bs','1','-nt','-np','--vad','-vm',vad,'-vt','0.30','-vspd','100','-vp','220','-vsd','550','-otxt','-of','-','-f','-']
 return new Promise((ok,fail)=>{
  const child=active=spawn(cli,args,{windowsHide:true,stdio:['pipe','pipe','pipe'],cwd:dir})
  let out='',diagnostic='',timedOut=false
  const timer=setTimeout(()=>{if(active===child){timedOut=true;child.kill()}},30000)
  child.once('error',()=>{clearTimeout(timer);if(active===child)active=null;fail(Error('Local Whisper could not start. Check the stt folder in Yumi.'))})
  child.stdout.setEncoding('utf8');child.stdout.on('data',chunk=>out+=chunk)
  child.stderr.on('data',chunk=>diagnostic=(diagnostic+chunk).slice(-2000))
  child.once('close',code=>{
   clearTimeout(timer)
   if(active!==child)return ok('')
   active=null
   if(timedOut)return fail(Error('Transcription timed out. Try a shorter phrase.'))
   if(code!==0||/error:|failed to (load|open|read|initialize)/i.test(diagnostic))return fail(Error('Local Whisper failed. Check the model files in Yumi’s stt folder.'))
   ok(out.replace(/\[(?:BLANK_AUDIO|silence|music|noise|inaudible)\]/ig,'').replace(/\s+/g,' ').trim().slice(0,2000))
  })
  child.stdin.on('error',()=>{})
  child.stdin.end(input)
 })
}
module.exports={recognize,stopListening}
