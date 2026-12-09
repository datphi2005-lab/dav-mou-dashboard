# DAV MOU Dashboard

Dashboard tương tác, toàn trang, về các bản ghi nhớ hợp tác (MOU) của Học viện Ngoại giao Việt Nam, 1996–2026, trình bày theo phong cách infographic.

Logo Học viện lấy từ website chính thức dav.edu.vn (`assets/img/`).

**Xem trực tiếp:** https://datphi2005-lab.github.io/dav-mou-dashboard/

## Nội dung

- Chỉ số chính: tổng số MOU, số quốc gia đối tác, quốc tế / trong nước, tự động gia hạn, năm ký nhiều nhất
- Số MOU theo năm (theo năm / lũy kế)
- Loại đối tác, khu vực, bản đồ thế giới, top 10 quốc gia
- Thời hạn hiệu lực, lãnh đạo ký nhiều nhất, MOU mới nhất
- Bảng danh sách đầy đủ: tìm kiếm không dấu, sắp xếp, phân trang, tải CSV

Mọi biểu đồ lọc chéo với nhau: chọn bộ lọc ở thanh trên cùng, hoặc bấm vào cột năm, phần biểu đồ tròn, thanh khu vực, quốc gia trên bản đồ.

## Cập nhật dữ liệu

Trang đọc dữ liệu từ `data/mou.json`, được tạo từ file Excel gốc:

```bash
pip install openpyxl
python3 scripts/build_data.py path/to/mou_data.xlsx
```

File Excel cần có các cột: `STT | QUỐC GIA | ĐỐI TÁC | QUY MÔ | MOU | NGÀY KÝ | NGƯỜI KÝ | THỜI GIAN HIỆU LỰC`.
Nếu có quốc gia mới, thêm vào bảng `COUNTRIES` trong `scripts/build_data.py` (tên hiển thị, tên tiếng Anh trên bản đồ, khu vực).

## Chạy thử trên máy

```bash
python3 -m http.server 8000
# mở http://localhost:8000
```

## Công nghệ

HTML/CSS/JS thuần, biểu đồ [Apache ECharts](https://echarts.apache.org/) (CDN), bản đồ thế giới từ bộ dữ liệu mẫu của ECharts. Không cần build.
