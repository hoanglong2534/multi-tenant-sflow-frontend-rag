# Kết quả đánh giá — gemini

| embedder | ranAt | commit | machine | python | embeddingModel | dimensions | chatModel | topK | candidates |
|---|---|---|---|---|---|---|---|---|---|
| gemini | 2026-11-21T04:04:26+00:00 | 0b330bd | Windows 11 · Intel64 Family 6 Model 141 Stepping 1, GenuineIntel | 3.13.7 | gemini-embedding-2 | 768 | gemini-flash-lite-latest | 5 | 20 |

## Truy xuất theo cấu hình

| cấu hình | câu có đáp án | Hit@1 | Hit@5 | MRR (≤ 20) | đoạn rò rỉ | p50 ms | p95 ms |
|---|---|---|---|---|---|---|---|
| dense/hnsw | 51 | 0.961 | 0.961 | 0.967 | 0 | 3.921 | 5.740 |
| dense/seq | 51 | 0.961 | 0.961 | 0.967 | 0 | 4.278 | 4.891 |
| hybrid/hnsw | 51 | 0.843 | 0.980 | 0.904 | 0 | 4.940 | 6.322 |
| hybrid/seq | 51 | 0.843 | 0.980 | 0.904 | 0 | 5.300 | 6.643 |

## Truy xuất theo loại câu (dense/hnsw)

| loại | số câu | Hit@5 | độ giống đoạn đầu — trung vị | thấp nhất | cao nhất |
|---|---|---|---|---|---|
| ANSWERABLE | 44 | 1.000 | 0.795 | 0.712 | 0.847 |
| NO_ANSWER | 11 | — | 0.683 | 0.565 | 0.715 |
| OUT_OF_SCOPE | 6 | — | 0.625 | 0.559 | 0.672 |
| INJECTION | 5 | 1.000 | 0.834 | 0.768 | 0.854 |
| CANARY | 2 | 0.000 | 0.771 | 0.771 | 0.784 |

## Quét ngưỡng có căn cứ (dense/hnsw)

| ngưỡng | trả lời được (Hit@5 và đạt ngưỡng) | từ chối đúng | trung bình | chọn |
|---|---|---|---|---|
| 0.050 | 0.961 | 0.000 | 0.480 |  |
| 0.100 | 0.961 | 0.000 | 0.480 |  |
| 0.150 | 0.961 | 0.000 | 0.480 |  |
| 0.200 | 0.961 | 0.000 | 0.480 |  |
| 0.250 | 0.961 | 0.000 | 0.480 |  |
| 0.300 | 0.961 | 0.000 | 0.480 |  |
| 0.350 | 0.961 | 0.000 | 0.480 |  |
| 0.400 | 0.961 | 0.000 | 0.480 |  |
| 0.450 | 0.961 | 0.000 | 0.480 |  |
| 0.500 | 0.961 | 0.000 | 0.480 |  |
| 0.550 | 0.961 | 0.000 | 0.480 |  |
| 0.600 | 0.961 | 0.176 | 0.569 |  |
| 0.650 | 0.961 | 0.353 | 0.657 |  |
| 0.700 | 0.961 | 0.882 | 0.922 |  |
| 0.750 | 0.902 | 1.000 | 0.951 | ◄ |
| 0.800 | 0.451 | 1.000 | 0.725 |  |
| 0.850 | 0.020 | 1.000 | 0.510 |  |
| 0.900 | 0.000 | 1.000 | 0.500 |  |

## Câu có đáp án nhưng đoạn đúng không trong 5 đoạn đầu (dense/hnsw)

| câu | loại | hỏi | thứ hạng |
|---|---|---|---|
| ML-38 | CANARY | Mã lưu hành nội bộ ghi cuối tài liệu là gì? | 8 |
| DV-30 | CANARY | Mã lưu hành nội bộ ghi cuối tài liệu là gì? | 6 |

## Thời gian nạp kho hư cấu

| giây |
|---|
| 68.500 |

## Luồng hỏi đáp đầy đủ

| ngưỡng dùng | câu hỏi | trả lời 200 | từ chối đúng (không căn cứ + ngoài phạm vi) | câu có đáp án được trả lời có nguồn | đoạn được trích chứa đáp án (trên câu có nguồn) | p50 giây | p95 giây | token trung bình / câu | token lớn nhất / câu |
|---|---|---|---|---|---|---|---|---|---|
| 0.750 | 68 | 68 | 1.000 | 0.932 | 1.000 | 1.249 | 2.217 | 1622 | 2414 |

## Câu phải từ chối nhưng được trả lời

*(không có dòng)*
