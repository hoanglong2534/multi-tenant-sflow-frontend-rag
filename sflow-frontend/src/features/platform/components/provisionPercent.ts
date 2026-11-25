/**
 * Tính phần trăm của thanh "Tiến độ khởi tạo" từ trạng thái sáu bước con do máy chủ trả. Máy chủ chỉ báo bước nào đã xong,
 * bước nào đang chạy — không báo phần trăm — nên thanh chia theo thời gian ƯỚC TÍNH của từng bước, còn bước đang chạy được
 * nhích dần theo thời gian đã chờ nhưng không bao giờ chạm mốc của bước kế tiếp trước khi máy chủ báo bước đó xong.
 */
import type { ProvisionProgress, ProvisionStep, ProvisionStepName } from '../types/tenant';

/**
 * Thời gian ước tính của từng bước, mili giây — chỉ để chia thanh cho đều tay, không phải số đo. Bước cấp phát vùng dữ liệu
 * phải dựng cả một cụm CSDL riêng (máy chủ chờ tối đa 5 phút) nên chiếm phần lớn thanh; các bước sau chỉ mất vài giây.
 */
const EXPECTED_STEP_MS: Record<ProvisionStepName, number> = {
  CREATE_DATABASE: 90_000,
  CREATE_DB_USER: 2_000,
  MIGRATE: 15_000,
  SEED_CATALOG: 8_000,
  CREATE_ADMIN: 3_000,
  ACTIVATE: 5_000,
};

/** Bước đang chạy chỉ được nhích tới 90 % phần của nó — 10 % còn lại chờ máy chủ báo bước đã xong. */
const MAX_RUNNING_SHARE = 0.9;
/** Thanh đầy. */
const FULL_PERCENT = 100;
/** Phần trăm cao nhất khi chưa xong hẳn — 100 % chỉ hiện khi doanh nghiệp đã hoạt động. */
const MAX_UNFINISHED_PERCENT = 99;

/** Bước đang chạy hoặc bước bị lỗi; `undefined` khi chưa bước nào bắt đầu hoặc mọi bước đã xong. */
export function activeStepOf(progress: ProvisionProgress): ProvisionStep | undefined {
  return progress.steps.find((step) => step.state === 'RUNNING' || step.state === 'FAILED');
}

/**
 * Phần đã đi được của bước đang chạy, từ 0 tới 0,9: lúc đầu nhích nhanh, càng về sau càng chậm, không bao giờ tới hẳn.
 * Ví dụ bước ước 90 giây: chờ 30 giây được khoảng 0,26; chờ 90 giây khoảng 0,57; chờ 3 phút khoảng 0,78.
 */
function runningShare(stepName: ProvisionStepName, elapsedMs: number): number {
  const expectedMs = EXPECTED_STEP_MS[stepName];
  return MAX_RUNNING_SHARE * (1 - Math.exp(-elapsedMs / expectedMs));
}

/**
 * Phần trăm tiến độ khởi tạo, số nguyên từ 0 tới 100. Doanh nghiệp đã hoạt động thì luôn 100; lỗi thì chỉ tính các bước đã xong.
 * @param runningElapsedMs thời gian bước đang chạy đã chạy, đo từ lúc giao diện thấy bước đó bắt đầu, mili giây.
 */
export function provisionPercent(progress: ProvisionProgress | undefined, runningElapsedMs: number): number {
  if (!progress) {
    return 0;
  }
  if (progress.status === 'ACTIVE') {
    return FULL_PERCENT;
  }
  let totalMs = 0;
  let passedMs = 0;
  for (const step of progress.steps) {
    const expectedMs = EXPECTED_STEP_MS[step.name];
    totalMs += expectedMs;
    if (step.state === 'DONE') {
      passedMs += expectedMs;
    }
    if (step.state === 'RUNNING') {
      passedMs += expectedMs * runningShare(step.name, runningElapsedMs);
    }
  }
  if (totalMs === 0) {
    return 0;
  }
  const percent = Math.floor((passedMs / totalMs) * FULL_PERCENT);
  return Math.min(percent, MAX_UNFINISHED_PERCENT);
}
