import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PAIR_VERSIONS } from '../src/engine/profile/pairing'
const data=mkdtempSync(join(tmpdir(),'pg-render-test-'))
const origin='https://personal-gravity-weld.vercel.app'
function launch(overrides:Record<string,string>={}) {
 return spawn(process.execPath,['dist-server/shareServer.js'],{env:{...process.env,NODE_ENV:'production',PORT:'0',SHARE_PORT:'',SHARE_HOST:'127.0.0.1',SHARE_TLS_TERMINATION:'render',RENDER:'true',RENDER_EXTERNAL_URL:'https://test-api.onrender.com',SHARE_TLS_CERT_FILE:'',SHARE_TLS_KEY_FILE:'',PAIRING_WEB_ORIGIN:origin,SHARE_STORE_PATH:join(data,'shares.json'),PAIRING_STORE_PATH:join(data,'pairing.json'),PAIRING_REMOVALS_PATH:join(data,'pairing.json.removals'),...overrides},stdio:['ignore','pipe','pipe']})
}
async function start() {
 const p=launch()
 const port=await new Promise<number>((resolve,reject)=>{
  const timer=setTimeout(()=>{p.kill();reject(new Error('API startup timeout'))},8000)
  p.stdout.on('data',chunk=>{const match=String(chunk).match(/http:\/\/127\.0\.0\.1:(\d+)/);if(match){clearTimeout(timer);resolve(Number(match[1]))}})
  p.once('exit',code=>{clearTimeout(timer);reject(new Error('Unexpected API exit '+code))})
 })
 return {p,base:`http://127.0.0.1:${port}`}
}
let active:Awaited<ReturnType<typeof start>>|undefined
try {
 const rejected=launch({RENDER:'false'})
 let errors='';rejected.stderr.on('data',c=>errors+=String(c))
 const [exit]=await once(rejected,'exit');assert.notEqual(exit,0);assert.match(errors,/managed Render HTTPS/)
 active=await start()
 assert.equal((await fetch(active.base+'/healthz')).status,200)
 assert.equal((await fetch(active.base+'/api/invitations')).status,400)
 assert.equal((await fetch(active.base+'/api/invitations',{headers:{'X-Forwarded-Proto':'http'}})).status,400)
 const headers={'X-Forwarded-Proto':'https',Origin:origin,'Content-Type':'application/json'}
 const denied=await fetch(active.base+'/api/invitations',{headers:{...headers,Origin:'https://evil.example'}});assert.equal(denied.status,403)
 const snapshot={...PAIR_VERSIONS,distribution:{AU:40,CO:10,MA:10,SE:10,EX:10,RE:10,CT:10},ideal:'AU',priority:'AU',protection:'SE',actual:'AU'}
 const response=await fetch(active.base+'/api/invitations',{method:'POST',headers,body:JSON.stringify({nickname:'Render test',snapshot})})
 assert.equal(response.status,201);assert.equal(response.headers.get('access-control-allow-origin'),origin)
 const saved=await response.json() as {invitation:{invitationId:string}}
 active.p.kill();await once(active.p,'exit');active=await start()
 const recovered=await fetch(active.base+'/api/invitations/'+saved.invitation.invitationId,{headers})
 assert.equal(recovered.status,200)
 assert.equal((await fetch(active.base+'/var/data/pairing.json',{headers})).status,404)
 console.log('PASS Render proxy guard, HTTPS forwarding, exact CORS, PORT, private storage and restart persistence')
} finally {
 if(active){active.p.kill();await once(active.p,'exit')}
 rmSync(data,{recursive:true,force:true})
}
