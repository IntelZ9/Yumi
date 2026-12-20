// Send 32 ms of mono PCM at a time. Never route the microphone to the speakers.
class YumiInput extends AudioWorkletProcessor{
 constructor(){super();this.frame=new Float32Array(512);this.i=0}
 process(inputs){
  const channels=inputs[0]
  if(!channels?.length)return true
  for(let i=0;i<channels[0].length;i++){
   let x=0
   for(const c of channels)x+=c[i]
   this.frame[this.i++]=x/channels.length
   if(this.i===512){
    this.port.postMessage(this.frame,[this.frame.buffer])
    this.frame=new Float32Array(512);this.i=0
   }
  }
  return true
 }
}
registerProcessor('yumi-input',YumiInput)
