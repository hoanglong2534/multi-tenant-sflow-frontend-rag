/**
 * Dữ liệu mẫu kho tri thức. Hoàng Long (gói 5.000 đoạn) có đủ trạng thái để xem thử: dùng được, đang chờ thử lại lần 2/3,
 * lỗi do bản quét ảnh, lỗi sau 3 lần thử, có đoạn bị gắn cờ, đánh chỉ mục bằng phiên bản cũ, hai tệp chữ thuần có đoạn
 * thật; tổng khoảng 3.180 đoạn. Công Phong (gói 20.000 đoạn) có ba tài liệu lớn và khoá riêng của dịch vụ mô hình ngôn ngữ.
 * BC Phong dùng gói không bật trợ lý ảo nên không có kho. Mốc thời gian tính lùi từ lúc dựng dữ liệu.
 */
import type { DocScopeType, KnowledgeFileType } from '@/types/enums';

import { chunkText } from '../engine/knowledgeText';
import { CURRENT_INDEX_VERSION, MAX_ATTEMPTS, QUEUE_MS, STAGE_MS } from '../engine/knowledgeIndexing';
import type { MockKnowledgeDocument, MockKnowledgeRun, TenantDb } from '../model';

const MB = 1024 * 1024;
const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
/** Phiên bản chỉ mục cũ — tài liệu đánh chỉ mục bằng bản này hiện "Cần đánh chỉ mục lại". */
const OLD_INDEX_VERSION = 'gemini-embedding-001@768';
/** Thời gian chạy hết năm giai đoạn của một lần thử, mili giây. */
const FULL_RUN_MS = QUEUE_MS + 5 * STAGE_MS;
/** Khoá riêng mẫu của Công Phong (giả, không dùng được thật). */
const CONG_PHONG_KEY = 'AIzaSyD-mock-congphong-0000000000003f7K';

/** Trạng thái mẫu của một tài liệu. */
type SeedState = 'INDEXED' | 'FAILED_SCAN' | 'FAILED_RETRY' | 'WAITING_RETRY';

/** Khai báo một tài liệu mẫu. */
interface SeedDocument {
  /** Tên tài liệu. */
  docName: string;
  /** Mô tả ngắn; `null` = không có. */
  description: string | null;
  /** Tên tệp gốc. */
  fileName: string;
  /** Loại tệp. */
  fileType: KnowledgeFileType;
  /** Dung lượng, MB. */
  sizeMb: number;
  /** Số trang (PDF). */
  pageCount?: number;
  /** Phạm vi đọc: toàn doanh nghiệp, theo đơn vị hay theo vai trò. */
  scopeType: DocScopeType;
  /** Mã đơn vị khi phạm vi theo đơn vị. */
  deptCode?: string;
  /** Mã vai trò khi phạm vi theo vai trò. */
  roleCode?: string;
  /** Trạng thái tài liệu mẫu sau khi dựng. */
  state: SeedState;
  /** Số đoạn khi dùng được (bỏ qua với tệp chữ thuần — đếm theo nội dung). */
  chunks?: number;
  /** Số đoạn bị gắn cờ nghi chứa câu lệnh. */
  flagged?: number;
  /** Tải lên cách đây bao nhiêu ngày. */
  daysAgo: number;
  /** Phiên bản bộ đánh chỉ mục đã dùng; trống = bản hiện hành. */
  indexVersion?: string;
  /** Nội dung thật của tệp chữ thuần. */
  text?: string;
}

const WELDING_TEXT = `QUY TRÌNH BẢO TRÌ MÁY HÀN — NHÓM HÀN 1

Điều 1. Phạm vi áp dụng
Quy trình này áp dụng cho toàn bộ máy hàn hồ quang và máy hàn MIG đang vận hành tại xưởng cơ khí của Nhóm Hàn 1. Người vận hành máy phải đọc và tuân thủ quy trình trước khi nhận ca.

Điều 2. Kiểm tra đầu ca
Trước mỗi ca làm việc, người vận hành kiểm tra dây cáp nguồn, kìm hàn và dây tiếp địa, bảo đảm không nứt vỏ, không hở lõi đồng. Kiểm tra bình khí bảo vệ còn trên 20 % áp suất. Ghi kết quả vào sổ theo dõi thiết bị đặt cạnh máy.

Điều 3. Bảo trì định kỳ hằng tuần
Thứ Sáu hằng tuần, tổ trưởng bố trí vệ sinh béc hàn, thay đầu bép đã mòn, thổi sạch bụi kim loại trong vỏ máy bằng khí nén khô. Máy phải ngắt nguồn ít nhất 10 phút trước khi mở vỏ.

Điều 4. Bảo trì định kỳ hằng quý
Mỗi quý một lần, Phòng Kỹ thuật kiểm tra điện trở cách điện của máy, hiệu chỉnh dòng hàn theo đồng hồ chuẩn và thay chổi than của quạt làm mát. Biên bản bảo trì quý lưu tại Phòng Kỹ thuật trong 3 năm.

Điều 5. Xử lý sự cố
Khi máy phát tia lửa bất thường, có mùi khét hoặc tự ngắt liên tục, người vận hành dừng máy ngay, treo biển "Đang sửa chữa" và báo tổ trưởng. Không tự ý tháo bo mạch điều khiển. Đề nghị sửa chữa gửi qua mẫu đơn Yêu cầu hỗ trợ kỹ thuật.`;

