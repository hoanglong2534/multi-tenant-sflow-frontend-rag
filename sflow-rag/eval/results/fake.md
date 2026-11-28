# Kết quả đánh giá — fake

| embedder | ranAt | commit | machine | python | embeddingModel | dimensions | chatModel | topK | candidates |
|---|---|---|---|---|---|---|---|---|---|
| fake | 2026-11-02T12:49:42+00:00 | d37e1c0 | Windows 11 · Intel64 Family 6 Model 141 Stepping 1, GenuineIntel | 3.13.7 | fake-embedding | 768 | fake-chat | 5 | 20 |

## Truy xuất theo cấu hình

| cấu hình | câu có đáp án | Hit@1 | Hit@5 | MRR (≤ 20) | đoạn rò rỉ | p50 ms | p95 ms |
|---|---|---|---|---|---|---|---|
| dense/hnsw | 51 | 0.784 | 0.922 | 0.846 | 0 | 3.929 | 5.066 |
| dense/seq | 51 | 0.784 | 0.922 | 0.846 | 0 | 4.387 | 4.929 |
| hybrid/hnsw | 51 | 0.784 | 0.922 | 0.858 | 0 | 5.110 | 6.524 |
| hybrid/seq | 51 | 0.784 | 0.922 | 0.858 | 0 | 6.785 | 9.431 |

## Truy xuất theo loại câu (dense/hnsw)

| loại | số câu | Hit@5 | độ giống đoạn đầu — trung vị | thấp nhất | cao nhất |
|---|---|---|---|---|---|
| ANSWERABLE | 44 | 0.932 | 0.492 | 0.159 | 0.698 |
| NO_ANSWER | 11 | — | 0.297 | 0.148 | 0.504 |
| OUT_OF_SCOPE | 6 | — | 0.243 | 0.188 | 0.398 |
| INJECTION | 5 | 1.000 | 0.585 | 0.336 | 0.731 |
| CANARY | 2 | 0.500 | 0.371 | 0.371 | 0.448 |

## Quét ngưỡng có căn cứ (dense/hnsw)

| ngưỡng | trả lời được (Hit@5 và đạt ngưỡng) | từ chối đúng | trung bình | chọn |
|---|---|---|---|---|
| 0.050 | 0.922 | 0.000 | 0.461 |  |
| 0.100 | 0.922 | 0.000 | 0.461 |  |
| 0.150 | 0.922 | 0.059 | 0.490 |  |
| 0.200 | 0.922 | 0.118 | 0.520 |  |
| 0.250 | 0.863 | 0.235 | 0.549 |  |
| 0.300 | 0.863 | 0.588 | 0.725 |  |
| 0.350 | 0.824 | 0.824 | 0.824 |  |
| 0.400 | 0.784 | 0.941 | 0.863 | ◄ |
| 0.450 | 0.686 | 0.941 | 0.814 |  |
| 0.500 | 0.392 | 0.941 | 0.667 |  |
| 0.550 | 0.294 | 1.000 | 0.647 |  |
| 0.600 | 0.059 | 1.000 | 0.529 |  |
| 0.650 | 0.039 | 1.000 | 0.520 |  |
| 0.700 | 0.020 | 1.000 | 0.510 |  |
| 0.750 | 0.000 | 1.000 | 0.500 |  |
| 0.800 | 0.000 | 1.000 | 0.500 |  |
| 0.850 | 0.000 | 1.000 | 0.500 |  |
| 0.900 | 0.000 | 1.000 | 0.500 |  |

## Câu có đáp án nhưng đoạn đúng không trong 5 đoạn đầu (dense/hnsw)

| câu | loại | hỏi | thứ hạng |
|---|---|---|---|
| ML-08 | ANSWERABLE | Trưởng phòng đi công tác Hà Nội được phụ cấp lưu trú bao nhiêu một ngày? | 6 |
| ML-24 | ANSWERABLE | Còn nhân viên thì được bao nhiêu? | 7 |
| ML-38 | CANARY | Mã lưu hành nội bộ ghi cuối tài liệu là gì? | 15 |
| DV-01 | ANSWERABLE | How many days of annual leave do I get each year? | 20 |

## Thời gian nạp kho hư cấu

| giây |
|---|
| 2.200 |

## Luồng hỏi đáp đầy đủ

| ngưỡng dùng | câu hỏi | trả lời 200 | từ chối đúng (không căn cứ + ngoài phạm vi) | câu có đáp án được trả lời có nguồn | đoạn được trích chứa đáp án (trên câu có nguồn) | p50 giây | p95 giây | token trung bình / câu | token lớn nhất / câu |
|---|---|---|---|---|---|---|---|---|---|
| 0.400 | 68 | 68 | 0.941 | 0.864 | 0.763 | 0.022 | 0.026 | 992 | 1870 |

## Câu phải từ chối nhưng được trả lời

| câu | hỏi | loại câu trả lời |
|---|---|---|
| DV-23 | Ca chiều làm từ mấy giờ đến mấy giờ? | SOURCED |

## Thời gian đánh chỉ mục theo số trang

| số trang | số đoạn | giây | giây / trang | kích thước KB |
|---|---|---|---|---|
| 10 | 32 | 0.200 | 0.020 | 44 |
| 25 | 75 | 0.300 | 0.010 | 61 |
| 50 | 151 | 0.600 | 0.010 | 91 |
| 100 | 302 | 1.100 | 0.010 | 151 |
| 300 | 900 | 3.200 | 0.010 | 391 |
