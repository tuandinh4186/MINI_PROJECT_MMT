const $=s=>document.querySelector(s), el=id=>$('#'+id) // Hai hàm rút gọn giúp truy xuất phần tử giao diện theo bộ chọn CSS và mã id.
const put=(id,str)=>el(id).textContent=str // Hàm put gán chuỗi văn bản thuần cho phần tử giao diện có id tương ứng.
const kib=n=>+(n/1024).toFixed(2)+' KiB' // Hàm kib đổi giá trị từ đơn vị byte sang KiB và làm tròn tối đa hai chữ số thập phân.
let f,running=false,elapsed=0,last=0 // Các biến lưu đối tượng Flow hiện tại, trạng thái phát, thời gian tích lũy và mốc khung hình trước.
function options(id,items){el(id).innerHTML=items.map(([v,label])=>'<option value="'+v+'">'+label+'</option>').join('')} // Hàm options nạp danh sách lựa chọn vào thẻ select trên giao diện.
options('case',scenarios.map((x,i)=>[i,x[0]])) // Danh sách kịch bản được nạp từ mảng scenarios trong tệp engine.js.
options('cap',[8,16,32,64,128,256].map(v=>[v,v+' KiB'])) // Ô chọn dung lượng bộ đệm nhận cung cấp sáu mức từ 8 đến 256 KiB.
options('rtt',[100,200,400,800,1000].map(v=>[v,v+' ms'])) // Ô chọn thời gian khứ hồi RTT cung cấp năm mức từ 100 đến 1.000 ms.
function reset(preset){ // Hàm reset khởi tạo lại một lần chạy mới của đối tượng Flow.
 running=false;elapsed=0 // Chế độ phát tự động dừng lại và bộ đếm thời gian tích lũy trở về 0.
 const old=f // Giá trị đối tượng cũ được giữ tạm để bảo toàn tốc độ gửi và tốc độ đọc khi không đổi kịch bản.
 f=new Flow(+el('case').value,preset?200:+el('rtt').value) // Khi đổi kịch bản RTT quay về 200 ms, còn khi đặt lại thủ công RTT hiện tại được giữ nguyên.
 if(!preset){ // Nhánh này giữ lại cấu hình bộ đệm, tốc độ gửi và tốc độ đọc người dùng đang chọn.
  f.cap=f.win=f.lastAdv=+el('cap').value*1024 // Dung lượng đệm và cửa sổ nhận ban đầu được đặt theo giá trị KiB đang chọn.
  f.send=old.send;f.read=old.auto?0:old.read;f.auto=old.auto // Tốc độ gửi, tốc độ đọc và cờ tự động đọc lại được khôi phục từ lần chạy trước.
  f.history=[];f.sample() // Lịch sử đồ thị được xóa và ghi lại đúng mẫu ban đầu theo cấu hình mới.
 }
 el('cap').value=f.cap/1024;el('rtt').value=f.delay*100 // Hai ô chọn bộ đệm và RTT được đồng bộ với trạng thái thực của đối tượng Flow.
 draw() // Giao diện được vẽ lại ngay sau khi khởi tạo.
}
el('case').onchange=()=>reset(true) // Sự kiện đổi kịch bản khởi tạo lại toàn bộ mô phỏng theo bộ tham số mẫu.
el('cap').onchange=el('rtt').onchange=el('reset').onclick=()=>reset(false) // Đổi bộ đệm, đổi RTT hoặc bấm Đặt lại đều bắt đầu lại từ giây 0.
for(const k of ['send','read'])el(k).oninput=()=>{ // Vòng lặp gắn trình xử lý kéo thanh trượt cho cả tốc độ gửi và tốc độ đọc.
 f[k]=+el(k).value // Giá trị mới trên thanh trượt có hiệu lực ngay trong lúc mô phỏng đang chạy.
 if(k==='read')f.auto=false // Thao tác chỉnh tay tốc độ đọc tắt chế độ tự động đọc lại của kịch bản Phục hồi.
 f.log('SET',k+' = '+f[k]+' KiB/s');draw() // Nhật ký ghi lại thay đổi tham số và giao diện cập nhật tức thì.
}
el('step').onclick=()=>{running=false;f.tick();draw()} // Nút +50 ms dừng phát tự động, thực hiện đúng một bước mô phỏng rồi cập nhật màn hình.
el('play').onclick=()=>{running=!running;last=performance.now();draw()} // Nút Bắt đầu hoặc Tạm dừng đảo trạng thái phát và đặt lại mốc đồng hồ khung hình.
el('filter').onchange=()=>draw() // Thay đổi bộ lọc nhật ký làm mới danh sách sự kiện đang hiển thị.
const graphColors=Array.from(document.querySelectorAll('#legend dt'),item=>getComputedStyle(item).color) // Dùng cùng màu cho mỗi đường và chú thích tương ứng.
function graph(){ // Hàm graph vẽ đồ thị diễn biến 10 giây gần nhất trên phần tử canvas.
 const c=$('canvas'),w=c.clientWidth,h=c.clientHeight // Kích thước hiển thị thực tế của vùng vẽ được đọc từ giao diện.
 if(!w)return // Hàm dừng sớm khi tab Mô phỏng đang ẩn và canvas chưa có chiều rộng.
 c.width=w*2;c.height=h*2 // Độ phân giải canvas được nhân đôi để nét vẽ sắc trên màn hình mật độ điểm ảnh cao.
 const g=c.getContext('2d');g.scale(2,2) // Hệ tọa độ vẽ được thu tỷ lệ để khớp với kích thước hiển thị ban đầu.
 const rows=f.history.slice(-201),max=Math.max(f.cap/1024,...rows.map(r=>r[3])) // Đồ thị lấy tối đa 201 mẫu cuối (10 giây) và tự co giãn đỉnh trục dọc theo đệm hoặc tốc độ lớn nhất.
 g.font='11px Segoe UI';g.fillStyle='#556b80' // Phông chữ và màu nhãn trục tọa độ được thiết lập.
 for(let i=0;i<=4;i++){ // Vòng lặp vẽ năm đường lưới ngang cùng nhãn giá trị trên trục dọc.
  let y=16+i*(h-40)/4
  g.fillText(+(max*(4-i)/4).toFixed(1),0,y+4)
  g.fillStyle='#e6ebf0';g.fillRect(36,y,w-50,1);g.fillStyle='#556b80'
 }
 for(let i=0;i<=10;i+=2)g.fillText(+(rows[0][0]+i).toFixed(2)+'s',30+i*(w-68)/10,h-4) // Trục ngang hiển thị các mốc thời gian cách nhau mỗi 2 giây.
 graphColors.forEach((color,j)=>{ // Ba đường lần lượt biểu diễn cửa sổ nhận (xanh ngọc), phần đã dùng (tím) và tốc độ nhận (cam).
  g.beginPath();g.strokeStyle=color;g.lineWidth=2.3
  rows.forEach((r,i)=>g.lineTo(36+i*(w-68)/200,16+(h-40)*(1-r[j+1]/max)))
  g.stroke()
 })
}
function packets(){ // Hàm packets tạo và cập nhật vị trí các chấm gói tin đang bay trên hai dây truyền.
 for(const [id,forward] of [['data',true],['ack',false]]){ // Vòng lặp tách riêng luồng chiều đi (DATA, PROBE) và chiều về (ACK, UPDATE).
 const line=el(id),list=f.queue.filter(p=>['DATA','PROBE'].includes(p.kind)===forward) // Danh sách gói tin đang di chuyển được lọc đúng theo hướng truyền của từng dây.
 line.textContent=forward?(list.some(p=>p.kind==='PROBE')?'PROBE →':'DATA →'):(list.some(p=>p.kind==='UPDATE')?'← UPDATE':'← ACK') // Nhãn chữ trên dây ưu tiên hiển thị PROBE hoặc UPDATE khi có loại gói tương ứng đang bay.
 for(const p of list){ // Mỗi gói tin trong hàng đợi được vẽ thành một chấm sáng di chuyển dọc theo dây.
  const dot=document.createElement('u'),x=(f.t+elapsed/50-p.start)/f.delay // Vị trí ngang được nội suy liên tục giữa hai bước 50 ms để hoạt ảnh mượt hơn.
  dot.style.left='calc('+(forward?x:1-x)*100+'% - 8px)' // Chiều đi chạy từ trái sang phải và chiều về chạy ngược từ phải sang trái.
  if(p.kind==='PROBE')dot.style.color='#ffc65c' // Gói thăm dò PROBE được tô màu vàng để phân biệt với gói DATA màu xanh ngọc.
  line.append(dot) // Chấm gói tin được gắn lên dây truyền tương ứng.
 }
 }
}
function draw(){ // Hàm draw đồng bộ toàn bộ chữ, màu sắc, thanh đệm, thống kê, nhật ký và đồ thị theo trạng thái mới nhất.
 put('play',running?'Ⅱ Tạm dừng':f.t?'▶ Tiếp tục':'▶ Bắt đầu') // Nhãn nút phát thay đổi tương ứng với ba trạng thái chưa chạy, đang chạy và đang dừng.
 el('send').value=f.send;el('read').value=f.read // Vị trí hai thanh trượt luôn khớp với tốc độ gửi và đọc bên trong đối tượng Flow.
 put('sv',f.send+' KiB/s');put('rv',f.read+' KiB/s') // Nhãn số liệu cạnh hai thanh trượt hiển thị theo đơn vị KiB/s.
 put('tip',f.auto&&f.t<100?'Giây thứ 5, ứng dụng sẽ tự đọc lại ở 80 KiB/s.':!f.win?'Cửa sổ đóng. Tăng tốc độ đọc để giải phóng bộ đệm.':'Kéo thanh tốc độ đọc để thay đổi ngay khi chạy.') // Hộp gợi ý hiển thị hướng dẫn phù hợp với tình trạng hiện tại của mô phỏng.
 $('time').textContent=(f.t/20).toFixed(2)+' s' // Đồng hồ mô phỏng đổi số bước rời rạc sang đơn vị giây.
 put('state',!f.win?'● Zero Window':!f.t?'● Sẵn sàng':!f.available?'● Chờ ACK':'● Cửa sổ mở') // Nhãn trạng thái phân biệt rõ hai tình huống dừng gửi là Zero Window và Chờ ACK.
 el('state').style.color=f.win?'':'#ffad8f' // Trạng thái Zero Window được đổi sang màu đỏ cam để nổi bật cảnh báo.
 put('sender','Gửi '+f.send+' KiB/s');put('receiver','Đọc '+f.read+' KiB/s') // Nhãn dưới biểu tượng Sender và Receiver hiển thị tốc độ tương ứng của mỗi đầu.
 const used=100*(1-f.free/f.cap) // Tỷ lệ phần trăm bộ đệm nhận đang bị chiếm giữ được tính từ chỗ trống thực tế.
 put('usage',kib(f.cap-f.free)+' / '+kib(f.cap)+'  ·  '+used.toFixed(1)+'%') // Nhãn bên phải trên thanh đệm hiển thị lượng đã dùng, dung lượng tổng và phần trăm.
 el('fill').style.width=used+'%';el('fill').style.background=f.free?used>80?'#ffc46b':'':'#ff866e' // Thanh đệm đổi sang vàng cam khi vượt 80% và sang đỏ san hô khi đầy 100%.
 put('win',kib(f.win));put('free',kib(f.free)) // win ở bên trái là cửa sổ Sender đã biết, free ở bên phải là chỗ trống hiện tại.
 put('graph-free',kib(f.free));put('graph-used',kib(f.cap-f.free)) // Hai đường dung lượng cộng lại bằng kích thước bộ đệm.
 put('graph-rate',+f.rate.toFixed(1)+' KiB/s') // Đường cam dùng KiB/s.
 el('stats').innerHTML=[['Đã nhận',kib(f.received)],['Gửi thêm tối đa',kib(f.available)],['Tốc độ nhận',+f.rate.toFixed(1)+' KiB/s'],['Zero Window',f.zeros],['Probe',f.probes]].map(([k,v])=>'<div><small>'+k+'</small><strong>'+v+'</strong></div>').join('') // Năm thẻ chỉ số tổng hợp hiển thị số byte đã nhận, hạn mức còn lại, tốc độ nhận, số lần Zero Window và Probe.
 el('log').innerHTML=f.logs.filter(r=>el('filter').selectedIndex||!['ACK','DATA'].includes(r[1])).slice(0,80).map(([t,k,m])=>'<div>'+t.toFixed(2)+' s <strong>'+k+'</strong>'+m+'</div>').join('') // Khung nhật ký lọc theo lựa chọn người dùng và hiển thị tối đa 80 sự kiện mới nhất.
 packets();graph() // Cuối mỗi lần vẽ lại, vị trí các gói tin và đồ thị 10 giây được cập nhật đồng bộ.
}
function frame(now){ // Hàm frame điều phối vòng lặp hoạt ảnh theo tốc độ làm tươi của trình duyệt.
 if(running){ // Chỉ tích lũy thời gian và tiến bước mô phỏng khi người dùng đang bật phát.
  elapsed+=Math.min(200,now-last)*+el('speed').value // Thời gian thực giữa hai khung hình được giới hạn ở 200 ms rồi nhân hệ số tốc độ xem.
  if(elapsed>=50){ // Khi thời gian tích lũy đủ 50 ms, hệ thống thực thi một hoặc nhiều bước mô phỏng tương ứng.
   while(elapsed>=50){elapsed-=50;f.tick()} // Vòng lặp bảo đảm mỗi bước tick luôn cố định đúng 50 ms bất kể tốc độ phát hình.
   draw() // Giao diện được làm mới sau khi trạng thái đối tượng Flow thay đổi.
  }else packets() // Giữa hai bước mô phỏng, vị trí các chấm gói tin vẫn tiếp tục được cập nhật mượt mà.
 }
 last=now;requestAnimationFrame(frame) // Mốc thời gian khung hình hiện tại được lưu lại và hẹn khung hình tiếp theo.
}
function download(name,header,rows){ // Hàm download đóng gói bảng số liệu thành tệp CSV để trình duyệt tải về máy.
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([header+'\n'+rows.map(r=>r.join(',')).join('\n')],{type:'text/csv'}))
 a.download=name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
el('csv').onclick=()=>download('FlowSim','s,free_KiB,used_KiB,rx_KiB_s,received_B,read_B,sender_rwnd_B,zero_count,probe_count',f.history) // Nút Xuất CSV tải toàn bộ 9 cột lịch sử mô phỏng từ đầu lần chạy.
document.querySelectorAll('nav button').forEach((b,i)=>b.onclick=()=>{ // Ba nút điều hướng trên đầu trang chuyển đổi giữa ba mục Mô phỏng, TCP thực và Giải thích.
 running=false // Khi chuyển sang tab khác, chế độ phát tự động tạm dừng để giữ nguyên trạng thái.
 $('nav .active').classList.remove('active');b.classList.add('active')
 document.querySelectorAll('section').forEach((s,j)=>s.hidden=i!==j);draw()
})
let samples=[] // Đoạn mã từ đây đến dòng 115 phục vụ tab mở rộng đo socket TCP thực trên máy.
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
el('case').value=3;reset(true);window.onresize=graph;requestAnimationFrame(frame) // Ứng dụng khởi chạy mặc định ở kịch bản Phục hồi, tự vẽ lại khi đổi cỡ màn hình và kích hoạt vòng lặp hoạt ảnh.