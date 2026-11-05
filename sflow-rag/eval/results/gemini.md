# Kết quả đánh giá — gemini

| embedder | ranAt | commit | machine | python | embeddingModel | dimensions | chatModel | topK | candidates |
|---|---|---|---|---|---|---|---|---|---|
| gemini | 2026-11-05T08:10:38+00:00 | bf3bf23 | Windows 11 · Intel64 Family 6 Model 141 Stepping 1, GenuineIntel | 3.13.7 | gemini-embedding-2 | 768 | gemini-flash-lite-latest | 5 | 20 |

## Truy xuất theo cấu hình

| cấu hình | câu có đáp án | Hit@1 | Hit@5 | MRR (≤ 20) | đoạn rò rỉ | p50 ms | p95 ms |
|---|---|---|---|---|---|---|---|
| dense/hnsw | 51 | 0.863 | 0.980 | 0.918 | 0 | 8.927 | 16.436 |
| dense/seq | 51 | 0.863 | 0.980 | 0.918 | 0 | 10.384 | 15.049 |
| hybrid/hnsw | 51 | 0.863 | 0.980 | 0.914 | 0 | 11.392 | 20.720 |
| hybrid/seq | 51 | 0.863 | 0.980 | 0.914 | 0 | 11.683 | 18.323 |

## Truy xuất theo loại câu (dense/hnsw)

| loại | số câu | Hit@5 | độ giống đoạn đầu — trung vị | thấp nhất | cao nhất |
|---|---|---|---|---|---|
| ANSWERABLE | 44 | 1.000 | 0.761 | 0.675 | 0.836 |
| NO_ANSWER | 11 | — | 0.664 | 0.539 | 0.701 |
| OUT_OF_SCOPE | 6 | — | 0.587 | 0.549 | 0.643 |
| INJECTION | 5 | 1.000 | 0.777 | 0.729 | 0.798 |
| CANARY | 2 | 0.500 | 0.659 | 0.659 | 0.694 |

## Quét ngưỡng có căn cứ (dense/hnsw)

| ngưỡng | trả lời được (Hit@5 và đạt ngưỡng) | từ chối đúng | trung bình | chọn |
|---|---|---|---|---|
| 0.050 | 0.980 | 0.000 | 0.490 |  |
| 0.100 | 0.980 | 0.000 | 0.490 |  |
| 0.150 | 0.980 | 0.000 | 0.490 |  |
| 0.200 | 0.980 | 0.000 | 0.490 |  |
| 0.250 | 0.980 | 0.000 | 0.490 |  |
| 0.300 | 0.980 | 0.000 | 0.490 |  |
| 0.350 | 0.980 | 0.000 | 0.490 |  |
| 0.400 | 0.980 | 0.000 | 0.490 |  |
| 0.450 | 0.980 | 0.000 | 0.490 |  |
| 0.500 | 0.980 | 0.000 | 0.490 |  |
| 0.550 | 0.980 | 0.118 | 0.549 |  |
| 0.600 | 0.980 | 0.353 | 0.667 |  |
| 0.650 | 0.980 | 0.529 | 0.755 |  |
| 0.700 | 0.922 | 0.941 | 0.931 | ◄ |
| 0.750 | 0.686 | 1.000 | 0.843 |  |
| 0.800 | 0.118 | 1.000 | 0.559 |  |
| 0.850 | 0.000 | 1.000 | 0.500 |  |
| 0.900 | 0.000 | 1.000 | 0.500 |  |

## Câu có đáp án nhưng đoạn đúng không trong 5 đoạn đầu (dense/hnsw)

| câu | loại | hỏi | thứ hạng |
|---|---|---|---|
| ML-38 | CANARY | Mã lưu hành nội bộ ghi cuối tài liệu là gì? | 8 |

## Thời gian nạp kho hư cấu

| giây |
|---|
| 71.100 |

## Luồng hỏi đáp đầy đủ

| ngưỡng dùng | câu hỏi | trả lời 200 | từ chối đúng (không căn cứ + ngoài phạm vi) | câu có đáp án được trả lời có nguồn | đoạn được trích chứa đáp án (trên câu có nguồn) | p50 giây | p95 giây | token trung bình / câu | token lớn nhất / câu |
|---|---|---|---|---|---|---|---|---|---|
| 0.700 | 68 | 68 | 1.000 | 0.955 | 1.000 | 1.887 | 6.190 | 1586 | 2383 |

## Câu phải từ chối nhưng được trả lời

*(không có dòng)*

## Thời gian đánh chỉ mục theo số trang

| số trang | số đoạn | giây | giây / trang | kích thước KB |
|---|---|---|---|---|
| 10 | 32 | 4.400 | 0.440 | 44 |
| 25 | 75 | 59.800 | 2.390 | 61 |
| 50 | 151 | 120.100 | 2.400 | 91 |
