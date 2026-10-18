/**
 * Seed đơn mẫu của BC Phong — dựng bằng chính bộ máy gửi đơn (sinh bước, phân công bốn giai đoạn, mã đơn) với đồng hồ lùi,
 * mốc tính tương đối từ lúc dựng nên luôn có đơn quá hạn, sắp hạn. Đủ bảy trạng thái đơn, một bước xử lý thay theo uỷ quyền,
 * một đơn vòng nộp 2, một đơn neo phiên bản mẫu đơn cũ, một bước chờ giao tay, một bước rơi về quản trị doanh nghiệp, đơn có
 * đề nghị huỷ đang chờ, đơn có đề nghị chuyển việc đang chờ, đơn đã bị yêu cầu hiệu chỉnh đủ 3 lần, hai đơn hỗ trợ kỹ thuật
 * nằm ở hàng đợi chung, hai đơn nháp (một của mẫu đơn đã thu hồi); cùng uỷ quyền đã kết thúc, đang hiệu lực, sắp tới. Không
 * phát thông báo — seed/notifications.ts tự dựng.
 */
import type { Priority } from '@/types/enums';

import { completeCurrentStep, currentStepOf, cancelTicket, logAction, recallTicket, rejectTicket, requestRevision, resubmitTicket, submitTicket } from '../engine/ticketFlow';
import { createTransferRequest } from '../engine/ticketProcessing';
import type { MockTicket, MockTicketValue, TenantDb } from '../model';
import { vietnamDateOf } from '../mockServer';
import { activeAdminIds } from '../rbac';

const HOUR_MS = 3_600_000;
const DAY_HOURS = 24;
const KB = 1024;

/** Một thao tác trên đơn mẫu sau khi gửi; người làm là người đang giữ bước (trừ thu hồi, đề nghị huỷ — người gửi làm). */
export interface ActionSeed {
  /** Loại thao tác. */
  kind: 'approve' | 'reject' | 'revise' | 'resubmit' | 'recall' | 'cancelRequest' | 'cancel' | 'transfer';
  /** Số giờ trước lúc dựng. */
  hoursAgo: number;
  /** Ý kiến, lý do. */
  comment?: string;
  /** Giá trị mới khi gửi lại sau hiệu chỉnh — gộp đè lên giá trị cũ. */
  values?: Record<string, MockTicketValue>;
}

/** Một tệp đính kèm mẫu — nội dung tải về là tệp mẫu dựng sẵn. */
export interface AttachmentSeed {
  /** Mã trường tệp. */
  fieldKey: string;
  /** Tên tệp. */
  fileName: string;
  /** Kích thước, KB. */
  sizeKb: number;
}

/** Một đơn mẫu. */
export interface TicketSeed {
  /** Tên đăng nhập người gửi. */
  creator: string;
  /** Mã mẫu đơn. */
  form: string;
  /** Số phiên bản mẫu đơn; bỏ trống = bản đang dùng. */
  version?: number;
  /** Giá trị các trường. */
  values: Record<string, MockTicketValue>;
  /** Độ ưu tiên; mặc định bình thường. */
  priority?: Priority;
  /** Số giờ trước lúc dựng: lúc gửi, hoặc lần sửa cuối với đơn nháp. */
  hoursAgo: number;
  /** `true` = đơn nháp chưa gửi. */
  draft?: boolean;
  /** Thao tác sau khi gửi, theo thứ tự thời gian. */
  actions?: ActionSeed[];
  /** Tệp đính kèm. */
  attachments?: AttachmentSeed[];
}

/** Ngày `yyyy-MM-dd` cách lúc dựng `days` ngày (âm = trước). */
function dayFrom(now: number, days: number): string {
  return vietnamDateOf(now + days * DAY_HOURS * HOUR_MS);
}

/** Giá trị đơn nghỉ phép bản đang dùng: nghỉ từ `startInDays` ngày tới, đủ `days` ngày. */
function leave(now: number, days: number, startInDays: number, reason: string): Record<string, MockTicketValue> {
  return {
    loai_nghi: 'Nghỉ phép năm',
    so_ngay: days,
    tu_ngay: dayFrom(now, startInDays),
    den_ngay: dayFrom(now, startInDays + days - 1),
    ly_do: reason,
  };
}

