const $=s=>document.querySelector(s), el=id=>$('#'+id)
const put=(id,str)=>el(id).textContent=str
const kib=n=>+(n/1024).toFixed(2)+' KiB'
let f,running=false,elapsed=0,last=0
function options(id,items){el(id).innerHTML=items.map(([v,label])=>'<option value="'+v+'">'+label+'</option>').join('')}
options('case',scenarios.map((x,i)=>[i,x[0]]))
options('cap',[8,16,32,64,128,256].map(v=>[v,v+' KiB']))
options('rtt',[100,200,400,800,1000].map(v=>[v,v+' ms']))
function reset(preset){
 running=false;elapsed=0
 const old=f
 f=new Flow(+el('case').value,preset?200:+el('rtt').value)
 if(!preset){
  f.cap=f.win=f.lastAdv=+el('cap').value*1024
  f.send=old.send;f.read=old.auto?0:old.read;f.auto=old.auto
  f.history=[];f.sample()
 }
 el('cap').value=f.cap/1024;el('rtt').value=f.delay*100
 draw()
}
el('case').onchange=()=>reset(true)
el('cap').onchange=el('rtt').onchange=el('reset').onclick=()=>reset(false)
for(const k of ['send','read'])el(k).oninput=()=>{
 f[k]=+el(k).value
 if(k==='read')f.auto=false
 f.log('SET',k+' = '+f[k]+' KiB/s');draw()
}
el('step').onclick=()=>{running=false;f.tick();draw()}
el('play').onclick=()=>{running=!running;last=performance.now();draw()}
el('filter').onchange=()=>draw()
function graph(){
 const c=$('canvas'),w=c.clientWidth,h=c.clientHeight
 if(!w)return
 c.width=w*2;c.height=h*2
 const g=c.getContext('2d');g.scale(2,2)
 const rows=f.history.slice(-201),max=Math.max(f.cap/1024,...rows.map(r=>r[3]))
 g.font='11px Segoe UI';g.fillStyle='#556b80'
 for(let i=0;i<=4;i++){
  let y=16+i*(h-40)/4
  g.fillText(+(max*(4-i)/4).toFixed(1),0,y+4)
  g.fillStyle='#e6ebf0';g.fillRect(36,y,w-50,1);g.fillStyle='#556b80'
 }
 for(let i=0;i<=10;i+=2)g.fillText(+(rows[0][0]+i).toFixed(2)+'s',30+i*(w-68)/10,h-4)
 ;['#078677','#8757d2','#d77418'].forEach((color,j)=>{
  g.beginPath();g.strokeStyle=color;g.lineWidth=2.3
  rows.forEach((r,i)=>g.lineTo(36+i*(w-68)/200,16+(h-40)*(1-r[j+1]/max)))
  g.stroke()
 })
}
function packets(){
 for(const [id,forward] of [['data',true],['ack',false]]){
 const line=el(id),list=f.queue.filter(p=>['DATA','PROBE'].includes(p.kind)===forward)
 line.textContent=forward?(list.some(p=>p.kind==='PROBE')?'PROBE →':'DATA →'):(list.some(p=>p.kind==='UPDATE')?'← UPDATE':'← ACK')
 for(const p of list){
  const dot=document.createElement('u'),x=(f.t+elapsed/50-p.start)/f.delay
  dot.style.left='calc('+(forward?x:1-x)*100+'% - 8px)'
  if(p.kind==='PROBE')dot.style.color='#ffc65c'
  line.append(dot)
 }
 }
}
function draw(){
 put('play',running?'Ⅱ Tạm dừng':f.t?'▶ Tiếp tục':'▶ Bắt đầu')
 el('send').value=f.send;el('read').value=f.read
 put('sv',f.send+' KiB/s');put('rv',f.read+' KiB/s')
 put('tip',f.auto&&f.t<100?'Giây thứ 5, ứng dụng sẽ tự đọc lại ở 80 KiB/s.':!f.win?'Cửa sổ đóng. Tăng tốc độ đọc để giải phóng bộ đệm.':'Kéo thanh tốc độ đọc để thay đổi ngay khi chạy.')
 $('time').textContent=(f.t/20).toFixed(2)+' s'
 put('state',!f.win?'● Zero Window':!f.t?'● Sẵn sàng':!f.available?'● Chờ ACK':'● Cửa sổ mở')
 el('state').style.color=f.win?'':'#ffad8f'
 put('sender','Gửi '+f.send+' KiB/s');put('receiver','Đọc '+f.read+' KiB/s')
 const used=100*(1-f.free/f.cap)
 put('usage',kib(f.cap-f.free)+' / '+kib(f.cap)+'  ·  '+used.toFixed(1)+'%')
 el('fill').style.width=used+'%';el('fill').style.background=f.free?used>80?'#ffc46b':'':'#ff866e'
 put('free','rwnd tại Receiver  '+kib(f.free));put('win','rwnd tại Sender  '+kib(f.win))
 el('stats').innerHTML=[['Đã nhận',kib(f.received)],['Gửi thêm tối đa',kib(f.available)],['Tốc độ nhận',+f.rate.toFixed(1)+' KiB/s'],['Zero Window',f.zeros],['Probe',f.probes]].map(([k,v])=>'<div><small>'+k+'</small><strong>'+v+'</strong></div>').join('')
 el('log').innerHTML=f.logs.filter(r=>el('filter').selectedIndex||!['ACK','DATA'].includes(r[1])).slice(0,80).map(([t,k,m])=>'<div>'+t.toFixed(2)+' s <strong>'+k+'</strong>'+m+'</div>').join('')
 packets();graph()
}
function frame(now){
 if(running){
  elapsed+=Math.min(200,now-last)*+el('speed').value
  if(elapsed>=50){
   while(elapsed>=50){elapsed-=50;f.tick()}
   draw()
  }else packets()
 }
 last=now;requestAnimationFrame(frame)
}
function download(name,header,rows){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([header+'\n'+rows.map(r=>r.join(',')).join('\n')],{type:'text/csv'}))
 a.download=name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
