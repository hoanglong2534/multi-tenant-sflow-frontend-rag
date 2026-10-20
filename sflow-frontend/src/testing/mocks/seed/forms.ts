/**
 * Seed lĩnh vực và mẫu đơn mẫu của BC Phong: bốn lĩnh vực, năm mẫu đơn đang dùng gắn với bốn quy trình mẫu, một mẫu đơn
 * nháp chưa có trường nào và chưa gán quy trình, một mẫu đơn đã thu hồi. Mẫu đơn nghỉ phép có ba phiên bản (hai bản cũ đã
 * bị thay) để trang lịch sử phiên bản có thứ để so sánh. Phải chạy sau khi đã thêm quy trình của BC Phong.
 */
import { emptyValidation } from '@/lib/forms/fieldRules';
import type { FieldType, FormArchiveReason, FormCategoryIcon, FormStatus, FormType } from '@/types/enums';
import type { FieldValidation } from '@/types/form';

import type { TenantDb } from '../model';

/** Mô tả gọn một lĩnh vực khi seed. */
export interface CategorySeed {
  /** Mã lĩnh vực. */
  code: string;
  /** Tên lĩnh vực. */
  name: string;
  /** Biểu tượng. */
  icon: FormCategoryIcon;
  /** Mô tả ngắn. */
  description: string;
}

/** Mô tả gọn một trường khi seed; ràng buộc chỉ ghi phần khác mặc định. */
export interface FieldSeed {
  /** Mã trường. */
  key: string;
  /** Nhãn trường. */
  label: string;
  /** Kiểu trường. */
  type: FieldType;
  /** Danh sách lựa chọn. */
  options?: string[];
  /** Chữ gợi ý trong ô. */
  placeholder?: string;
  /** Câu hướng dẫn dưới ô. */
  helpText?: string;
  /** Ràng buộc khác mặc định. */
  rules?: Partial<FieldValidation>;
}

/** Mô tả gọn một phiên bản mẫu đơn khi seed. */
export interface VersionSeed {
  /** Trạng thái phiên bản. */
  status: FormStatus;
  /** Lúc tạo, chuỗi ISO 8601. */
  createdAt: string;
  /** Lúc thu hồi, chuỗi ISO 8601 — chỉ khi đã thu hồi. */
  archivedAt?: string;
  /** Lý do thu hồi. */
  archiveReason?: FormArchiveReason;
  /** Các trường theo thứ tự hiện. */
  fields: FieldSeed[];
}

/** Mô tả gọn một mẫu đơn khi seed — các phiên bản xếp từ cũ tới mới. */
export interface FormSeed {
  /** Mã mẫu đơn. */
  code: string;
  /** Tên mẫu đơn. */
  name: string;
  /** Mô tả ngắn. */
  description: string;
  /** Mã lĩnh vực. */
  categoryCode: string;
  /** Loại mẫu đơn. */
  type: FormType;
  /** Mã quy trình áp dụng; `null` = chưa gán. */
  workflowCode: string | null;
  /** Các phiên bản, từ cũ tới mới. */
  versions: VersionSeed[];
}

/** Mốc tạo của các mẫu đơn chỉ có một phiên bản. */
const SEEDED_AT = '2026-09-02T02:00:00Z';

const CATEGORIES: CategorySeed[] = [
  { code: 'NHANSU', name: 'Nhân sự', icon: 'team', description: 'Nghỉ phép, làm thêm giờ, hồ sơ cá nhân.' },
  { code: 'TAICHINH', name: 'Tài chính', icon: 'wallet', description: 'Tạm ứng, thanh toán, hoàn ứng.' },
  { code: 'HANHCHINH', name: 'Hành chính', icon: 'file', description: 'Công tác, văn phòng phẩm, xe đưa đón.' },
  { code: 'CNTT', name: 'Công nghệ thông tin', icon: 'laptop', description: 'Cấp thiết bị, tài khoản, hỗ trợ kỹ thuật.' },
];

const LEAVE_TYPE: FieldSeed = {
  key: 'loai_nghi',
  label: 'Loại nghỉ phép',
  type: 'SELECT',
  options: ['Nghỉ phép năm', 'Nghỉ ốm', 'Nghỉ không lương'],
  rules: { isRequired: true },
};
const START_DATE: FieldSeed = { key: 'tu_ngay', label: 'Nghỉ từ ngày', type: 'DATE', rules: { isRequired: true } };
const END_DATE: FieldSeed = { key: 'den_ngay', label: 'Nghỉ đến ngày', type: 'DATE', rules: { isRequired: true } };

/** Trường số ngày nghỉ với trần cho trước — bản cũ 30 ngày, bản mới 60 ngày. */
function leaveDays(max: number): FieldSeed {
  return {
    key: 'so_ngay',
    label: 'Số ngày nghỉ',
    type: 'NUMBER',
    placeholder: 'Ví dụ: 2',
    rules: { isRequired: true, minValue: 1, maxValue: max, errorMessage: `Số ngày nghỉ phải từ 1 đến ${max} ngày.` },
  };
}

