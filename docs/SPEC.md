# Đặc tả hệ thống: Web học tiếng Anh cho IT PM (Phương án A)

> Phiên bản: 1.0 (đã chốt 2026-12-18) · Ngày: 2026-12-18 · Người duyệt: PhuongNC
> Tài liệu đi kèm: `LESSONS.md` (danh mục 118 bài học)

## 1. Mục tiêu và phạm vi

Một website tĩnh, chạy offline trên điện thoại (PWA), để học theo lộ trình 4 giai đoạn. Mỗi bài có ô check tự tick khi đạt. Trang chủ hiển thị % hoàn thành.

**Trong phạm vi v1**
- Học theo bài: lý thuyết, ví dụ PM, trắc nghiệm tự chấm, giải thích từng câu.
- Tự tick bài khi đạt, hiện % tiến độ tổng và theo giai đoạn.
- Sổ lỗi tự động: ghi câu sai, đếm số lần lặp.
- Lưu dữ liệu trên máy (localStorage), có xuất/nhập file JSON để sao lưu.
- Nội dung đầy đủ **P0 + P1 + P2** (67 bài). P3–P4 hiện trong danh mục, đánh dấu "Sắp có".
- Bài trong cùng giai đoạn mở tự do; chỉ khoá giữa các giai đoạn.

**Ngoài phạm vi v1** (để dành cho Phương án B: Laravel + Claude API)
- Đăng nhập, đồng bộ nhiều thiết bị.
- AI sinh câu hỏi mới và chấm bài viết tự do.

## 2. Màn hình

| # | Màn hình | Nội dung chính |
| --- | --- | --- |
| S1 | Trang chủ (Dashboard) | Thanh % tổng, % từng giai đoạn, nút "Học tiếp" mở bài kế tiếp, số lỗi trọng điểm đang mở |
| S2 | Lộ trình | Danh sách giai đoạn → chủ đề → bài, mỗi bài có ô check và điểm cao nhất |
| S3 | Bài học | 7 bước theo thứ tự, thanh tiến trình nhỏ trong bài |
| S4 | Kết quả bài | Điểm, giải thích từng câu đúng/sai, bài đạt hay chưa, gợi ý bước tiếp |
| S5 | Sổ lỗi | Bảng lỗi: loại lỗi, câu sai, câu đúng, số lần, trạng thái; lọc theo trạng thái |
| S6 | Cài đặt | Xuất/nhập JSON tiến độ, xoá dữ liệu, bật/tắt đọc phát âm |

### Luồng một bài học (S3)

Lý thuyết và ví dụ luôn đi trước, sau đó mới làm câu hỏi (chỉnh ngày 2026-12-18):

1. **Giải thích**: lý thuyết tiếng Việt, có công thức.
2. **Ví dụ PM**: 5–6 câu tiếng Anh, có nút nghe phát âm.
3. **Ôn lỗi cũ**: 3 câu lấy từ sổ lỗi (ưu tiên lỗi "Trọng điểm"), làm khởi động trước trắc nghiệm. Bỏ qua nếu sổ lỗi trống.
4. **Trắc nghiệm**: 5–10 câu. Làm hết mới bấm "Nộp bài", không hiện đáp án trước.
5. **Chấm và giải thích**: từng câu đúng/sai kèm lý do; câu sai được ghi vào sổ lỗi.
6. **Tự viết**: 3 câu về dự án thật. v1 không chấm tự động: có nút "Sao chép để gửi Claude" để dán vào project chat nhờ chữa.
7. **Từ vựng**: 5 từ/cụm từ, có nút "Xuất sang Anki" (CSV).

## 3. Quy tắc hoàn thành (nguồn của ô check và %)

| Đối tượng | Điều kiện hoàn thành |
| --- | --- |
| Bài thường | Điểm trắc nghiệm ≥ 80% trong 1 lần làm |
| Chủ đề | Mọi bài trong chủ đề đã hoàn thành **và** 2 lần làm gần nhất của bài cuối chủ đề đều ≥ 80% |
| Bài kiểm tra cuối giai đoạn | Điểm ≥ 75% |
| Giai đoạn | Mọi chủ đề hoàn thành và bài kiểm tra cuối giai đoạn đạt. Lúc đó giai đoạn sau mới mở khoá |
| Bỏ qua chủ đề | Từ kết quả P0-00 hoặc bài test nhanh 10 câu ≥ 90%: các bài trong chủ đề được tick với nhãn "Bỏ qua" |

**Công thức tiến độ**
- % tổng = số bài đã tick / 118 × 100.
- % giai đoạn = số bài đã tick trong giai đoạn / số bài của giai đoạn × 100.
- Bài "Bỏ qua" vẫn tính là đã tick.

**Gợi ý sau khi chấm** (màn S4)

| Điểm | Gợi ý |
| --- | --- |
| ≥ 80% | Sang bài tiếp |
| 60–79% | Làm lại với bộ câu hỏi khác của cùng bài |
| < 60% | Đọc lại phần giải thích rồi làm lại |

**Sổ lỗi**
- Mỗi câu sai tạo hoặc cập nhật 1 dòng theo `errorType`. Lặp ≥ 3 lần → trạng thái "Trọng điểm".
- Làm đúng câu cùng loại 3 lần liên tiếp → "Đã khắc phục".

## 4. Cấu trúc dữ liệu

### 4.1 Nội dung bài học (file tĩnh, `content/P1-01a.json`)

