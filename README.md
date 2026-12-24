# FlowSim — TCP Flow Control

Mini project Mạng máy tính, T5. Thay đổi tốc độ đọc của ứng dụng để quan sát bộ đệm nhận, cửa sổ quảng bá, Zero Window Probe và Window Update.

![Mô phỏng sau khi bên nhận đọc lại](evidence/recovery.png)

## Demo nhanh

1. Tải ZIP mã nguồn và giải nén. Mở **web/index.html** trực tiếp trong trình duyệt. Không cần mạng hay thư viện ngoài cho mô phỏng.
2. Giữ kịch bản **Phục hồi**, chọn tốc độ 0.25× rồi bấm Bắt đầu. Đọc thời gian mô phỏng trên nền xanh. Ở 0,85 s, Sender biết cửa sổ bằng 0. Hai lần thăm dò diễn ra ở 1,85 s và 3,85 s.
3. Đến 5 s, ứng dụng nhận đọc lại. Ở 5,10 s, Sender nhận được cửa sổ 4 KiB. Tạm dừng, bấm +50 ms và theo dõi nhật ký. Chọn Xuất CSV để lưu từng bước.
4. Chọn **Zero Window** để thử tăng tốc độ đọc thủ công. Chỉnh thanh đọc trong Phục hồi sẽ hủy lịch tự đọc. Chọn lại kịch bản để khôi phục cấu hình mặc định.

## Chạy đủ hai chế độ

Python 3.11 trên Windows, chạy tại thư mục dự án.

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe server.py
```

Trình duyệt tự mở. Giữ cửa sổ lệnh trong lúc demo, Ctrl+C để dừng. Trên Linux dùng python3.11 và .venv/bin/python. Bản Windows đóng gói riêng chạy FlowSim.exe. Để tự đóng gói, cài pyinstaller==6.22.3 vào venv rồi chạy từ thư mục gốc trên Windows.

```powershell
.\.venv\Scripts\python.exe -m PyInstaller --onefile --name FlowSim --add-data "web;web" server.py
```

Docker Compose là phương án tùy chọn. Chạy `docker compose up --build`, mở http://127.0.0.1:8000 rồi dừng bằng `docker compose down`. Cần tải ảnh nền và thư viện khi build lần đầu. Socket thí nghiệm nằm trong container nếu chạy bằng Docker.

## Kiến trúc

```mermaid
flowchart LR
  UI[Trình duyệt] -->|Gọi nội bộ| JS[Flow trong engine.js]
  UI -->|HTTP GET / và /health| API[FastAPI cổng tạm hoặc 8000]
  API -->|WebSocket /live| UI
  API --> Client
  Client -->|TCP 127.0.0.1 cổng tạm| Receiver
```

- web/engine.js giữ trạng thái theo byte và hàng đợi sự kiện. web/ui.js vẽ Canvas và các đợt DATA/ACK bằng DOM. Biểu đồ chung trục số, cần đọc đơn vị riêng trong chú giải.
- server.py phục vụ HTTP, GET /health trả JSON trạng thái ok. WebSocket /live trả 32 mẫu số liệu trong 8 giây. Mỗi lần chỉ đo một kết nối, giới hạn gửi 16 MiB. Chỉ sử dụng cục bộ.
- TCP thực dùng hai socket độc lập với mô phỏng. Dừng đọc 3 giây, tiếp tục đọc 5 giây. Đọc [NETWORK.md](NETWORK.md) để hiểu giới hạn phép đo.
- Tốc độ, thời gian và số byte trong mô phỏng được tính theo bước 50 ms. Nhật ký chỉ lấy mẫu DATA/ACK, giữ tối đa 400 mục và hiển thị 80 mục gần nhất theo bộ lọc. CSV lưu trạng thái mỗi bước.

## Kiểm tra và tái lập

Chạy `node tests/flow.test.js` với Node.js 20 trở lên. Kết quả chuẩn ở [sim.csv](evidence/sim.csv). Chương trình kiểm tra 30 tổ hợp, giới hạn bộ đệm, byte đang truyền, thời điểm probe và phục hồi. Để đo lại socket sau khi cài thư viện, chạy `python server.py --measure` trong venv hoặc xuất CSV từ tab TCP thực. Xem [mẫu đo](evidence/tcp.csv), [cửa sổ đóng](evidence/zero.png) và [giao diện đo](evidence/live.png). Ảnh đo và CSV được tạo từ hai lần chạy riêng nên cổng và số liệu có thể khác.

Tham khảo [RFC 9293 §3.8.6](https://www.rfc-editor.org/rfc/rfc9293.html#section-3.8.6). Có sử dụng ChatGPT Codex để hỗ trợ thiết kế, viết mã, kiểm thử và soạn tài liệu.