/** Trường lý do (chữ dài) — nhãn đổi được để thấy dòng "sửa nhãn" khi so sánh phiên bản. */
function reasonField(label: string): FieldSeed {
  return { key: 'ly_do', label, type: 'TEXTAREA', rules: { maxLength: 1000 } };
}

const FORMS: FormSeed[] = [
  {
    code: 'NGHIPHEP',
    name: 'Đơn xin nghỉ phép',
    description: 'Dùng cho nghỉ phép năm, nghỉ ốm, nghỉ không lương.',
    categoryCode: 'NHANSU',
    type: 'APPROVAL',
    workflowCode: 'QT_NGHIPHEP',
    versions: [
      {
        status: 'ARCHIVED',
        createdAt: '2026-06-15T02:00:00Z',
        archivedAt: '2026-08-02T02:00:00Z',
        archiveReason: 'SUPERSEDED',
        fields: [LEAVE_TYPE, leaveDays(30), START_DATE, reasonField('Ghi chú')],
      },
      {
        status: 'ARCHIVED',
        createdAt: '2026-08-02T02:00:00Z',
        archivedAt: '2026-09-10T02:00:00Z',
        archiveReason: 'SUPERSEDED',
        fields: [LEAVE_TYPE, leaveDays(30), START_DATE, END_DATE, reasonField('Ghi chú')],
      },
      {
        status: 'PUBLISHED',
        createdAt: '2026-09-10T02:00:00Z',
        fields: [
          LEAVE_TYPE,
          leaveDays(60),
          START_DATE,
          END_DATE,
          reasonField('Lý do'),
          {
            key: 'file_dinh_kem',
            label: 'Tệp đính kèm',
            type: 'FILE',
            helpText: 'Giấy khám bệnh hoặc giấy tờ liên quan, nếu có.',
            rules: { allowedExtensions: ['pdf', 'jpg', 'png'], maxSizeMb: 5 },
          },
        ],
      },
    ],
  },
  {
    code: 'NGHIPHEP_TT',
    name: 'Đơn xin nghỉ của thực tập sinh',
    description: 'Thực tập sinh xin nghỉ theo ngày.',
    categoryCode: 'NHANSU',
    type: 'APPROVAL',
    workflowCode: 'QT_NGHIPHEP',
    versions: [{ status: 'PUBLISHED', createdAt: SEEDED_AT, fields: [leaveDays(60), reasonField('Lý do')] }],
  },
  {
    code: 'CAPTHIETBI',
    name: 'Yêu cầu cấp thiết bị',
    description: 'Xin cấp máy tính, màn hình, phụ kiện làm việc.',
    categoryCode: 'CNTT',
    type: 'SERVICE',
    workflowCode: 'QT_CAPTHIETBI',
    versions: [
      {
        status: 'PUBLISHED',
        createdAt: SEEDED_AT,
        fields: [
          {
            key: 'loai_thiet_bi',
            label: 'Loại thiết bị',
            type: 'SELECT',
            options: ['Máy tính xách tay', 'Màn hình', 'Chuột, bàn phím'],
            rules: { isRequired: true },
          },
          { key: 'so_luong', label: 'Số lượng', type: 'NUMBER', rules: { isRequired: true, minValue: 1, maxValue: 20 } },
          reasonField('Lý do'),
        ],
      },
    ],
  },
  {
    code: 'TAMUNG',
    name: 'Đề nghị tạm ứng',
    description: 'Tạm ứng tiền cho công tác, mua sắm nhỏ.',
    categoryCode: 'TAICHINH',
    type: 'APPROVAL',
    workflowCode: 'QT_TAMUNG',
    versions: [
      {
        status: 'PUBLISHED',
        createdAt: SEEDED_AT,
        fields: [
          {
            key: 'so_tien',
            label: 'Số tiền (đồng)',
            type: 'NUMBER',
            rules: { isRequired: true, minValue: 100_000, maxValue: 500_000_000, errorMessage: 'Số tiền tạm ứng từ 100.000 đến 500.000.000 đồng.' },
          },
          { key: 'muc_dich', label: 'Mục đích', type: 'TEXTAREA', rules: { isRequired: true, maxLength: 1000 } },
          { key: 'ngay_can', label: 'Ngày cần tiền', type: 'DATE' },
        ],
      },
    ],
  },
  {
    code: 'HOTROKT',
    name: 'Yêu cầu hỗ trợ kỹ thuật',
    description: 'Báo sự cố máy tính, mạng, phần mềm.',
    categoryCode: 'CNTT',
    type: 'SERVICE',
    workflowCode: 'QT_HOTROKT',
    versions: [
      {
        status: 'PUBLISHED',
        createdAt: SEEDED_AT,
        fields: [
          { key: 'muc_do', label: 'Mức độ', type: 'SELECT', options: ['Thường', 'Nghiêm trọng'], rules: { isRequired: true } },
          { key: 'mo_ta', label: 'Mô tả sự cố', type: 'TEXTAREA', rules: { isRequired: true, maxLength: 2000 } },
          {
            key: 'so_dien_thoai',
            label: 'Số điện thoại liên hệ',
            type: 'TEXT',
            placeholder: '0912345678',
            rules: { customPattern: '^0\\d{9}$', errorMessage: 'Số điện thoại gồm 10 chữ số, bắt đầu bằng 0.' },
          },
          { key: 'can_gap', label: 'Cần xử lý gấp', type: 'CHECKBOX' },
          { key: 'anh_chup', label: 'Ảnh chụp màn hình', type: 'FILE', rules: { allowedExtensions: ['jpg', 'png'], maxSizeMb: 5 } },
        ],
      },
    ],
  },
  {
    code: 'DANGKY_LAMTHEM',
    name: 'Đăng ký làm thêm giờ',
    description: 'Bản nháp đang soạn — chưa có trường nào, chưa gán quy trình.',
    categoryCode: 'NHANSU',
    type: 'APPROVAL',
    workflowCode: null,
    versions: [{ status: 'DRAFT', createdAt: '2026-10-01T02:00:00Z', fields: [] }],
  },
  {
    code: 'CONGTAC',
    name: 'Đề nghị đi công tác',
    description: 'Đã thu hồi — chờ thay bằng mẫu đơn mới.',
    categoryCode: 'HANHCHINH',
    type: 'APPROVAL',
    workflowCode: 'QT_CONGTAC_CU',
    versions: [
      {
        status: 'ARCHIVED',
        createdAt: '2026-05-04T02:00:00Z',
        archivedAt: '2026-09-01T02:00:00Z',
        archiveReason: 'WITHDRAWN',
        fields: [
          { key: 'noi_den', label: 'Nơi đến', type: 'TEXT', rules: { isRequired: true, maxLength: 200 } },
          { key: 'so_ngay', label: 'Số ngày công tác', type: 'NUMBER', rules: { isRequired: true, minValue: 1, maxValue: 30 } },
          { key: 'tu_ngay', label: 'Đi từ ngày', type: 'DATE', rules: { isRequired: true } },
        ],
      },
    ],
  },
];