```json
{
  "id": "P1-01a",
  "phase": "P1",
  "topic": "P1-01",
  "title": "Động từ to be: khẳng định",
  "type": "lesson",
  "theory_md": "**to be** có 3 dạng ở hiện tại: am / is / are ...",
  "formula": "I + am | He/She/It + is | You/We/They + are",
  "examples": [
    { "en": "I am the project manager.", "vi": "Tôi là quản lý dự án." }
  ],
  "quiz": [
    {
      "id": "P1-01a-q1",
      "kind": "single_choice",
      "question": "The developers ___ in the meeting room.",
      "options": ["am", "is", "are"],
      "answer": 2,
      "explain_vi": "Chủ ngữ số nhiều (The developers) đi với are.",
      "errorType": "to_be_agreement"
    }
  ],
  "quiz_alt": [],
  "writing_prompt_vi": "Viết 3 câu giới thiệu bạn và team của bạn.",
  "vocab": [
    { "en": "stakeholder", "vi": "bên liên quan", "example": "We meet the stakeholders every month." }
  ]
}
```

- `kind` trong v1: `single_choice`, `fill_blank` (so khớp không phân biệt hoa thường, chấp nhận nhiều đáp án).
- `quiz_alt`: bộ câu hỏi dự phòng để làm lại không trùng câu.
- `content/index.json`: danh sách giai đoạn → chủ đề → bài, sinh từ `LESSONS.md`.

### 4.2 Tiến độ người học (localStorage key `epm.progress.v1`)

```json
{
  "version": 1,
  "lessons": {
    "P1-01a": { "status": "done", "best": 90, "attempts": [70, 90], "doneAt": "2026-12-20" }
  },
  "errors": {
    "to_be_agreement": { "count": 3, "streakCorrect": 0, "status": "focus", "samples": ["P1-01a-q1"] }
  },
  "settings": { "tts": true }
}
```

- `status` bài: `locked` | `open` | `done` | `skipped`.
- `status` lỗi: `tracking` | `focus` | `fixed`.

## 5. Công nghệ và hosting

| Hạng mục | Đề xuất | Lý do |
| --- | --- | --- |
| Frontend | HTML + JavaScript thuần (không thư viện) | Nhẹ, chạy offline hoàn toàn, không cần build |
| Nội dung | File JSON tĩnh trong `content/` | Tách nội dung khỏi code, Claude soạn được từng file |
| Lưu trữ | localStorage + xuất/nhập JSON | Không cần server, 0đ |
| Phát âm | Web Speech API (`speechSynthesis`) của trình duyệt | Miễn phí, không cần file audio |
| Offline | PWA: `manifest.json` + service worker | Thêm vào màn hình chính, học không cần mạng |
| Hosting | GitHub Pages (đã chốt) | Miễn phí, URL ổn định nên localStorage không mất |

Source lưu tại `D:\Source code\study\learn-english`.

### Cấu trúc thư mục

```
english-pm/
├── index.html
├── app.js
├── style.css
├── manifest.json
├── sw.js
└── content/
    ├── index.json
    ├── P0-00.json
    └── P1-01a.json ... P1-12c.json
```

## 6. Kế hoạch triển khai

| Mốc | Công việc | Ước tính | Kết quả kiểm tra được |
| --- | --- | --- | --- |
| M0 | Review và chốt tài liệu này | 1 ngày (bạn) | Đặc tả được duyệt |
| M1 | Khung web: S1–S6, logic chấm, tick, %, sổ lỗi | 1–2 ngày | Chạy được với 2 bài mẫu P1-01a, P1-01b |
| M2 | Nội dung P0-00 + P1-01 → P1-06 (17 bài) | 1–2 ngày | Học được nửa đầu P1 trên điện thoại |
| M3 | Nội dung P1-07 → P1-12 (16 bài) + PWA offline | 1–2 ngày | Hoàn thành P1, cài lên màn hình chính |
| M4 | Nội dung P2 (34 bài) | 2–3 ngày | P2 mở khi qua kiểm tra cuối P1 |

Ước tính là giả định, dựa trên việc Claude soạn nội dung JSON và bạn review. Khối lượng lớn nhất là nội dung: khoảng 10 câu hỏi chính + 5 câu dự phòng cho mỗi bài, tức khoảng 500 câu cho P0 + P1.

**Chi phí:** 0đ (GitHub Pages miễn phí, không dùng API).

## 7. Rủi ro

| Rủi ro | Ảnh hưởng | Cách xử lý |
| --- | --- | --- |
| Xoá dữ liệu trình duyệt làm mất tiến độ | Mất toàn bộ tick và sổ lỗi | Nút xuất JSON; nhắc sao lưu mỗi 7 ngày |
| Câu hỏi soạn sẵn có đáp án sai | Học sai | Bạn review nội dung theo từng mốc; có nút "Báo câu sai" ghi vào danh sách cần sửa |
| Học trên 2 thiết bị | Tiến độ không đồng bộ | v1 chỉ dùng 1 thiết bị chính; đồng bộ để Phương án B |
| Bài tự viết không được chấm tự động | Thiếu phản hồi kỹ năng viết | Nút sao chép gửi Claude trong project chat |

## 8. Quyết định đã chốt (2026-12-18)

1. Hosting: GitHub Pages.
2. Phạm vi v1: P0 + P1 + P2.
3. Giữ ngưỡng: bài 80%, kiểm tra cuối giai đoạn 75%.
4. Bài mở tự do trong giai đoạn; chỉ khoá giữa các giai đoạn.
