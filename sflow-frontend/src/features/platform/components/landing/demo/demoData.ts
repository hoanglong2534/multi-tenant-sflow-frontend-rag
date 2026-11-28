/**
 * Dữ liệu giả của phần demo trên trang giới thiệu: thứ tự các cảnh, nhịp chạy, trường mẫu đơn, các bước quy trình, người
 * duyệt, đơn mới cần phân công, câu hỏi cho trợ lý, số liệu báo cáo. Toàn bộ là dữ liệu hư cấu, không gọi máy chủ.
 * Tệp này chỉ giữ cấu trúc và con số; chữ hiện trên màn nằm ở khoá dịch `landing.demo.*` trong tệp ngôn ngữ `a_platform`.
 */

/** Các cảnh của demo, theo thứ tự chạy. */
export const DEMO_TABS = ['form', 'workflow', 'approval', 'assign', 'assistant', 'report'] as const;

/** Mã một cảnh của demo. */
export type DemoTab = (typeof DEMO_TABS)[number];

/** Đường dẫn giả hiện trên thanh địa chỉ của khung cửa sổ, theo cảnh. */
export const DEMO_ADDRESS: Record<DemoTab, string> = {
  form: 'sflow.io.vn/t/demo/forms/nghi-phep/builder',
  workflow: 'sflow.io.vn/t/demo/workflows/nghi-phep',
  approval: 'sflow.io.vn/t/demo/tickets/NP-202611-0012',
  assign: 'sflow.io.vn/t/demo/departments/nhan-su',
  assistant: 'sflow.io.vn/t/demo/assistant',
  report: 'sflow.io.vn/t/demo/reports',
};

/** Chờ bao lâu sau khi một cảnh chạy xong thì tự sang cảnh kế, mili giây. */
export const DEMO_AUTO_ADVANCE_MS = 4000;

/** Phần demo phải lộ ra ít nhất chừng này (tỉ lệ 0–1) mới bắt đầu tự chạy. */
export const DEMO_VISIBLE_RATIO = 0.35;

// ---------- Cảnh 1: tạo mẫu đơn ----------

/** Kiểu trường hiện trên bảng bên trái của trình dựng giả. */
export type DemoFieldType = 'text' | 'date' | 'textarea' | 'file' | 'number' | 'select' | 'checkbox';

/** Các kiểu trường có trên bảng chọn, theo thứ tự hiện. */
export const FORM_FIELD_TYPES: DemoFieldType[] = ['text', 'date', 'textarea', 'file', 'number', 'select', 'checkbox'];

/** Bốn trường kịch bản tự kéo vào mẫu "Đơn xin nghỉ phép", theo thứ tự. */
export const FORM_SCRIPT_FIELDS: { key: string; type: DemoFieldType }[] = [
  { key: 'fullName', type: 'text' },
  { key: 'leaveDates', type: 'date' },
  { key: 'reason', type: 'textarea' },
  { key: 'attachment', type: 'file' },
];

/** Số trường tối đa người xem thêm được vào mẫu đơn giả. */
export const FORM_MAX_FIELDS = 8;

/** Nhịp kéo một trường, mili giây. */
export const FORM_STEP_MS = 1400;

/** Thời gian "con trỏ" kéo một trường từ bảng chọn sang mẫu đơn, mili giây. */
export const FORM_DRAG_MS = 750;

// ---------- Cảnh 2 và 3: quy trình, duyệt đơn ----------

/** Số ngày nghỉ mặc định của đơn mẫu. */
export const LEAVE_DAYS_DEFAULT = 5;

/** Số ngày nghỉ nhỏ nhất, lớn nhất trên thanh trượt. */
export const LEAVE_DAYS_RANGE = { min: 1, max: 10 } as const;

/** Nghỉ quá số ngày này thì đơn phải qua thêm bước Giám đốc. */
export const DIRECTOR_THRESHOLD_DAYS = 3;

/** Một bước duyệt của quy trình nghỉ phép. */
export interface DemoApprovalStep {
  /** Khoá bước — cũng là khoá dịch tên bước và tên người duyệt. */
  key: 'manager' | 'director' | 'hr';
  /** `true` = chỉ chạy khi số ngày nghỉ vượt ngưỡng. */
  conditional: boolean;
}

/** Các bước duyệt sau khi nhân viên gửi đơn, theo thứ tự. */
export const APPROVAL_STEPS: DemoApprovalStep[] = [
  { key: 'manager', conditional: false },
  { key: 'director', conditional: true },
  { key: 'hr', conditional: false },
];