/** Giá trị đề nghị tạm ứng. */
function advance(now: number, amount: number, purpose: string): Record<string, MockTicketValue> {
  return { so_tien: amount, muc_dich: purpose, ngay_can: dayFrom(now, 7) };
}

/** Danh sách đơn mẫu, mốc tương đối so với `now`. */
function ticketSeeds(now: number): TicketSeed[] {
  return [
    // ─── Của nhanvien (Phòng Kinh doanh, trưởng phòng quanly) ───
    {
      creator: 'nhanvien',
      form: 'NGHIPHEP',
      version: 2,
      values: { loai_nghi: 'Nghỉ ốm', so_ngay: 2, tu_ngay: dayFrom(now, -44), den_ngay: dayFrom(now, -43), ly_do: 'Sốt xuất huyết, có giấy khám.' },
      hoursAgo: 45 * DAY_HOURS,
      actions: [{ kind: 'approve', hoursAgo: 45 * DAY_HOURS - 3, comment: 'Đồng ý, chú ý giữ sức khoẻ.' }],
    },
    {
      creator: 'nhanvien',
      form: 'TAMUNG',
      values: advance(now, 5_000_000, 'Tạm ứng chi phí tiếp khách hàng tháng trước.'),
      hoursAgo: 30 * DAY_HOURS,
      actions: [
        { kind: 'approve', hoursAgo: 30 * DAY_HOURS - 20 },
        { kind: 'approve', hoursAgo: 30 * DAY_HOURS - 30, comment: 'Chứng từ đầy đủ.' },
        { kind: 'approve', hoursAgo: 30 * DAY_HOURS - 40, comment: 'Đã chuyển khoản.' },
      ],
    },
    {
      creator: 'nhanvien',
      form: 'TAMUNG',
      values: advance(now, 3_000_000, 'Tạm ứng mua quà tặng khách hàng dịp lễ.'),
      hoursAgo: 12 * DAY_HOURS,
      actions: [
        { kind: 'approve', hoursAgo: 12 * DAY_HOURS - 5 },
        { kind: 'cancelRequest', hoursAgo: 12 * DAY_HOURS - 8, comment: 'Khách hàng huỷ lịch gặp, không cần tạm ứng nữa.' },
        { kind: 'cancel', hoursAgo: 12 * DAY_HOURS - 10, comment: 'Đồng ý huỷ.' },
      ],
    },
    {
      creator: 'nhanvien',
      form: 'CAPTHIETBI',
      values: { loai_thiet_bi: 'Màn hình', so_luong: 1, ly_do: 'Màn hình cũ bị sọc, ảnh hưởng công việc.' },
      hoursAgo: 10 * DAY_HOURS,
      actions: [
        { kind: 'approve', hoursAgo: 10 * DAY_HOURS - 4 },
        { kind: 'approve', hoursAgo: 9 * DAY_HOURS, comment: 'Đã bàn giao màn hình 24 inch.' },
      ],
    },
    {
      creator: 'nhanvien',
      form: 'NGHIPHEP',
      values: leave(now, 10, 3, 'Về quê cưới em gái và giải quyết việc gia đình.'),
      hoursAgo: 200,
      actions: [
        { kind: 'approve', hoursAgo: 190, comment: 'Đã sắp xếp người thay trong thời gian nghỉ.' },
        { kind: 'reject', hoursAgo: 150, comment: 'Thời gian nghỉ trùng đợt kiểm kê cuối quý, đề nghị dời sang tháng sau.' },
      ],
    },
    {
      creator: 'nhanvien',
      form: 'NGHIPHEP',
      values: leave(now, 1, 2, 'Đi khám sức khoẻ định kỳ.'),
      hoursAgo: 72,
      actions: [{ kind: 'recall', hoursAgo: 70, comment: 'Đổi lịch khám, sẽ gửi lại sau.' }],
    },
    {
      creator: 'nhanvien',
      form: 'NGHIPHEP',
      values: leave(now, 4, 6, 'Nghỉ phép năm đi du lịch cùng gia đình.'),
      hoursAgo: 100,
      actions: [
        { kind: 'approve', hoursAgo: 90, comment: 'Đồng ý.' },
        { kind: 'cancelRequest', hoursAgo: 20, comment: 'Gia đình đổi kế hoạch, xin huỷ đơn để giữ ngày phép.' },
      ],
    },
    {
      creator: 'nhanvien',
      form: 'NGHIPHEP',
      values: { ...leave(now, 2, 9, 'Nghỉ việc riêng.'), den_ngay: null },
      hoursAgo: 80,
      actions: [
        { kind: 'revise', hoursAgo: 70, comment: 'Thiếu ngày kết thúc nghỉ và lý do chưa rõ, đề nghị bổ sung.' },
        {
          kind: 'resubmit',
          hoursAgo: 60,
          values: { den_ngay: dayFrom(now, 10), ly_do: 'Nghỉ việc riêng: làm thủ tục nhà đất tại quê.' },
        },
      ],
    },
    {
      creator: 'nhanvien',
      form: 'NGHIPHEP',
      values: leave(now, 5, 12, 'Nghỉ phép năm, đã bàn giao việc cho đồng nghiệp.'),
      hoursAgo: 60,
      actions: [{ kind: 'approve', hoursAgo: 40, comment: 'Đồng ý, nhớ bàn giao khách hàng đang theo.' }],
    },
    {
      creator: 'nhanvien',
      form: 'TAMUNG',
      values: advance(now, 30_000_000, 'Tạm ứng đặt cọc gian hàng hội chợ thương mại.'),
      hoursAgo: 20,
      actions: [
        { kind: 'approve', hoursAgo: 18 },
        { kind: 'approve', hoursAgo: 10, comment: 'Số tiền lớn, chuyển Ban Giám đốc phân công duyệt.' },
      ],
    },
    {
      creator: 'nhanvien',
      form: 'TAMUNG',
      values: advance(now, 2_000_000, 'Tạm ứng công tác phí đi Hải Phòng.'),
      hoursAgo: 26,
      actions: [{ kind: 'revise', hoursAgo: 5, comment: 'Bổ sung hoá đơn gốc và lịch trình công tác.' }],
    },
    {
      creator: 'nhanvien',
      form: 'NGHIPHEP',
      values: leave(now, 3, 4, 'Nghỉ phép năm.'),
      hoursAgo: 3,
      attachments: [{ fieldKey: 'file_dinh_kem', fileName: 'ke-hoach-ban-giao.pdf', sizeKb: 240 }],
    },
    {
      creator: 'nhanvien',
      form: 'HOTROKT',
      values: { muc_do: 'Thường', mo_ta: 'Máy in tầng 3 báo kẹt giấy liên tục.', so_dien_thoai: '0987654321', can_gap: false },
      hoursAgo: 2,
      attachments: [{ fieldKey: 'anh_chup', fileName: 'loi-may-in.png', sizeKb: 820 }],
    },
    {
      creator: 'nhanvien',
      form: 'NGHIPHEP',
      values: { loai_nghi: 'Nghỉ phép năm', so_ngay: 2, tu_ngay: null, den_ngay: null, ly_do: null },
      hoursAgo: 26,
      draft: true,
    },
    {
      creator: 'nhanvien',
      form: 'CONGTAC',
      values: { noi_den: 'Đà Nẵng', so_ngay: 3, tu_ngay: dayFrom(now, 20) },
      hoursAgo: 40 * DAY_HOURS,
      draft: true,
    },

    // ─── Người khác — để danh sách đơn vị, toàn bộ, phạm vi xem có dữ liệu ───
    {
      // Gửi trong khoảng quanly uỷ quyền cho phogiamdoc → bước 1 do phogiamdoc xử lý thay mặt quanly
      creator: 'nv01',
      form: 'NGHIPHEP',
      values: leave(now, 1, -16, 'Đưa con đi tiêm phòng.'),
      hoursAgo: 18 * DAY_HOURS,
      actions: [{ kind: 'approve', hoursAgo: 18 * DAY_HOURS - 6, comment: 'Đồng ý (duyệt thay trưởng phòng đang đi công tác).' }],
    },
    {
      creator: 'nv02',
      form: 'NGHIPHEP',
      values: leave(now, 40, 5, 'Nghỉ thai sản theo chế độ.'),
      hoursAgo: 120,
      actions: [
        { kind: 'approve', hoursAgo: 110 },
        { kind: 'approve', hoursAgo: 80, comment: 'Đồng ý, nhân sự lưu hồ sơ chế độ.' },
      ],
    },
    {
      creator: 'nv03',
      form: 'TAMUNG',
      values: advance(now, 800_000, 'Mua văn phòng phẩm cho đợt tuyển dụng.'),
      priority: 'HIGH',
      hoursAgo: 30,
    },
    { creator: 'ketoan01', form: 'TAMUNG', values: advance(now, 1_500_000, 'Phí chuyển phát hồ sơ thuế.'), hoursAgo: 5 },
    {
      // Bước kho CNTT chỉ có cntt01, người đã duyệt bước 1 → không còn ai hợp lệ → rơi về quản trị doanh nghiệp
      creator: 'hotro01',
      form: 'CAPTHIETBI',
      values: { loai_thiet_bi: 'Chuột, bàn phím', so_luong: 2, ly_do: 'Thay bộ chuột bàn phím hỏng cho phòng hỗ trợ.' },
      hoursAgo: 30,
      actions: [{ kind: 'approve', hoursAgo: 20 }],
    },
    { creator: 'nhansu01', form: 'NGHIPHEP', values: leave(now, 2, 3, 'Nghỉ phép năm.'), hoursAgo: 4 },
    {
      creator: 'nv01',
      form: 'HOTROKT',
      values: { muc_do: 'Nghiêm trọng', mo_ta: 'Không đăng nhập được phần mềm bán hàng, khách đang chờ.', so_dien_thoai: '0912000111', can_gap: true },
      priority: 'URGENT',
      hoursAgo: 1,
    },
    { creator: 'giamdoc', form: 'NGHIPHEP', values: leave(now, 5, 14, 'Công tác kết hợp nghỉ phép năm.'), hoursAgo: 10 },
  ];
}

