const assert=require('node:assert/strict') // Chương trình dùng thư viện kiểm chứng assert chuẩn của Node.js.
const {Flow,scenarios}=require('../web/engine') // Lớp Flow và danh sách kịch bản được nhập trực tiếp từ lõi mô phỏng web/engine.js.
console.log('scenario,first_full_s,first_zero_s,received_KiB,read_KiB,zeros,probes') // Dòng tiêu đề CSV ghi kết quả tổng hợp sáu kịch bản tại RTT 200 ms.
for(let id=0;id<6;id++)for(const rtt of [100,200,400,800,1000]){ // Hai vòng lặp duyệt toàn bộ 30 tổ hợp gồm 6 kịch bản và 5 mức RTT.
 const f=new Flow(id,rtt) // Đối tượng mô phỏng mới được khởi tạo cho từng tổ hợp tham số.
 let full,zero // Hai biến lưu thời điểm đầu tiên bộ đệm đầy và thời điểm đầu tiên bên gửi biết cửa sổ bằng 0.
 for(let i=0;i<200;i++){ // Mỗi tổ hợp chạy đúng 200 bước tương ứng 10 giây mô phỏng.
  f.tick() // Mô hình tiến thêm một bước 50 ms.
  if(!f.free)full??=f.t/20 // Thời điểm bộ đệm chạm mức đầy lần đầu được ghi lại một lần duy nhất.
  if(!f.win)zero??=f.t/20 // Thời điểm bên gửi nhận tin rwnd bằng 0 lần đầu được ghi lại một lần duy nhất.
  assert(f.free>=0&&f.free<=f.cap) // Chỗ trống tại bên nhận luôn nằm trong khoảng từ 0 đến dung lượng đệm.
  assert(f.available>=0&&f.available<=f.cap) // Hạn mức gửi thêm luôn nằm trong khoảng từ 0 đến dung lượng đệm.
  assert(f.ack<=f.received&&f.received<=f.sent) // Tổng byte đã xác nhận không vượt quá tổng đã nhận và tổng đã nhận không vượt quá tổng đã phát.
  assert.equal(f.sent-f.received,f.queue.reduce((n,p)=>n+p.n,0)) // Chênh lệch giữa byte đã phát và đã nhận luôn bằng tổng byte của các gói đang nằm trên đường truyền.
 }
 if(id===0)assert.equal(f.zeros,0) // Kịch bản Bình thường không xuất hiện lần đóng cửa sổ nào.
 if(id===2){assert.equal(f.received,f.cap);assert.equal(f.probes,3)} // Kịch bản Zero Window đầy đúng dung lượng đệm và phát đúng 3 lần thăm dò trong 10 giây.
 if(id===3){assert(f.win>0&&f.consumed>0);assert.equal(f.probes,2);assert(f.logs.some(r=>r[1]==='OPEN'))} // Kịch bản Phục hồi mở lại cửa sổ thành công sau đúng 2 lần thăm dò và có ghi sự kiện OPEN.
 if(rtt===200)console.log([scenarios[id][0],full??'-',zero??'-',f.received/1024,f.consumed/1024,f.zeros,f.probes].join(',')) // Các mốc đo tại RTT 200 ms được in ra màn hình theo định dạng CSV.
}
const f=new Flow(2) // Lần chạy riêng này kiểm tra kịch bản Zero Window ở cấu hình mặc định RTT 200 ms.
for(let i=0;i<180;i++)f.tick() // Mô phỏng chạy trong 180 bước (9 giây) khi ứng dụng ngừng đọc hoàn toàn.
assert.deepEqual(f.logs.filter(r=>r[1]==='PROBE').reverse().map(r=>r[0]),[1.85,3.85,7.85]) // Ba lần thăm dò diễn ra đúng tại các mốc 1,85 s, 3,85 s và 7,85 s theo chu kỳ 1 s, 2 s và 4 s.
f.read=200 // Tốc độ đọc của ứng dụng được tăng lên mức 200 KiB/s để kiểm tra quá trình xả đệm.
for(let i=0;i<40;i++)f.tick() // Mô phỏng chạy tiếp 40 bước (2 giây) sau khi ứng dụng đọc lại.
assert.equal(f.free,f.cap) // Sau 2 giây đọc nhanh, bộ đệm nhận trở về trạng thái trống hoàn toàn.