const HOLIDAY_TEXT = `THÔNG BÁO NGHỈ LỄ QUỐC KHÁNH 2/9/2026

Thực hiện quy định của Bộ luật Lao động, Công ty thông báo lịch nghỉ lễ Quốc khánh năm 2026 như sau: toàn thể người lao động được nghỉ 2 ngày, từ thứ Tư ngày 02/9/2026 đến hết thứ Năm ngày 03/9/2026, hưởng nguyên lương. Ngày làm việc trở lại là thứ Sáu 04/9/2026.

Bộ phận sản xuất làm việc theo ca được bố trí trực theo lịch riêng của Khối Sản xuất; người làm việc vào ngày lễ được trả lương bằng 300 % lương ngày thường. Các đơn vị chủ động sắp xếp công việc, bàn giao đầy đủ trước kỳ nghỉ.`;

/** Tài liệu mẫu của Hoàng Long. */
const HOANG_LONG_DOCUMENTS: SeedDocument[] = [
  { docName: 'Quy chế nghỉ phép 2026', description: 'Số ngày phép năm, thủ tục xin nghỉ, nghỉ việc riêng có lương.', fileName: 'quy_che_nghi_phep_2026.pdf', fileType: 'PDF', sizeMb: 2.4, pageCount: 32, scopeType: 'ALL', state: 'INDEXED', chunks: 142, daysAgo: 40 },
  { docName: 'Quy chế lương thưởng', description: 'Ngày trả lương, thưởng tháng 13, xét tăng lương định kỳ.', fileName: 'quy_che_luong_thuong.docx', fileType: 'DOCX', sizeMb: 1.1, scopeType: 'ROLE', roleCode: 'MANAGER', state: 'INDEXED', chunks: 96, flagged: 1, daysAgo: 35 },
  { docName: 'Hướng dẫn mua sắm 2026', description: 'Hạn mức duyệt, số báo giá cần có, hồ sơ thanh toán.', fileName: 'huong_dan_mua_sam_2026.pdf', fileType: 'PDF', sizeMb: 3.1, pageCount: 48, scopeType: 'DEPARTMENT', deptCode: 'KSX', state: 'WAITING_RETRY', chunks: 126, daysAgo: 0 },
  { docName: 'Biên bản họp quý 3', description: null, fileName: 'bien_ban_hop_quy_3.pdf', fileType: 'PDF', sizeMb: 4.4, pageCount: 12, scopeType: 'ALL', state: 'FAILED_SCAN', daysAgo: 2 },
  { docName: 'Chính sách công tác phí', description: 'Phụ cấp lưu trú, vé máy bay, hạn nộp hồ sơ thanh toán.', fileName: 'chinh_sach_cong_tac_phi.pdf', fileType: 'PDF', sizeMb: 1.6, pageCount: 18, scopeType: 'ALL', state: 'FAILED_RETRY', chunks: 64, daysAgo: 1 },
  { docName: 'Lịch họp tháng 10/2026', description: 'Lịch giao ban, họp đánh giá kinh doanh trong tháng.', fileName: 'lich_hop_thang_10.xlsx', fileType: 'XLSX', sizeMb: 0.2, scopeType: 'ALL', state: 'INDEXED', chunks: 18, daysAgo: 17 },
  { docName: 'Quy định an toàn lao động xưởng', description: 'Trang bị bảo hộ, phòng cháy, báo cáo sự cố trong xưởng.', fileName: 'quy_dinh_an_toan_lao_dong.pdf', fileType: 'PDF', sizeMb: 5.8, pageCount: 120, scopeType: 'DEPARTMENT', deptCode: 'PKT', state: 'INDEXED', chunks: 410, daysAgo: 60 },
  { docName: 'Sổ tay nhân viên Hoàng Long', description: 'Nội quy, phúc lợi, quy trình nội bộ cho người mới vào làm.', fileName: 'so_tay_nhan_vien.docx', fileType: 'DOCX', sizeMb: 6.5, scopeType: 'ALL', state: 'INDEXED', chunks: 1_820, daysAgo: 120, indexVersion: OLD_INDEX_VERSION },
  { docName: 'Quy trình bảo trì máy hàn', description: 'Kiểm tra đầu ca, bảo trì tuần, quý và xử lý sự cố máy hàn.', fileName: 'quy_trinh_bao_tri_may_han.txt', fileType: 'TXT', sizeMb: 0.01, scopeType: 'DEPARTMENT', deptCode: 'NHAN1', state: 'INDEXED', daysAgo: 9, text: WELDING_TEXT },
  { docName: 'Thông báo nghỉ lễ Quốc khánh 2/9', description: null, fileName: 'thong_bao_nghi_le_2_9.txt', fileType: 'TXT', sizeMb: 0.01, scopeType: 'ALL', state: 'INDEXED', daysAgo: 50, text: HOLIDAY_TEXT },
  { docName: 'Bảng giá dịch vụ khách hàng', description: 'Đơn giá, chiết khấu theo hợp đồng năm.', fileName: 'bang_gia_dich_vu.xlsx', fileType: 'XLSX', sizeMb: 0.9, scopeType: 'DEPARTMENT', deptCode: 'KD', state: 'INDEXED', chunks: 690, daysAgo: 25 },
];

