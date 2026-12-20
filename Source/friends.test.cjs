const assert=require('node:assert/strict')
const http=require('node:http')
const {validateEndpoint,chatURL,localPost}=require('./network.cjs')
const intent=require('./friend-intent.js')
const adapter={family:'IPv4',address:'10.44.0.1',netmask:'255.255.0.0'}
const zt={'ZeroTier One':[adapter]}
const endpoint='http://10.44.31.22:3001/'
assert.equal(validateEndpoint(endpoint,zt),adapter.address)
for(const other of [{},{WiFi:[adapter]},{ZeroTier:[{...adapter,netmask:'255.255.255.0'}]}])
 assert.throws(()=>validateEndpoint(endpoint,other))
for(const url of ['http://example.org','http://10.45.31.22','http://user@10.44.31.22','http://10.44.31.22/?x=1'])
 assert.throws(()=>validateEndpoint(url,zt))
assert.equal(validateEndpoint('https://example.org',{}),null)
assert.equal(validateEndpoint('http://localhost:3001',{}),null)
assert.equal(chatURL(endpoint),endpoint+'v1/chat/completions')
assert.equal(chatURL(endpoint+'api/v1/'),endpoint+'api/v1/chat/completions')
const peers=['Alex','Alex B','Luca'].map((name,i)=>({name,ip:'127.0.0.'+(i+2)}))
for(const text of ['Hey Yumi, can you tell Luca, hi!','message luca: hi!','send a message to Luca saying hi!','@Luca hi!','Yumi, please let Luca know hi!'])
 assert.deepEqual(intent(text,peers),{...peers[2],message:'hi!'})
assert.equal(intent('Tell Alex B hello',peers).ip,peers[1].ip)
assert.equal(intent('Tell me a story about Luca',peers),null)
assert.equal(intent('What did Alex say?',peers),null)
assert.ok(intent('Message unknown hi',peers).error)
assert.ok(intent('Message Luca',peers).error)
assert.ok(intent('Tell Luca hello',[...peers,peers[2]]).error)
async function test(){
 let count=0
 const server=http.createServer((req,res)=>{
  count++
  assert.equal(req.socket.remoteAddress,'127.0.0.1')
  req.resume()
  if(req.url==='/redirect'){res.writeHead(302,{Location:'/bad'});res.end();return}
  res.writeHead(200,{'Content-Type':'text/event-stream'})
  res.end('data: hello\n\n')
 })
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 try{
  const post=path=>localPost('http://127.0.0.1:'+server.address().port+path,{method:'POST',body:'{}'},'127.0.0.1')
  const result=await post('/ok')
  assert.equal(await result.text(),'data: hello\n\n')
  await assert.rejects(post('/redirect'),/302/)
  assert.equal(count,2)
 }finally{server.close()}
 console.log('PASS subnet checks, bound HTTP stream, redirect rejection, conversation routing and ambiguous names')
}
test().catch(err=>{console.error(err);process.exitCode=1})
