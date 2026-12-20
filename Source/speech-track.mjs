// Analyze decoded audio in 10 ms steps. No microphone, network or speech recognition.
export function voiceTrack(buffer){
 const input=buffer.getChannelData(0),rate=buffer.sampleRate
 const skip=Math.max(1,Math.floor(rate/11025)),hz=rate/skip
 const size=512,hop=.01,frames=[],r=new Float32Array(size),im=new Float32Array(size)
 const rev=new Uint16Array(size),win=new Float32Array(size),cs=[],sn=[]
 for(let i=0;i<size;i++){
  let b=i;for(let j=0;j<9;j++){rev[i]=rev[i]*2+(b&1);b>>=1}
  win[i]=.5-.5*Math.cos(2*Math.PI*i/(size-1))
  cs[i]=Math.cos(-2*Math.PI*i/size);sn[i]=Math.sin(-2*Math.PI*i/size)
 }
 const data=new Float32Array(Math.ceil(input.length/skip))
 for(let i=0;i<input.length;i++)data[Math.floor(i/skip)]+=input[i]/skip
 for(let f=0;f*hop<buffer.duration;f++){
  const start=Math.round(f*hop*hz)-size/2
  let sum=0
  for(let i=0;i<size;i++){let x=(data[start+i]||0)*win[i];sum+=x*x;r[rev[i]]=x;im[i]=0}
  const rms=Math.sqrt(sum/(size*.375))
  for(let n=2;n<=size;n*=2)for(let k=0;k<size;k+=n)for(let j=0;j<n/2;j++){
   const a=k+j,b=a+n/2,p=j*size/n,real=r[b]*cs[p]-im[b]*sn[p],imag=r[b]*sn[p]+im[b]*cs[p]
   r[b]=r[a]-real;im[b]=im[a]-imag;r[a]+=real;im[a]+=imag
  }
  let lows=0,open=0,round=0,bright=0,hiss=0
  for(let k=1;k<size/2;k++){
   let x=k*hz/size,energy=Math.sqrt(r[k]*r[k]+im[k]*im[k])
   if(x<180)continue
   if(x<495)lows+=energy
   else if(x<990)open+=energy
   else if(x<1580)round+=energy
   else if(x<3200)bright+=energy
   else hiss+=energy
  }
  const total=lows+open+round+bright+1e-8
  const spread=bright/total,wide=open/total,low=lows/total
  const clamp=x=>Math.max(0,Math.min(1,x))
  const ee=clamp((spread-.16)*4),oo=clamp((round/total+.45*low-spread-.10)*3)
  const weights=[.63+wide*1.35,ee*low*1.9,oo*low*1.5,ee*(.3+wide),oo*(.32+wide)]
  const scale=weights.reduce((x,y)=>x+y)
  frames.push({rms,weights:weights.map(x=>x/scale),voicing:1-.77*clamp(hiss/total-.43)})
 }
 const sorted=frames.map(f=>f.rms).filter(x=>x>1e-5).sort((a,b)=>a-b)
 const ref=sorted[Math.floor(sorted.length*.84)]||.01
 const gate=Math.max(1e-5,ref*.022)
 const track=frames.map(f=>{
  const strength=Math.min(1,Math.sqrt(Math.max(0,(f.rms-gate)/ref))*1.34)*f.voicing
  return f.weights.map(w=>w*strength)
 })
 const zero=[0,0,0,0,0]
 return seconds=>{
  if(seconds<-.04||seconds>=buffer.duration)return zero
  const ix=Math.round((seconds+.034)/hop),out=[0,0,0,0,0]
  for(let i=-3;i<=3;i++){
   let v=track[ix+i]||zero
   for(let j=0;j<5;j++)out[j]+=v[j]*(4-Math.abs(i))/16
  }
  return out
 }
}