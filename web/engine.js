// Mô hình chạy theo thời gian rời rạc với mỗi bước 50 ms và mọi phép tính đều dùng đơn vị byte nguyên.
const scenarios = [ // Mảng kịch bản mẫu gồm tên, tốc độ gửi (KiB/s), tốc độ đọc (KiB/s) và dung lượng đệm (KiB).
 ['Bình thường',50,100,64], ['Đọc chậm',100,20,64],
 ['Zero Window',100,0,64], ['Phục hồi',100,0,64],
 ['Bộ đệm nhỏ',100,20,8], ['Bộ đệm lớn',100,20,256]
]
class Flow { // Lớp Flow quản lý toàn bộ trạng thái hai đầu kết nối và hàng đợi gói tin.
 constructor(id=3,rtt=200){ // Hàm khởi tạo nạp mặc định kịch bản Phục hồi (id = 3) với RTT bằng 200 ms.
  const [,send,read,cap]=scenarios[id] // Tham số tốc độ gửi, tốc độ đọc và dung lượng đệm được lấy từ kịch bản đã chọn.
  Object.assign(this,{id,send,read,cap:cap*1024,delay:rtt/100,auto:id===3, // Dung lượng đệm đổi ra byte, độ trễ một chiều bằng rtt/100 bước và cờ tự đọc lại chỉ bật ở kịch bản Phục hồi.
   t:0,sent:0,received:0,consumed:0,ack:0,win:cap*1024,lastAdv:cap*1024, // Các bộ đếm byte bắt đầu từ 0 và cửa sổ nhận ban đầu bằng toàn bộ dung lượng đệm.
   queue:[],logs:[],history:[],zeros:0,probes:0,rate:0,next:Infinity}) // Hàng đợi đường truyền, nhật ký, lịch sử đồ thị và bộ hẹn giờ thăm dò được khởi tạo ở trạng thái trống.
  this.log('START',scenarios[id][0]) // Nhật ký ghi lại sự kiện bắt đầu kèm tên kịch bản.
  this.sample() // Mẫu trạng thái ban đầu tại giây 0 được lưu vào lịch sử.
 }
 get free(){return this.cap-this.received+this.consumed} // Chỗ trống thực tế tại bên nhận bằng dung lượng đệm trừ đi số byte đã nhận nhưng chưa đọc.
 get available(){return this.win-(this.sent-this.ack)} // Hạn mức gửi thêm tại bên gửi bằng cửa sổ đã biết trừ đi số byte đã phát nhưng chưa được xác nhận.
 log(type,msg){this.logs.unshift([this.t/20,type,msg]);this.logs.length=Math.min(400,this.logs.length)} // Sự kiện mới nhất được đưa lên đầu nhật ký và danh sách giữ tối đa 400 dòng.
 packet(kind,n=0){ // Hàm tạo một gói tin và đưa vào hàng đợi đường truyền.
  this.queue.push({kind,n,start:this.t,end:this.t+this.delay,ack:this.received,w:this.free}) // Gói tin chốt cứng mốc xác nhận và chỗ trống ngay tại thời điểm phát đi để phản ánh đúng độ trễ mạng.
  if(kind==='ACK'||kind==='UPDATE')this.lastAdv=this.free // Bên nhận ghi nhớ giá trị cửa sổ gần nhất đã quảng bá trong gói ACK hoặc UPDATE.
 }
 tick(){ // Hàm tick thực hiện trọn vẹn một bước mô phỏng tương ứng 50 ms.
  this.t++ // Đồng hồ rời rạc tăng thêm một bước (0,05 giây).
  if(this.auto&&this.t===100){this.read=80;this.log('APP','Ứng dụng đọc lại ở 80 KiB/s')} // Tại bước 100 (giây 5,00) của kịch bản Phục hồi, ứng dụng tự động bật tốc độ đọc lên 80 KiB/s.
  let reply=false // Cờ reply đánh dấu bên nhận cần gửi gói ACK phản hồi trong bước này.
  while(this.queue.length&&this.queue[0].end<=this.t){ // Các gói tin đã đi hết độ trễ một chiều được rút khỏi hàng đợi để xử lý trước.
   const p=this.queue.shift() // Gói tin đầu hàng đợi đến đích trước được lấy ra theo đúng thứ tự FIFO.
   if(p.kind==='DATA'){this.received+=p.n;reply=true} // Gói DATA đến nơi làm tăng tổng byte TCP đã nhận và kích hoạt gửi ACK.
   else if(p.kind==='PROBE'){reply=true} // Gói PROBE không cộng thêm dữ liệu mới mà chỉ yêu cầu bên nhận gửi lại ACK báo cửa sổ hiện tại.
   else { // Nhánh này xử lý các gói phản hồi ACK và UPDATE vừa về tới bên gửi.
    this.ack=p.ack // Bên gửi cập nhật vị trí byte mới nhất đã được bên nhận xác nhận tích lũy.
    if(p.w===0&&this.win>0){ // Cửa sổ chuyển từ dương sang 0 đánh dấu thời điểm bên gửi bước vào trạng thái Zero Window.
     this.zeros++;this.wait=20;this.next=this.t+this.wait // Bộ đếm Zero Window tăng thêm 1 và bộ hẹn giờ thăm dò khởi đầu ở mức 20 bước (1 giây).
     this.log('ZERO','Sender nhận rwnd = 0 B, dừng DATA mới') // Nhật ký ghi nhận sự kiện đóng cửa sổ tại bên gửi.
    }else if(p.w>0&&!this.win){ // Cửa sổ chuyển từ 0 sang dương đánh dấu thời điểm cửa sổ nhận được mở lại.
     this.next=Infinity;this.log('OPEN','Mở lại cửa sổ '+p.w+' B') // Lịch thăm dò bị hủy ngay lập tức và sự kiện mở lại cửa sổ được ghi vào nhật ký.
    }
    this.win=p.w // Bên gửi cập nhật cửa sổ nhận mới nhất từ gói phản hồi vừa tới.
    if(this.t%5===0||p.kind==='UPDATE'||!p.w)this.log(p.kind,'ACK '+p.ack+' · rwnd '+p.w+' B') // Nhật ký lưu lại các gói UPDATE, gói báo cửa sổ 0 và lấy mẫu định kỳ các gói ACK.
   }
  }
  const bytes=r=>Math.floor(r*1024*this.t/20)-Math.floor(r*1024*(this.t-1)/20) // Hiệu hai tổng phần nguyên liên tiếp giúp tính chính xác số byte của bước hiện tại mà không tích lũy sai số làm tròn.
  this.consumed+=Math.min(this.received-this.consumed,bytes(this.read)) // Ứng dụng đọc dữ liệu ra khỏi bộ đệm với lượng không vượt quá dữ liệu đang chờ và hạn mức tốc độ đọc.
  if(reply)this.packet('ACK') // Bên nhận tạo gói ACK mang giá trị chỗ trống mới sau khi ứng dụng đã đọc.
  else if(this.free>this.lastAdv&&(this.lastAdv===0||this.free-this.lastAdv>=Math.min(4096,this.cap/2)||this.free===this.cap))this.packet('UPDATE') // Bên nhận chủ động gửi Window Update khi chỗ trống tăng từ 0, tăng đủ ngưỡng hoặc đệm vừa trống hoàn toàn.
  if(!this.win&&this.t>=this.next){ // Khi cửa sổ tại bên gửi bằng 0 và tới hạn hẹn giờ, bên gửi thực hiện thăm dò cửa sổ.
   this.packet('PROBE');this.probes++;this.log('PROBE','Thăm dò bằng 1 byte cũ') // Gói PROBE được phát đi và bộ đếm số lần thăm dò tăng thêm 1.
   this.wait=Math.min(1200,this.wait*2);this.next=this.t+this.wait // Chu kỳ thăm dò kế tiếp tăng gấp đôi theo cấp số nhân và bị chặn trên ở 1.200 bước (60 giây).
  }
  const n=Math.min(bytes(this.send),this.available) // Số byte dữ liệu mới được phép phát bằng giá trị nhỏ hơn giữa hạn mức tốc độ gửi và hạn mức cửa sổ còn lại.
  if(n>0){ // Bên gửi chỉ tạo đợt dữ liệu mới khi lượng byte được phép phát lớn hơn 0.
   this.packet('DATA',n) // Đợt dữ liệu mới gồm n byte được đưa vào hàng đợi truyền tới bên nhận.
   if(this.t%5===1||n===this.available)this.log('DATA','Seq '+this.sent+' · '+n+' B') // Nhật ký ghi lại các đợt DATA tiêu biểu và đợt làm cạn hạn mức gửi.
   this.sent+=n // Tổng số byte đã phát tại bên gửi tăng thêm n.
  }
  this.sample() // Trạng thái sau khi kết thúc bước được ghi nhận vào mảng lịch sử.
 }
 sample(){ // Hàm sample tính tốc độ nhận trung bình trượt và lưu một dòng dữ liệu lịch sử.
  const prev=this.history[Math.max(0,this.history.length-20)] // Mốc đối chiếu lùi về tối đa 20 bước (1 giây) trước đó để tính tốc độ trung bình trượt.
  this.rate=prev?(this.received-prev[4])*20/Math.min(20,this.t)/1024:0 // Tốc độ nhận trung bình trượt bằng lượng byte nhận thêm trong cửa sổ tối đa 1 giây đổi sang KiB/s.
  this.history.push([this.t/20,this.free/1024,(this.cap-this.free)/1024,this.rate,this.received,this.consumed,this.win,this.zeros,this.probes]) // Hàng lịch sử lưu đầy đủ 9 cột số liệu dùng cho đồ thị và tính năng xuất CSV.
 }
}
if(typeof module!=='undefined')module.exports={Flow,scenarios} // Xuất lớp Flow và mảng kịch bản để bộ kiểm thử Node.js gọi trực tiếp cùng lõi mô phỏng.