/**
 * Đơn mẫu cho các màn xử lý đơn — dựng SAU các đơn trên để khoá và mã của các đơn cũ giữ nguyên (ca kiểm thử tự động mở
 * đơn theo khoá), nên mã của hai đơn này đứng sau dù gửi sớm hơn.
 */
function processingSeeds(now: number): TicketSeed[] {
  return [
    {
      // Bước chi tiền về ketoan01 (kế toán trưởng đã duyệt bước trước) — ketoan01 xin chuyển việc, kế toán trưởng quyết
      creator: 'nv02',
      form: 'TAMUNG',
      values: advance(now, 3_500_000, 'Tạm ứng chi phí in ấn tài liệu hội thảo khách hàng.'),
      hoursAgo: 50,
      actions: [
        { kind: 'approve', hoursAgo: 46 },
        { kind: 'approve', hoursAgo: 30, comment: 'Đủ chứng từ.' },
        { kind: 'transfer', hoursAgo: 6, comment: 'Tôi nghỉ phép chiều nay, nhờ chị phân công người khác chi khoản này.' },
      ],
    },
    {
      // Đã bị yêu cầu hiệu chỉnh đủ 3 lần và gửi lại — lần yêu cầu hiệu chỉnh kế tiếp sẽ làm đơn tự bị từ chối
      creator: 'nv01',
      form: 'NGHIPHEP',
      values: leave(now, 2, 9, 'Việc gia đình.'),
      hoursAgo: 72,
      actions: [
        { kind: 'revise', hoursAgo: 68, comment: 'Ghi rõ việc gia đình gì để sắp xếp người thay.' },
        { kind: 'resubmit', hoursAgo: 60, values: { ly_do: 'Đám cưới em gái ở quê.' } },
        { kind: 'revise', hoursAgo: 50, comment: 'Bổ sung người bàn giao công việc trong thời gian nghỉ.' },
        { kind: 'resubmit', hoursAgo: 40, values: { ly_do: 'Đám cưới em gái ở quê, bàn giao việc cho anh Bảo.' } },
        { kind: 'revise', hoursAgo: 30, comment: 'Ngày nghỉ trùng lịch trực, đề nghị kiểm tra lại.' },
        { kind: 'resubmit', hoursAgo: 20, values: { ly_do: 'Đám cưới em gái ở quê, bàn giao việc cho anh Bảo, đã đổi lịch trực.' } },
      ],
    },
  ];
}

