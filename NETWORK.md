# T5 — Ghi chú kỹ thuật và bằng chứng

## 1. Vì sao bộ đệm không tràn?

Gọi B là dung lượng, R là số byte đã nhận, D là số byte đã được ứng dụng đọc. Mô hình nhận đúng thứ tự nên rwnd = B − R + D. ACK mang R và W = rwnd tại lúc phát. Sender chỉ gửi thêm tối đa W − (sent − ACK). Mép phải ACK + W bằng B + D tại thời điểm quảng bá. Vì D không giảm nên các byte đang bay vẫn có chỗ khi đến nơi. Xem getter free, available và tick() trong web/engine.js.

## 2. Chờ ACK khác Zero Window thế nào?

Tại giây 6,4 ở [ảnh phục hồi](evidence/recovery.png), W = 16 KiB, còn 16 KiB chưa ACK. Vì thế hạn mức còn lại bằng 0 dù cửa sổ dương. Tại [ảnh cửa sổ đóng](evidence/zero.png), W bằng 0. Probe được biểu diễn như một byte cũ, không cộng vào goodput. Timer khởi đầu 1 s rồi nhân đôi tới 60 s. Tham khảo [RFC 9293 §3.8.6.1](https://www.rfc-editor.org/rfc/rfc9293.html#section-3.8.6.1).

## 3. Quy tắc cập nhật và bằng chứng

Khi có DATA hoặc probe đến, mô hình phản hồi ACK sau bước đọc. Nếu không, gửi UPDATE khi cửa sổ tăng từ 0, khi phần tăng đạt min(4 KiB, B/2) hoặc khi đệm vừa rỗng. Đây là lựa chọn minh họa. Không mô phỏng mất gói, TCP handshake, cwnd, delayed ACK hoặc window scaling. Một đợt không nhất thiết là một segment thật.

Ở RTT 200 ms, giây 0,75 bộ đệm đầy, giây 0,85 Sender mới biết. Kịch bản dừng đọc tạo 3 probe trong 10 s. Kịch bản phục hồi tạo 2 probe, đọc lại ở giây 5, nhận UPDATE sau 100 ms. Xem [sáu kết quả](evidence/sim.csv).

## 4. TCP thật chứng minh gì?

[CSV socket](evidence/tcp.csv) ghi byte tích lũy được send() chấp nhận, byte recv() trả về và số lần send() gặp BlockingIOError. Từ 0,25 đến 3 s, số byte gửi giữ ở 57344, số lần bị chặn tăng 46 → 652. Đến giây 8 ứng dụng đọc được 8904704 byte. Không lấy sent − read làm dung lượng đệm nhận vì còn có dữ liệu trong bộ đệm gửi và trên đường truyền. SO_RCVBUF là cấu hình socket, không phải giá trị Window trong từng ACK.

## 5. Kiểm tra bằng Wireshark nếu có Npcap

Chỉ bắt thí nghiệm của mình. Chạy trực tiếp trên máy, chọn adapter loopback, bắt đầu capture trước khi bấm Đo. Sau 8 s dừng capture. Dùng bộ lọc hiển thị tcp.port == PORT với PORT lấy từ giao diện của lần đo, sau đó lọc tcp.stream tương ứng. Xem Window size, Calculated window size, ACK và cờ phân tích tcp.analysis.zero_window, tcp.analysis.zero_window_probe, tcp.analysis.window_update. Giữ cả bắt tay để biết hệ số scale. Chỉ xuất các gói thuộc stream này. Sự kiện thực phụ thuộc hệ điều hành. Không có pcap trong bộ kết quả hiện tại.

## 6. Kiểm tra web

Mở DevTools → Network, tải lại trang, xem GET / và /health khi truy cập đường dẫn đó. Trong TCP thực xem WS /live và các khung JSON. Cổng HTTP khác cổng socket đo. Bản mở file trực tiếp không có HTTP, WS hay socket thật.
