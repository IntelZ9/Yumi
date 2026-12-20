const net=require('node:net')
const http=require('node:http')
const {Readable}=require('node:stream')

function validateEndpoint(value,interfaces){
 const u=new URL(value)
 if(u.username||u.password||u.search||u.hash)throw Error('Remove credentials, query strings and fragments from the base URL.')
 if(u.protocol==='https:' || u.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(u.hostname))return null
 const ip=u.hostname
 if(u.protocol==='http:'&&net.isIPv4(ip)){
  const [a,b]=ip.split('.').map(Number)
  const privateIP=a===10||(a===172&&b>=16&&b<=31)||(a===192&&b===168)||(a===100&&b>=64&&b<=127)
  if(privateIP){
   const bits=addr=>addr.split('.').reduce((n,x)=>(n<<8)|Number(x),0)
   for(const [name,entries] of Object.entries(interfaces)){
    if(!/zerotier/i.test(name))continue
    for(const entry of entries){
     if(entry.family!=='IPv4'||!net.isIPv4(entry.netmask)||entry.netmask==='0.0.0.0')continue
     const mask=bits(entry.netmask)
     if((bits(ip)&mask)===(bits(entry.address)&mask))return entry.address
    }
   }
  }
 }
 throw Error('Use HTTPS, localhost or an IPv4 address on a connected private ZeroTier subnet.')
}

// Bind the socket to the matched local adapter. Never follow redirects with the API key.
function localPost(url,options,localAddress){
 return new Promise((resolve,reject)=>{
  const req=http.request(url,{...options,localAddress,agent:false,headers:{...options.headers,'Content-Length':Buffer.byteLength(options.body)}},res=>{
   if(res.statusCode<200||res.statusCode>=300){res.resume();reject(Error('ZeroTier provider returned HTTP '+res.statusCode+'. Check the API path and settings.'));return}
   resolve(new Response(Readable.toWeb(res),{headers:{'content-type':res.headers['content-type']||'application/json'}}))
  })
  req.on('error',reject)
  req.end(options.body)
 })
}
function chatURL(base){
 const url=new URL(base)
 const prefix=url.pathname==='/'?'/v1':url.pathname.replace(/\/+$/,'')
 url.pathname=prefix+'/chat/completions'
 return url.href
}
module.exports={validateEndpoint,localPost,chatURL}