/** Tài liệu mẫu của Công Phong — tổng 12.500 đoạn. */
const CONG_PHONG_DOCUMENTS: SeedDocument[] = [
  { docName: 'Quy chế vận hành kho', description: 'Nhập, xuất, kiểm kê và lưu kho hàng hoá.', fileName: 'quy_che_van_hanh_kho.pdf', fileType: 'PDF', sizeMb: 14.2, pageCount: 260, scopeType: 'ALL', state: 'INDEXED', chunks: 6_000, daysAgo: 90 },
  { docName: 'Sổ tay an toàn giao nhận', description: 'An toàn khi bốc xếp, vận chuyển và giao nhận hàng.', fileName: 'so_tay_an_toan_giao_nhan.docx', fileType: 'DOCX', sizeMb: 9.6, scopeType: 'ALL', state: 'INDEXED', chunks: 4_500, daysAgo: 70 },
  { docName: 'Quy định chi phí logistics', description: 'Đơn giá vận chuyển, phí lưu kho, chiết khấu khách hàng.', fileName: 'quy_dinh_chi_phi_logistics.xlsx', fileType: 'XLSX', sizeMb: 3.3, scopeType: 'ALL', state: 'INDEXED', chunks: 2_000, daysAgo: 30 },
];

/** Thêm một lần thử đã chạy xong vào lịch sử. */
function pushRun(db: TenantDb, documentId: number, attempt: number, startMs: number, result: MockKnowledgeRun['result'], stop: Pick<MockKnowledgeRun, 'stoppedStage' | 'reason'>, endMs: number | null): void {
  db.seq.knowledgeRun += 1;
  db.knowledgeRuns.push({
    id: db.seq.knowledgeRun,
    documentId,
    forReplacement: false,
    attempt,
    startedAt: new Date(startMs).toISOString(),
    endedAt: endMs === null ? null : new Date(endMs).toISOString(),
    stoppedStage: stop.stoppedStage,
    reason: stop.reason,
    result,
  });
}

/** Lịch sử xử lý và trạng thái cuối của một tài liệu mẫu theo trạng thái khai báo. */
function applyState(db: TenantDb, document: MockKnowledgeDocument, spec: SeedDocument, uploadedMs: number, now: number): void {
  const busy = { stoppedStage: 'EMBED' as const, reason: 'SERVICE_BUSY' as const };
  if (spec.state === 'INDEXED') {
    pushRun(db, document.id, 1, uploadedMs, 'SUCCESS', { stoppedStage: null, reason: null }, uploadedMs + FULL_RUN_MS);
    document.status = 'INDEXED';
    document.chunkCount = document.file.plannedChunks;
    document.flaggedChunkCount = document.file.plannedFlagged;
    document.indexedAt = new Date(uploadedMs + FULL_RUN_MS).toISOString();
    document.indexVersion = spec.indexVersion ?? CURRENT_INDEX_VERSION;
    return;
  }
  if (spec.state === 'FAILED_SCAN') {
    pushRun(db, document.id, 1, uploadedMs, 'FAILED', { stoppedStage: 'EXTRACT', reason: 'SCANNED' }, uploadedMs + QUEUE_MS + STAGE_MS);
    document.status = 'FAILED';
    document.failure = { reason: 'SCANNED', params: { tenTep: document.file.fileName } };
    return;
  }
  if (spec.state === 'FAILED_RETRY') {
    // Ba lần thử đều dừng ở bước nhúng vì dịch vụ bên ngoài quá tải
    let startMs = uploadedMs;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      const endMs = startMs + QUEUE_MS + 3 * STAGE_MS;
      pushRun(db, document.id, attempt, startMs, attempt < MAX_ATTEMPTS ? 'RETRY' : 'FAILED', busy, endMs);
      startMs = endMs + attempt * 5 * MINUTE_MS;
    }
    document.status = 'FAILED';
    document.transientFailures = MAX_ATTEMPTS;
    document.failure = { reason: 'RETRY_EXHAUSTED', params: { tenTaiLieu: document.docName } };
    return;
  }
  // Đang chờ thử lại: lần 1 dừng ở bước nhúng 6 phút trước, lần 2 tự chạy sau 15 phút nữa (đủ xa để xem thử ổn định)
  const firstStart = now - 7 * MINUTE_MS;
  pushRun(db, document.id, 1, firstStart, 'RETRY', busy, firstStart + QUEUE_MS + 3 * STAGE_MS);
  pushRun(db, document.id, 2, now + 15 * MINUTE_MS, 'RUNNING', { stoppedStage: null, reason: null }, null);
  document.status = 'PROCESSING';
  document.transientFailures = 1;
}

