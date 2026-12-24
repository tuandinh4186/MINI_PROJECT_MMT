const assert=require('node:assert/strict')
const {Flow,scenarios}=require('../web/engine')
console.log('scenario,first_full_s,first_zero_s,received_KiB,read_KiB,zeros,probes')
for(let id=0;id<6;id++)for(const rtt of [100,200,400,800,1000]){
 const f=new Flow(id,rtt)
 let full,zero
 for(let i=0;i<200;i++){
  f.tick()
  if(!f.free)full??=f.t/20
  if(!f.win)zero??=f.t/20
  assert(f.free>=0&&f.free<=f.cap)
  assert(f.available>=0&&f.available<=f.cap)
  assert(f.ack<=f.received&&f.received<=f.sent)
  assert.equal(f.sent-f.received,f.queue.reduce((n,p)=>n+p.n,0))
 }
 if(id===0)assert.equal(f.zeros,0)
 if(id===2){assert.equal(f.received,f.cap);assert.equal(f.probes,3)}
 if(id===3){assert(f.win>0&&f.consumed>0);assert.equal(f.probes,2);assert(f.logs.some(r=>r[1]==='OPEN'))}
 if(rtt===200)console.log([scenarios[id][0],full??'-',zero??'-',f.received/1024,f.consumed/1024,f.zeros,f.probes].join(','))
}
const f=new Flow(2)
for(let i=0;i<180;i++)f.tick()
assert.deepEqual(f.logs.filter(r=>r[1]==='PROBE').reverse().map(r=>r[0]),[1.85,3.85,7.85])
f.read=200
for(let i=0;i<40;i++)f.tick()
assert.equal(f.free,f.cap)