/** Mã đơn mẫu. */
export const DEMO_TICKET_CODE = 'NP-202611-0012';

/** Giờ gửi đơn mẫu (giờ, phút) — mốc của dòng lịch sử đầu tiên. */
export const DEMO_SUBMITTED_AT = { hour: 8, minute: 30 } as const;

/** Mỗi lượt duyệt kế tiếp cách lượt trước chừng này phút (chỉ để dòng lịch sử có giờ khác nhau). */
export const DEMO_MINUTES_BETWEEN_ACTIONS = 47;

/** Nhịp các bước của cảnh quy trình, mili giây. */
export const WORKFLOW_STEP_MS = 1250;

/** Nhịp tự duyệt của cảnh duyệt đơn, mili giây. */
export const APPROVAL_STEP_MS = 1700;

// ---------- Cảnh 4: phân công tự động ----------

/** Một nhân viên của phòng trong cảnh phân công. */
export interface DemoAssignee {
  /** Khoá người — cũng là khoá dịch họ tên. */
  key: string;
  /** Số việc đang giữ lúc bắt đầu. */
  initialLoad: number;
}

/** Ba nhân viên phòng Nhân sự và số việc họ đang giữ. */
export const ASSIGNEES: DemoAssignee[] = [
  { key: 'lan', initialLoad: 4 },
  { key: 'minh', initialLoad: 1 },
  { key: 'hoa', initialLoad: 2 },
];

/** Thanh số việc đầy khi đạt chừng này việc. */
export const ASSIGNEE_CAPACITY = 8;

/** Các đơn mới lần lượt đổ về, mã và khoá dịch loại đơn. */
export const NEW_TICKETS: { code: string; kind: 'leave' | 'overtime' | 'equipment' }[] = [
  { code: 'NP-202611-0013', kind: 'leave' },
  { code: 'TC-202611-0004', kind: 'overtime' },
  { code: 'NP-202611-0014', kind: 'leave' },
  { code: 'CP-202611-0021', kind: 'equipment' },
  { code: 'NP-202611-0015', kind: 'leave' },
  { code: 'TC-202611-0005', kind: 'overtime' },
];

/** Số đơn kịch bản tự phân công trước khi dừng. */
export const ASSIGN_SCRIPT_COUNT = 3;

/** Nhịp phân công một đơn, mili giây. */
export const ASSIGN_STEP_MS = 1500;

// ---------- Cảnh 5: trợ lý ảo ----------

/** Khoá các câu hỏi mẫu — khoá dịch của câu hỏi, câu trả lời và đoạn tài liệu được trích. */
export const ASSISTANT_QUESTIONS = ['annualLeave', 'overtime', 'sickLeave'] as const;

/** Mã một câu hỏi mẫu. */
export type AssistantQuestion = (typeof ASSISTANT_QUESTIONS)[number];

/** Số ký tự hiện thêm mỗi nhịp khi trợ lý "gõ" câu trả lời. */
export const TYPING_CHARS_PER_TICK = 3;

/** Nhịp gõ chữ, mili giây. */
export const TYPING_TICK_MS = 28;

/** Trợ lý "suy nghĩ" bao lâu trước khi gõ, mili giây. */
export const ASSISTANT_THINKING_MS = 700;

/** Đoạn thứ mấy (đếm từ 0) trong ba đoạn tài liệu được tô sáng, theo câu hỏi. */
export const CITED_PARAGRAPH: Record<AssistantQuestion, number> = { annualLeave: 1, overtime: 0, sickLeave: 2 };

// ---------- Cảnh 6: báo cáo ----------

/** Số đơn theo sáu tháng gần nhất (tháng/năm, số đơn). */
export const REPORT_MONTHLY: { month: string; count: number }[] = [
  { month: '06/2026', count: 64 },
  { month: '07/2026', count: 78 },
  { month: '08/2026', count: 71 },
  { month: '09/2026', count: 96 },
  { month: '10/2026', count: 112 },
  { month: '11/2026', count: 128 },
];

/** Thời gian duyệt trung bình, giờ. */
export const REPORT_AVG_HOURS = 6.5;

/** Tỉ lệ đơn theo kết quả, phần trăm — cộng lại 100. */
export const REPORT_OUTCOMES: { key: 'approved' | 'rejected' | 'cancelled'; percent: number }[] = [
  { key: 'approved', percent: 92 },
  { key: 'rejected', percent: 6 },
  { key: 'cancelled', percent: 2 },
];

/** Nhịp hiện các khối của cảnh báo cáo, mili giây. */
export const REPORT_STEP_MS = 900;