/** Thêm một tài liệu mẫu vào kho của doanh nghiệp. */
function addSeedDocument(db: TenantDb, tenantCode: string, spec: SeedDocument, now: number): void {
  const uploader = db.users.find((user) => user.username === 'admin');
  if (!uploader) throw new Error(`Seed hỏng: doanh nghiệp ${tenantCode} chưa có tài khoản admin để làm người nạp tài liệu`);
  const department = spec.deptCode ? db.departments.find((candidate) => candidate.code === spec.deptCode) : undefined;
  const role = spec.roleCode ? db.roles.find((candidate) => candidate.code === spec.roleCode) : undefined;
  if (spec.deptCode && !department) throw new Error(`Seed hỏng: tài liệu "${spec.docName}" trỏ tới đơn vị ${spec.deptCode} không tồn tại`);

  db.seq.knowledgeDocument += 1;
  const id = db.seq.knowledgeDocument;
  const textChunks = spec.text ? chunkText(spec.text) : [];
  const uploadedMs = spec.state === 'WAITING_RETRY' ? now - 8 * MINUTE_MS : now - spec.daysAgo * DAY_MS;
  const uploadedAt = new Date(uploadedMs).toISOString();
  const document: MockKnowledgeDocument = {
    id,
    docName: spec.docName,
    description: spec.description,
    file: {
      fileName: spec.fileName,
      fileType: spec.fileType,
      // Tệp chữ thuần mẫu có nội dung thật — dung lượng là số byte của nội dung
      fileSize: spec.text ? new TextEncoder().encode(spec.text).length : Math.round(spec.sizeMb * MB),
      fileKey: null,
      pageCount: spec.pageCount ?? null,
      hasText: spec.state !== 'FAILED_SCAN',
      plannedChunks: spec.text ? textChunks.length : (spec.chunks ?? 0),
      plannedFlagged: spec.text ? textChunks.filter((chunk) => chunk.flagged).length : (spec.flagged ?? 0),
      synthetic: !spec.text,
      generation: 1,
    },
    scopeType: spec.scopeType,
    scopeDeptId: department?.id ?? null,
    scopeRoleId: role?.id ?? null,
    status: 'UPLOADED',
    chunkCount: null,
    flaggedChunkCount: 0,
    vectorCollection: `tenant_${tenantCode}_docs`,
    indexedAt: null,
    failure: null,
    indexVersion: null,
    transientFailures: 0,
    uploadedBy: uploader.id,
    createdAt: uploadedAt,
    updatedAt: uploadedAt,
    replacement: null,
  };
  textChunks.forEach((chunk, index) => {
    db.knowledgeChunks.push({ documentId: id, generation: 1, seq: index + 1, position: chunk.position, content: chunk.content, flagged: chunk.flagged });
  });
  applyState(db, document, spec, uploadedMs, now);
  db.knowledgeDocuments.push(document);
}

/** Dựng kho tri thức mẫu cho Hoàng Long và Công Phong (kèm khoá riêng của Công Phong). */
export function seedKnowledge(tenantDbs: Record<string, TenantDb>, now = Date.now()): void {
  const hoangLong = tenantDbs.hoanglong;
  const congPhong = tenantDbs.congphong;
  if (hoangLong) HOANG_LONG_DOCUMENTS.forEach((spec) => addSeedDocument(hoangLong, 'hoanglong', spec, now));
  if (congPhong) {
    CONG_PHONG_DOCUMENTS.forEach((spec) => addSeedDocument(congPhong, 'congphong', spec, now));
    congPhong.settings.llmApiKey = CONG_PHONG_KEY;
    congPhong.settings.llmKeyUpdatedAt = new Date(now - 45 * DAY_MS).toISOString();
  }
}