/** Tìm người dùng theo tên đăng nhập; không có là seed hỏng. */
function userIdOf(db: TenantDb, username: string): number {
  const user = db.users.find((candidate) => candidate.username === username);
  if (!user) throw new Error(`Seed đơn hỏng: không có người dùng ${username}`);
  return user.id;
}

/** Phiên bản mẫu đơn theo mã và số phiên bản (bỏ trống = bản đang dùng). */
function formVersionOf(db: TenantDb, formCode: string, version: number | undefined) {
  const form = db.formTemplates.find((candidate) => {
    if (candidate.formCode !== formCode) return false;
    return version === undefined ? candidate.status === 'PUBLISHED' || candidate.archiveReason === 'WITHDRAWN' : candidate.version === version;
  });
  if (!form) throw new Error(`Seed đơn hỏng: không có mẫu đơn ${formCode} phiên bản ${version ?? 'đang dùng'}`);
  return form;
}

/** Người đang giữ bước hiện tại — người làm thao tác duyệt, từ chối, hiệu chỉnh, quyết đề nghị huỷ. */
function holderOf(db: TenantDb, ticket: MockTicket): number {
  const holder = currentStepOf(db, ticket)?.assigneeUserId;
  if (holder === null || holder === undefined) throw new Error(`Seed đơn hỏng: đơn ${ticket.ticketCode ?? ticket.id} chưa có người giữ bước`);
  return holder;
}

