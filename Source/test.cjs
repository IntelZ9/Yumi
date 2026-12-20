const assert=require('node:assert/strict'),fs=require('fs')
let saved,requests=[]
const mock={...fs,mkdirSync(){},writeFileSync(f,v){saved=JSON.parse(v)},renameSync(){}}
const electron={app:{requestSingleInstanceLock:()=>false,quit(){},on(){}},safeStorage:{encryptString:x=>Buffer.from(x),decryptString:x=>x.toString()}}
const fetchMock=async(url,o)=>{
 requests.push(url)
 if(url.includes('9880'))throw Error()
 if(url.includes('fish.audio')){assert.equal(o.headers.model,'s3-pro-free');return new Response('abc')}
 assert.equal(o.headers.Authorization,'Bearer demo')
 assert.equal(JSON.parse(o.body).messages.at(-1).content,'hello')
 return Response.json({choices:[{message:{content:'hi'}}]})
}
const api=new Function('require','__dirname','fetch',fs.readFileSync('index.js','utf8').replace('port=47831','port=47839')+';return {action,close:()=>server?.close()}')(id=>id==='electron'?electron:id==='fs'?mock:id==='os'?{networkInterfaces:()=>({ZeroTier:[{address:'127.0.0.1',family:'IPv4'}]})}:require(id),__dirname,fetchMock)
async function test(){
 const a=api.action
 const data={name:'Guest',peers:[{ip:'127.0.0.2',name:'Friend'}],ip:'127.0.0.1',url:'https://example.org/v1/',model:'mock',key:'demo',fish:'voice',tts:'local',reference:'test.wav'}
 const roster=[...data.peers,{name:'Mia',ip:'127.0.0.3'},{name:'Dax',ip:'127.0.0.4'}]
 const three=await a('settings',{...data,peers:roster});assert.equal(three.peers.length,3)
 await assert.rejects(a('settings',{...data,peers:[...roster,{name:'mia',ip:'127.0.0.5'}]}),/different/)
 await assert.rejects(a('settings',{...data,peers:[...roster,{name:'Dave',ip:'127.0.0.4'}]}),/different/)
 const custom=await a('settings',{...data,visionUrl:'https://example.test/v1',visionModel:'sample',visionSecret:'demo-agent'})
 assert.equal(custom.visionSecret,undefined);assert.equal(custom.hasVision,true)
 const changed=await a('settings',{...data,visionUrl:'https://another.test/v1'});assert.equal(changed.hasVision,false)
 const result=await a('settings',data)
 assert.equal(result.key,undefined);assert.equal(result.fish,undefined)
 assert.equal((await a('chat','hello')).at(-1).content,'hi')
 assert.equal(saved.history.length,2)
 assert.equal((await a('speak','hello')).byteLength,3)
 assert.deepEqual(requests,['https://example.org/v1/chat/completions','http://127.0.0.1:9880/tts','https://api.fish.audio/v1/tts'])
 const peer=require('http').createServer((req,res)=>{assert.equal(req.socket.remoteAddress,'127.0.0.1');res.end()})
 await new Promise(resolve=>peer.listen(47839,'127.0.0.2',resolve))
 try{assert.equal(await a('send',{ip:'127.0.0.2',name:'Friend',message:'Nightreign?'}),true)}finally{peer.close()}
 const r=await fetch('http://127.0.0.1:47839/yumi',{method:'POST',body:'{}'})
 assert.equal(r.status,403)
 console.log('PASS chat, history, key isolation, local voice fallback, mock Fish, loopback delivery, unknown sender rejection')
}
test().catch(e=>{console.error(e);process.exitCode=1}).finally(api.close)