el('csv').onclick=()=>download('FlowSim','s,free_KiB,used_KiB,rx_KiB_s,received_B,read_B,sender_rwnd_B,zero_count,probe_count',f.history)
document.querySelectorAll('nav button').forEach((b,i)=>b.onclick=()=>{
 running=false
 $('nav .active').classList.remove('active');b.classList.add('active')
 document.querySelectorAll('section').forEach((s,j)=>s.hidden=i!==j);draw()
})
let samples=[]
el('run').onclick=()=>{
 const ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/live')
 samples=[];el('real').innerHTML='';el('run').disabled=el('save').disabled=true
 put('progress','Đang mở kết nối…')
 ws.onmessage=e=>{
  const r=JSON.parse(e.data)
  if(r.error){put('progress',r.error);return}
  samples.push(Object.values(r))
  put('progress','tcp.port == '+r.port+'　 SO_RCVBUF = '+r.rcvbuf+' B　 '+(samples.length===32?'Hoàn tất':samples.length<=12?'Tạm ngừng đọc':'Đang đọc'))
  el('real').innerHTML='<table><tr><th>Giây</th><th>send (B)</th><th>recv (B)</th><th>Blocked</th></tr>'+samples.slice().reverse().map(r=>'<tr>'+[r[0],...r.slice(3)].map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</table>'
 }
 ws.onclose=()=>{el('run').disabled=false;el('save').disabled=!samples.length;if(samples.length<32)el('progress').textContent+=' · Chưa đủ mẫu, hãy thử lại.'}
}
el('save').onclick=()=>download('TCP','seconds,port,rcvbuf,sent,read,blocked',samples)
if(location.protocol==='file:'){el('run').disabled=true;put('progress','Mở FlowSim.exe để đo socket thật. Bản HTML chỉ chạy mô phỏng.')}
el('case').value=3;reset(true);window.onresize=graph;requestAnimationFrame(frame)