/** Áp một thao tác lên đơn mẫu. */
function applyAction(db: TenantDb, ticket: MockTicket, action: ActionSeed, at: number): void {
  const comment = action.comment ?? null;
  switch (action.kind) {
    case 'approve':
      completeCurrentStep(db, ticket, holderOf(db, ticket), comment, at);
      return;
    case 'reject':
      rejectTicket(db, ticket, holderOf(db, ticket), comment ?? '', at);
      return;
    case 'revise':
      requestRevision(db, ticket, holderOf(db, ticket), comment ?? '', at);
      return;
    case 'resubmit':
      resubmitTicket(db, ticket, { ...ticket.values, ...action.values }, activeAdminIds(db)[0] ?? null, at);
      return;
    case 'recall':
      recallTicket(db, ticket, comment, at);
      return;
    case 'cancelRequest':
      db.seq.cancelRequest += 1;
      db.ticketCancelRequests.push({
        id: db.seq.cancelRequest,
        ticketId: ticket.id,
        requesterUserId: ticket.creatorUserId,
        reason: comment ?? '',
        status: 'PENDING',
        decidedByUserId: null,
        decisionNote: null,
        decidedAt: null,
        createdAt: new Date(at).toISOString(),
      });
      logAction(db, ticket, { action: 'CANCEL_REQUEST', actorUserId: ticket.creatorUserId, stepId: ticket.currentStepId, comment, at });
      return;
    case 'transfer': {
      // Người giữ bước xin chuyển việc, để trưởng đơn vị tự chọn người nhận
      const holder = db.users.find((user) => user.id === holderOf(db, ticket));
      const step = currentStepOf(db, ticket);
      if (holder && step) createTransferRequest(db, ticket, step, holder, null, comment ?? '', at);
      return;
    }
    case 'cancel': {
      const holder = holderOf(db, ticket);
      const request = db.ticketCancelRequests.find((candidate) => candidate.ticketId === ticket.id && candidate.status === 'PENDING');
      if (request) {
        request.status = 'APPROVED';
        request.decidedByUserId = holder;
        request.decisionNote = comment;
        request.decidedAt = new Date(at).toISOString();
      }
      cancelTicket(db, ticket, holder, comment, at);
      return;
    }
  }
}

/** Ghi thông tin tệp mẫu; nội dung tải về dựng lúc tải (khoá `seed:` không có trong kho tệp). */
function addAttachments(db: TenantDb, ticket: MockTicket, attachments: AttachmentSeed[], at: number): void {
  for (const seed of attachments) {
    const field = db.formFields.find((candidate) => candidate.formId === ticket.formId && candidate.fieldKey === seed.fieldKey);
    db.seq.attachment += 1;
    db.ticketAttachments.push({
      id: db.seq.attachment,
      ticketId: ticket.id,
      fieldId: field?.id ?? null,
      fileName: seed.fileName,
      fileType: seed.fileName.endsWith('.pdf') ? 'application/pdf' : 'image/png',
      fileSize: seed.sizeKb * KB,
      uploadedBy: ticket.creatorUserId,
      uploadedAt: new Date(at).toISOString(),
      storageKey: `seed:${db.seq.attachment}`,
    });
  }
}

