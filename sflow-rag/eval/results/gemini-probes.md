# Kết quả đánh giá — gemini-probes

| embedder | ranAt | commit | machine | python | embeddingModel | chatModel |
|---|---|---|---|---|---|---|
| gemini-probes | 2026-11-05T07:50:34+00:00 | bf3bf23 | Windows 11 · Intel64 Family 6 Model 141 Stepping 1, GenuineIntel | 3.13.7 | gemini-embedding-2 | gemini-flash-lite-latest |

## Mô hình

| mô hình cấu hình | tên hiển thị | phiên bản | token vào tối đa | token ra tối đa | có suy nghĩ |
|---|---|---|---|---|---|
| gemini-embedding-2 | Gemini Embedding 2 | 2 | 8192 | 1 | — |
| gemini-flash-lite-latest | Gemini Flash-Lite Latest | Gemini Flash-Lite Latest | 1048576 | 65536 | True |

## Token báo về

| lượt | token vào | token ra | token suy nghĩ | tổng | giây | trả lời | lỗi |
|---|---|---|---|---|---|---|---|
| mặc định (không đặt mức suy nghĩ) | 24 | 57 | — | 81 | 1.100 | Theo Bộ luật Lao động 2019, nhân viên ch | — |
| thinking_budget = 0 | — | — | — | — | — | — | 400 Request contains an invalid argument. |
| thinking_level = MINIMAL | 24 | 41 | — | 65 | 1.220 | Theo quy định của Bộ luật Lao động, nhân | — |
| thinking_level = LOW | — | — | — | — | — | — | 503 This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later. |
| nhúng một câu | — | — | — | — | — | không báo token — ước theo ký tự | — |

## Hạn mức phút của mô hình trả lời

| phép đo | lượt thành công trước khi bị chặn | giây | bị chặn | lỗi 503 gặp | hạn mức Gemini nêu |
|---|---|---|---|---|---|
| hỏi liên tục gemini-flash-lite-latest | 14 | 29.900 | True | 0 | [{"quotaId": "GenerateRequestsPerMinutePerProjectPerModel-FreeTier", "quotaValue": "15", "quotaMetric": "generativelanguage.googleapis.com/generate_content_free_tier_requests"}, {"retryDelay": "18s"}] |

## Nhúng theo lô tính lượt thế nào

| phép đo | lượt thành công trước khi bị chặn | giây | bị chặn | lỗi 503 gặp | hạn mức Gemini nêu | đoạn đã nhúng |
|---|---|---|---|---|---|---|
| nhúng lô 20 đoạn gemini-embedding-2 | 8 | 11.900 | True | 0 | [{"quotaId": "EmbedContentRequestsPerMinutePerUserPerProjectPerModel-FreeTier", "quotaValue": "100", "quotaMetric": "generativelanguage.googleapis.com/embed_content_free_tier_requests"}, {"retryDelay": "50s"}] | 160 |
