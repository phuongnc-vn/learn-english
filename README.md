# English for IT PM

Web tĩnh (PWA) để học tiếng Anh theo lộ trình A1 → IT PM → PMP. Không cần backend, không dùng thư viện ngoài. Tiến độ lưu trong localStorage của trình duyệt.

- Đặc tả: [docs/SPEC.md](docs/SPEC.md)
- Danh mục 118 bài: [LESSONS.md](LESSONS.md). Đây là nguồn cấu trúc cho `content/index.json`.

## Cấu trúc

```
index.html, style.css, app.js   giao diện + logic (vanilla JS)
sw.js, manifest.json, icon.svg  PWA, chạy offline
content-src/*.txt               nội dung bài học (định dạng dễ sửa)
content/*.json                  file sinh ra từ content-src, web đọc file này
tools/build_content.py          script sinh content/*.json + kiểm tra lỗi
```

## Chạy thử trên máy

```bash
cd "D:\Source code\study\learn-english"
python -m http.server 8000
```

Mở http://localhost:8000. Không mở trực tiếp `index.html` bằng file:// vì trình duyệt chặn fetch file JSON.

## Sửa hoặc thêm nội dung

1. Sửa file trong `content-src/` (cú pháp ở đầu `tools/build_content.py`).
2. Chạy `python tools/build_content.py`. Script báo lỗi nếu thiếu bài, thiếu câu hỏi, đáp án trùng hoặc mã lỗi không tồn tại.
3. Script tự đổi VERSION trong `sw.js`, nên điện thoại sẽ tải nội dung mới ở lần mở sau.

Ví dụ một câu hỏi:

```
q: The client ___ a weekly report. | want | *wants | wanting | Ngôi 3 số ít → wants. | present_simple_s
q: Fill in: We ___ (update) the database. | =updated | update → updated. | past_regular
```

Dấu `*` đánh dấu đáp án đúng. Dấu `=` là câu điền từ, các đáp án chấp nhận cách nhau bằng ` / `.

## Đưa lên GitHub Pages

```bash
git init
git add .
git commit -m "English for IT PM v1"
git branch -M main
git remote add origin https://github.com/<user>/learn-english.git
git push -u origin main
```

Trên GitHub: Settings → Pages → Source: "Deploy from a branch" → Branch `main`, thư mục `/ (root)` → Save. Sau 1–2 phút web có địa chỉ `https://<user>.github.io/learn-english/`.

Lưu ý: GitHub Pages với repo **private** cần gói trả phí (Pro/Team). Với gói Free, repo phải public. Nội dung bài học không có dữ liệu cá nhân; tiến độ học chỉ nằm trên điện thoại.

## Cài lên điện thoại

Mở link GitHub Pages bằng Chrome (Android) hoặc Safari (iPhone) → menu → "Thêm vào màn hình chính". Sau lần mở đầu, web chạy được khi không có mạng.

## Sao lưu tiến độ

Cài đặt → "Xuất file JSON". Nên làm mỗi tuần (web nhắc sau 7 ngày). Đổi điện thoại thì dùng "Nhập file JSON".
