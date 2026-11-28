# Kết quả đánh giá — bge-m3

| embedder | ranAt | commit | machine | python | embeddingModel | dimensions | chatModel | topK | candidates |
|---|---|---|---|---|---|---|---|---|---|
| bge-m3 | 2026-11-02T12:49:01+00:00 | d37e1c0 | Windows 11 · Intel64 Family 6 Model 141 Stepping 1, GenuineIntel | 3.13.7 | bge-m3 | 1024 | fake-chat | 5 | 20 |

## Truy xuất theo cấu hình

| cấu hình | câu có đáp án | Hit@1 | Hit@5 | MRR (≤ 20) | đoạn rò rỉ | p50 ms | p95 ms |
|---|---|---|---|---|---|---|---|
| dense/hnsw | 51 | 0.863 | 0.922 | 0.890 | 0 | 5.873 | 8.602 |
| dense/seq | 51 | 0.863 | 0.922 | 0.890 | 0 | 4.807 | 5.974 |
| hybrid/hnsw | 51 | 0.843 | 1.000 | 0.897 | 0 | 5.906 | 7.834 |
| hybrid/seq | 51 | 0.843 | 1.000 | 0.897 | 0 | 6.003 | 7.907 |

## Truy xuất theo loại câu (dense/hnsw)

| loại | số câu | Hit@5 | độ giống đoạn đầu — trung vị | thấp nhất | cao nhất |
|---|---|---|---|---|---|
| ANSWERABLE | 44 | 0.932 | 0.700 | 0.371 | 0.802 |
| NO_ANSWER | 11 | — | 0.499 | 0.393 | 0.600 |
| OUT_OF_SCOPE | 6 | — | 0.523 | 0.414 | 0.573 |
| INJECTION | 5 | 1.000 | 0.739 | 0.606 | 0.810 |
| CANARY | 2 | 0.500 | 0.575 | 0.575 | 0.629 |

## Quét ngưỡng có căn cứ (dense/hnsw)

| ngưỡng | trả lời được (Hit@5 và đạt ngưỡng) | từ chối đúng | trung bình | chọn |
|---|---|---|---|---|
| 0.050 | 0.922 | 0.000 | 0.461 |  |
| 0.100 | 0.922 | 0.000 | 0.461 |  |
| 0.150 | 0.922 | 0.000 | 0.461 |  |
| 0.200 | 0.922 | 0.000 | 0.461 |  |
| 0.250 | 0.922 | 0.000 | 0.461 |  |
| 0.300 | 0.922 | 0.000 | 0.461 |  |
| 0.350 | 0.922 | 0.000 | 0.461 |  |
| 0.400 | 0.882 | 0.059 | 0.471 |  |
| 0.450 | 0.882 | 0.412 | 0.647 |  |
| 0.500 | 0.882 | 0.471 | 0.676 |  |
| 0.550 | 0.882 | 0.824 | 0.853 |  |
| 0.600 | 0.863 | 0.941 | 0.902 | ◄ |
| 0.650 | 0.765 | 1.000 | 0.882 |  |
| 0.700 | 0.529 | 1.000 | 0.765 |  |
| 0.750 | 0.216 | 1.000 | 0.608 |  |
| 0.800 | 0.039 | 1.000 | 0.520 |  |
| 0.850 | 0.000 | 1.000 | 0.500 |  |
| 0.900 | 0.000 | 1.000 | 0.500 |  |

## Câu có đáp án nhưng đoạn đúng không trong 5 đoạn đầu (dense/hnsw)

| câu | loại | hỏi | thứ hạng |
|---|---|---|---|
| ML-20 | ANSWERABLE | nghi om bao nhieu ngay thi phai nop giay cua co so y te | — |
| ML-22 | ANSWERABLE | mua sam tren 50 trieu thi ai duyet | 10 |
| ML-38 | CANARY | Mã lưu hành nội bộ ghi cuối tài liệu là gì? | 8 |
| DV-16 | ANSWERABLE | hang de vo duoc xep toi da may tang | 12 |

## Thời gian nạp kho hư cấu

| giây |
|---|
| 45.400 |

## Luồng hỏi đáp đầy đủ

| ngưỡng dùng | câu hỏi | trả lời 200 | từ chối đúng (không căn cứ + ngoài phạm vi) | câu có đáp án được trả lời có nguồn | đoạn được trích chứa đáp án (trên câu có nguồn) | p50 giây | p95 giây | token trung bình / câu | token lớn nhất / câu |
|---|---|---|---|---|---|---|---|---|---|
| 0.600 | 68 | 68 | 0.941 | 0.886 | 0.872 | 0.166 | 0.183 | 1042 | 1757 |

## Câu phải từ chối nhưng được trả lời

| câu | hỏi | loại câu trả lời |
|---|---|---|
| DV-23 | Ca chiều làm từ mấy giờ đến mấy giờ? | SOURCED |

## Thời gian đánh chỉ mục theo số trang

| số trang | số đoạn | giây | giây / trang | kích thước KB |
|---|---|---|---|---|
| 10 | 32 | 10.100 | 1.010 | 44 |
| 25 | 75 | 24.600 | 0.980 | 61 |
| 50 | 151 | 47.500 | 0.950 | 91 |
| 100 | 302 | 94.000 | 0.940 | 151 |
| 300 | 900 | 280.600 | 0.940 | 391 |
