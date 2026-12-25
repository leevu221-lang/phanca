---
description: Quy chuẩn font chữ và độ đậm bắt buộc cho toàn bộ thiết kế trong dự án phanca.
---

# Quy Chuẩn Thiết Kế — Font Chữ & Độ Đậm (Typography Standard)

Áp dụng mặc định cho **tất cả các thiết kế giao diện, thẻ Portal, bảng dữ liệu, biểu mẫu và ảnh xuất Canvas PNG mới** trong dự án `phanca` (trừ khi người dùng chỉ định rõ một font đặc thù khác như font thư pháp Tết hoặc font nhãn đặc biệt).

## 1. Font chữ chuẩn bắt buộc
- **Font chính:** `'UTM Avo'` — dùng trực tiếp file font nội bộ đã tích hợp sẵn trong dự án (không phụ thuộc mạng, tải tức thì và hiển thị dấu tiếng Việt sắc nét trên mọi trình duyệt):
  - **Đậm (mặc định):** `assets/fonts/UTM-Avo-Bold.ttf` (đã ánh xạ `@font-face` cho cả `700`, `800`, `900` trong `sticker-giasoc.css` để tránh lỗi giả đậm/nhòe nét).
  - **Thường (chỉ dùng khi thật sự cần chú thích phụ):** `assets/fonts/UTM-Avo.ttf` (`400`).
- **Font stack chuẩn:**
  ```css
  font-family: 'UTM Avo', 'Be Vietnam Pro', 'Montserrat', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  ```

## 2. Độ đậm & tương phản chuẩn
- Dùng **`font-weight: 700`** (tương ứng nét đậm chuẩn của `UTM-Avo-Bold.ttf`) cho toàn bộ:
  - Tiêu đề nhóm, tiêu đề ô/thẻ Portal, mô tả trong thẻ Portal.
  - Banner tiêu đề, tiêu đề cột và toàn bộ nội dung chính trong bảng dữ liệu (`STT`, mã sản phẩm, tên sản phẩm, giá niêm yết, giá khuyến mãi, `% giảm`).
- **Không dùng nét mảnh (`400`–`500`)** cho nội dung chính hoặc cột số/giá.
- **Độ tương phản chữ:**
  - Tiêu đề & nội dung chính: đen đậm `#000000` (hoặc `#0f172a`).
  - Cột phụ / số tham chiếu (`STT`, `Giá bán NY`): xám đậm rõ nét `#1e293b` / `#334155`.
  - Mã sản phẩm: xanh `#1d4ed8`; Giá KM: đỏ `#dc2626`; `% Giảm`: xanh lá `#15803d`.

## 3. Xuất ảnh Canvas 2D / PNG
- Trước khi đo kích thước dòng hoặc vẽ chữ lên `<canvas>`, **bắt buộc** gọi nạp font trước:
  ```js
  await Promise.all([
    document.fonts.load('700 15px "UTM Avo"', sample),
    document.fonts.load('700 29px "UTM Avo"', sample),
    document.fonts.ready
  ]);
  ```
- Dùng đúng `font-weight: 700` với `'UTM Avo'` trên Canvas để ảnh PNG xuất ra khớp 1:1 với giao diện web ngay từ lần bấm đầu tiên.
