// Discrete time in 50 ms ticks. All sequence offsets and windows are in bytes.
const scenarios = [
 ['Bình thường',50,100,64], ['Đọc chậm',100,20,64],
 ['Zero Window',100,0,64], ['Phục hồi',100,0,64],
 ['Bộ đệm nhỏ',100,20,8], ['Bộ đệm lớn',100,20,256]
]
class Flow {
 constructor(id=3,rtt=200){
  const [,send,read,cap]=scenarios[id]
  Object.assign(this,{id,send,read,cap:cap*1024,delay:rtt/100,auto:id===3,
   t:0,sent:0,received:0,consumed:0,ack:0,win:cap*1024,lastAdv:cap*1024,
   queue:[],logs:[],history:[],zeros:0,probes:0,rate:0,next:Infinity})
  this.log('START',scenarios[id][0])
  this.sample()
 }
 get free(){return this.cap-this.received+this.consumed}
 get available(){return this.win-(this.sent-this.ack)}
 log(type,msg){this.logs.unshift([this.t/20,type,msg]);this.logs.length=Math.min(400,this.logs.length)}
 packet(kind,n=0){
  this.queue.push({kind,n,start:this.t,end:this.t+this.delay,ack:this.received,w:this.free})
  if(kind==='ACK'||kind==='UPDATE')this.lastAdv=this.free
 }
 tick(){
  this.t++
  if(this.auto&&this.t===100){this.read=80;this.log('APP','Ứng dụng đọc lại ở 80 KiB/s')}
  let reply=false
  while(this.queue.length&&this.queue[0].end<=this.t){
   const p=this.queue.shift()
   if(p.kind==='DATA'){this.received+=p.n;reply=true}
   else if(p.kind==='PROBE'){reply=true}
   else {
    this.ack=p.ack
    if(p.w===0&&this.win>0){
     this.zeros++;this.wait=20;this.next=this.t+this.wait
     this.log('ZERO','Sender nhận rwnd = 0 B, dừng DATA mới')
    }else if(p.w>0&&!this.win){
     this.next=Infinity;this.log('OPEN','Mở lại cửa sổ '+p.w+' B')
    }
    this.win=p.w
    if(this.t%5===0||p.kind==='UPDATE'||!p.w)this.log(p.kind,'ACK '+p.ack+' · rwnd '+p.w+' B')
   }
  }
  const bytes=r=>Math.floor(r*1024*this.t/20)-Math.floor(r*1024*(this.t-1)/20)
  this.consumed+=Math.min(this.received-this.consumed,bytes(this.read))
  if(reply)this.packet('ACK')
  else if(this.free>this.lastAdv&&(this.lastAdv===0||this.free-this.lastAdv>=Math.min(4096,this.cap/2)||this.free===this.cap))this.packet('UPDATE')
  if(!this.win&&this.t>=this.next){
   this.packet('PROBE');this.probes++;this.log('PROBE','Thăm dò bằng 1 byte cũ')
   this.wait=Math.min(1200,this.wait*2);this.next=this.t+this.wait
  }
  const n=Math.min(bytes(this.send),this.available)
  if(n>0){
   this.packet('DATA',n)
   if(this.t%5===1||n===this.available)this.log('DATA','Seq '+this.sent+' · '+n+' B')
   this.sent+=n
  }
  this.sample()
 }
 sample(){
  const prev=this.history[Math.max(0,this.history.length-20)]
  this.rate=prev?(this.received-prev[4])*20/Math.min(20,this.t)/1024:0
  this.history.push([this.t/20,this.free/1024,(this.cap-this.free)/1024,this.rate,this.received,this.consumed,this.win,this.zeros,this.probes])
 }
}
if(typeof module!=='undefined')module.exports={Flow,scenarios}
