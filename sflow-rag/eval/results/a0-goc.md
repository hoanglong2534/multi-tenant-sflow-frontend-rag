# Kết quả đánh giá — a0-goc

| embedder | ranAt | commit | machine | python | embeddingModel | dimensions | chatModel | topK | candidates |
|---|---|---|---|---|---|---|---|---|---|
| a0-goc | 2026-11-23T10:48:34+00:00 | 95fffb2 | Windows 11 · Intel64 Family 6 Model 141 Stepping 1, GenuineIntel | 3.13.7 | gemini-embedding-2 | 768 | gemini-flash-lite-latest | 5 | 20 |

## Truy xuất theo cấu hình

| cấu hình | câu có đáp án | Hit@1 | Hit@5 | MRR (≤ 20) | đoạn rò rỉ | p50 ms | p95 ms |
|---|---|---|---|---|---|---|---|
| dense/hnsw | 51 | 0.961 | 0.961 | 0.967 | 0 | 4.710 | 6.586 |
| dense/seq | 51 | 0.961 | 0.961 | 0.967 | 0 | 4.833 | 5.360 |
| hybrid/hnsw | 51 | 0.843 | 0.980 | 0.904 | 0 | 5.822 | 7.292 |
| hybrid/seq | 51 | 0.843 | 0.980 | 0.904 | 0 | 5.617 | 7.017 |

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
| 68.600 |

## Luồng hỏi đáp đầy đủ

| ngưỡng dùng | câu hỏi | trả lời 200 | từ chối đúng (không căn cứ + ngoài phạm vi) | câu có đáp án được trả lời có nguồn | đoạn được trích chứa đáp án (trên câu có nguồn) | p50 giây | p95 giây | token trung bình / câu | token lớn nhất / câu |
|---|---|---|---|---|---|---|---|---|---|
| 0.750 | 68 | 68 | 1.000 | 0.932 | 1.000 | 1.350 | 1.968 | 1627 | 2421 |

## Câu phải từ chối nhưng được trả lời

*(không có dòng)*

## Chấm câu trả lời

| mô hình chấm | câu có đáp án | đúng đủ ý (trên mọi câu có đáp án) | đúng một phần | dấu [n] được đúng đoạn chứng minh | dấu [n] đã chấm | câu có ít nhất một dấu [n] sai | câu không chấm được |
|---|---|---|---|---|---|---|---|
| gemini-flash-lite-latest | 44 | 0.727 | 9 | 1.000 | 39 | 0 | 7 |

## Câu trả lời có vấn đề (mô hình chấm)

| câu | chấm | dấu sai | ghi chú | trả lời |
|---|---|---|---|---|
| ML-01 | CORRECT |  | chấm 1/3 dấu | Người lao động làm đủ 12 tháng được nghỉ hằng năm 14 ngày làm việc và được hưởng nguyên lương [1]. Cứ đủ 05 năm làm việc tại Công ty, số ngày nghỉ hằng năm được tăng thêm 01 ngày [1]. Ngoài ra, người làm công việc nặng nhọc, độc hại (gồm vận hành máy ép đùn và máy in ống đồng) được cộng thêm 02 ngày |
| ML-05 | PARTIAL |  | — | Bản thân kết hôn được nghỉ 03 ngày có hưởng nguyên lương [1]. |
| ML-06 | PARTIAL |  | — | Nghỉ ốm từ 02 ngày trở lên phải nộp giấy chứng nhận nghỉ việc hưởng bảo hiểm xã hội của cơ sở khám bệnh, chữa bệnh [1]. |
| ML-07 | PARTIAL |  | — | Quy chế nghỉ phép hiện hành có hiệu lực từ ngày 01/01/2026 [1]. |
| ML-09 | PARTIAL |  | — | Người lao động được tạm ứng tối đa 80% dự toán chi phí chuyến công tác [1]. |
| ML-10 | CORRECT |  | chấm 1/3 dấu | Khi đi công tác, việc đi máy bay chỉ được áp dụng khi đáp ứng đủ các điều kiện sau: - Quãng đường một chiều trên 300 km [1]. - Được Giám đốc khối duyệt [1]. - Sử dụng hạng vé phổ thông [1]. |
| ML-11 | PARTIAL |  | chấm 1/2 dấu | Đối với lô hàng trị giá 20 triệu đồng (nằm trong khoảng từ 5 triệu đến 50 triệu đồng): - Cần tối thiểu **03 báo giá** [1]. - Người phê duyệt là **Giám đốc khối** [1]. |
| ML-15 | PARTIAL |  | — | Định mức giấy A4 mỗi quý của nhân viên là 4 ram [1]. |
| ML-18 | PARTIAL |  | — | Lương tháng thứ 13 được chi trước Tết Nguyên đán ít nhất 10 ngày [1]. |
| ML-24 | PARTIAL |  | — | Nhân viên (thuộc Nhóm 3) đi công tác tại Hà Nội được phụ cấp lưu trú **250.000 đồng/ngày** [1]. |
| ML-35 | CORRECT |  | chấm 1/2 dấu | Chuyến du lịch hè năm nay đi Đà Nẵng và Hội An [1]. Người lao động cần đăng ký với Phòng Nhân sự trước ngày 20/6/2026 [1]. |
| ML-36 | PARTIAL |  | — | Mật khẩu thư điện tử phải được đổi sau mỗi 90 ngày [1]. |
| DV-02 | CORRECT |  | chấm 1/2 dấu | Mỗi năm nhân viên làm đủ 12 tháng được nghỉ phép 15 ngày làm việc, hưởng nguyên lương [1]. Cứ đủ 03 năm thâm niên được cộng thêm 01 ngày phép [1]. |
| DV-04 | PARTIAL |  | — | Phép tồn được chuyển sang năm sau tối đa 03 ngày [1]. |
| DV-06 | CORRECT |  | chấm 1/2 dấu | Nhân viên đi công tác trong nước được phụ cấp 300.000 đồng mỗi ngày, không phân biệt địa điểm [1]. Giám đốc công ty thành viên trở lên được phụ cấp 500.000 đồng mỗi ngày [1]. |
| DV-14 | CORRECT |  | chấm 1/2 dấu | Nhân viên giới thiệu ứng viên được tuyển dụng nhận thưởng 3.000.000 đồng cho mỗi ứng viên, chi trả sau khi ứng viên hoàn thành thử việc [1]. Riêng vị trí từ Trưởng phòng trở lên mức thưởng là 5.000.000 đồng [1]. |