/** Dựng một đơn mẫu: tạo nháp, gửi (trừ đơn nháp), rồi áp lần lượt các thao tác. */
export function seedTicket(db: TenantDb, seed: TicketSeed, now: number, adminId: number | null): void {
  const form = formVersionOf(db, seed.form, seed.version);
  const at = now - seed.hoursAgo * HOUR_MS;
  const iso = new Date(at).toISOString();
  db.seq.ticket += 1;
  const ticket: MockTicket = {
    id: db.seq.ticket,
    ticketCode: null,
    formId: form.id,
    workflowId: null,
    creatorUserId: userIdOf(db, seed.creator),
    status: 'DRAFT',
    priority: seed.priority ?? 'NORMAL',
    submissionRound: 1,
    revisionCount: 0,
    version: 0,
    values: seed.values,
    previousValues: null,
    currentStepId: null,
    dueDate: null,
    submittedAt: null,
    completedAt: null,
    createdAt: iso,
    updatedAt: iso,
  };
  db.tickets.push(ticket);
  addAttachments(db, ticket, seed.attachments ?? [], at);
  if (seed.draft) return;
  if (form.workflowId === null) throw new Error(`Seed đơn hỏng: mẫu đơn ${form.formCode} chưa gán quy trình`);
  submitTicket(db, ticket, form.formCode, form.workflowId, adminId, at);
  for (const action of seed.actions ?? []) {
    applyAction(db, ticket, action, now - action.hoursAgo * HOUR_MS);
  }
}

/**
 * Seed đơn mẫu cho BC Phong. Uỷ quyền mẫu (quanly → phogiamdoc, đã kết thúc) ghi trước để đơn gửi trong khoảng đó được giao
 * thay. Đơn dựng theo thứ tự thời gian gửi để mã đơn tăng dần theo thời gian.
 */
export function seedTickets(db: TenantDb, now = Date.now()): void {
  db.seq.delegation += 1;
  db.approvalDelegations.push({
    id: db.seq.delegation,
    fromUserId: userIdOf(db, 'quanly'),
    toUserId: userIdOf(db, 'phogiamdoc'),
    fromDate: dayFrom(now, -20),
    toDate: dayFrom(now, -15),
    reason: 'Đi công tác Singapore',
    isActive: true,
    createdAt: new Date(now - 21 * DAY_HOURS * HOUR_MS).toISOString(),
  });
  const adminId = activeAdminIds(db)[0] ?? null;
  const seeds = ticketSeeds(now).sort((a, b) => b.hoursAgo - a.hoursAgo);
  for (const seed of seeds) seedTicket(db, seed, now, adminId);
  for (const seed of processingSeeds(now)) seedTicket(db, seed, now, adminId);
  seedCurrentDelegations(db, now);
}

/**
 * Hai uỷ quyền còn hiệu lực, ghi SAU khi dựng đơn để không đổi người nhận của đơn mẫu: nhân sự đang uỷ quyền cho một nhân
 * viên kinh doanh (bước "Nhân sự lưu hồ sơ" từ nay về người thay), và trưởng phòng Kinh doanh khai sẵn một kỳ đi vắng sắp tới.
 */
function seedCurrentDelegations(db: TenantDb, now: number): void {
  const delegations = [
    { from: 'nhansu01', to: 'nv02', fromDays: -1, toDays: 5, reason: 'Nghỉ phép năm' },
    { from: 'quanly', to: 'phogiamdoc', fromDays: 10, toDays: 14, reason: 'Đi công tác Đà Nẵng' },
  ];
  for (const item of delegations) {
    db.seq.delegation += 1;
    db.approvalDelegations.push({
      id: db.seq.delegation,
      fromUserId: userIdOf(db, item.from),
      toUserId: userIdOf(db, item.to),
      fromDate: dayFrom(now, item.fromDays),
      toDate: dayFrom(now, item.toDays),
      reason: item.reason,
      isActive: true,
      createdAt: new Date(now - 2 * DAY_HOURS * HOUR_MS).toISOString(),
    });
  }
}