/** Tra khoá theo một danh sách có mã; không thấy là seed hỏng — báo rõ cái gì thiếu. */
function idOf<T extends { id: number }>(items: T[], matches: (item: T) => boolean, what: string): number {
  const found = items.find(matches);
  if (!found) throw new Error(`Seed mẫu đơn hỏng: không tìm thấy ${what}`);
  return found.id;
}

/** Thêm các trường của một phiên bản. */
function addFields(db: TenantDb, formId: number, fields: FieldSeed[]): void {
  fields.forEach((field, index) => {
    db.seq.formField += 1;
    db.formFields.push({
      id: db.seq.formField,
      formId,
      fieldKey: field.key,
      fieldLabel: field.label,
      fieldType: field.type,
      orderIndex: index + 1,
      placeholder: field.placeholder ?? null,
      helpText: field.helpText ?? null,
      defaultValue: null,
      options: field.options ?? null,
      rules: { ...emptyValidation(field.type), ...field.rules },
    });
  });
}

/** Thêm một mẫu đơn với mọi phiên bản của nó. */
function addForm(db: TenantDb, seed: FormSeed, adminId: number): void {
  const categoryId = idOf(db.formCategories, (category) => category.categoryCode === seed.categoryCode, `lĩnh vực ${seed.categoryCode}`);
  const workflowId = seed.workflowCode
    ? idOf(db.workflows, (workflow) => workflow.workflowCode === seed.workflowCode, `quy trình ${seed.workflowCode}`)
    : null;
  seed.versions.forEach((version, index) => {
    db.seq.formTemplate += 1;
    const formId = db.seq.formTemplate;
    db.formTemplates.push({
      id: formId,
      formCode: seed.code,
      formName: seed.name,
      description: seed.description,
      categoryId,
      formType: seed.type,
      version: index + 1,
      workflowId,
      status: version.status,
      createdBy: adminId,
      createdAt: version.createdAt,
      updatedAt: version.archivedAt ?? version.createdAt,
      archivedAt: version.archivedAt ?? null,
      archiveReason: version.archiveReason ?? null,
    });
    addFields(db, formId, version.fields);
  });
}

/** Thêm lĩnh vực và mẫu đơn mẫu vào vùng dữ liệu của BC Phong. */
export function seedForms(db: TenantDb): void {
  seedFormCatalog(db, CATEGORIES, FORMS);
}

/**
 * Thêm một bộ lĩnh vực và mẫu đơn vào vùng dữ liệu của một doanh nghiệp. Quy trình mà mẫu đơn gán phải có sẵn; người tạo là
 * tài khoản `admin`.
 */
export function seedFormCatalog(db: TenantDb, categories: CategorySeed[], forms: FormSeed[]): void {
  categories.forEach((seed, index) => {
    db.seq.formCategory += 1;
    db.formCategories.push({
      id: db.seq.formCategory,
      categoryCode: seed.code,
      categoryName: seed.name,
      icon: seed.icon,
      orderIndex: index + 1,
      description: seed.description,
    });
  });
  const adminId = idOf(db.users, (user) => user.username === 'admin', 'tài khoản quản trị');
  forms.forEach((seed) => addForm(db, seed, adminId));
}
