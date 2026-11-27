/**
 * Bộ điều hợp MOCK của nhận diện doanh nghiệp — cùng hành vi máy chủ thật: cấu hình nằm trong vùng dữ liệu của chính
 * doanh nghiệp, không ghi gì sang dữ liệu nền tảng · màu tương phản thấp với chữ trắng vẫn lưu, kèm số đo để giao diện
 * nhắc · logo kiểm đuôi, dung lượng, kích thước; tệp SVG được làm sạch (gỡ thẻ script và thuộc tính sự kiện) trước khi lưu.
 */
import type { BrandingApi } from '@/features/organization/api/brandingApi';
import { LOGO_EXTENSIONS, LOGO_MAX_EDGE_PX, LOGO_MAX_MB, type BrandingSettings } from '@/features/organization/types/branding';
import type { EndpointCode } from '@/lib/api/envelope';
import { contrastWithWhite } from '@/utils/color/contrast';
import { BYTES_PER_MB } from '@/utils/file/fileSize';
import { fileExtension, readFileAsDataUrl, readImageSize } from '@/utils/file/imageFile';

import { recordAudit } from './audit';
import { saveDb } from './db';
import { removeLogo, resolveLogoUrl, storeLogo } from './imageStore';
import type { MockTenant, TenantDb } from './model';
import { delay, fail } from './mockServer';
import { requirePermission } from './guard';
import { tenantSession } from './tenantContext';

const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;
const DISPLAY_NAME_MIN = 3;
const DISPLAY_NAME_MAX = 200;
/** Thẻ SVG có thể chạy mã hoặc nhúng nội dung lạ — gỡ hẳn khỏi logo. */
const UNSAFE_SVG_TAGS = ['script', 'foreignObject', 'iframe', 'object', 'embed'];

/** Cấu hình hiện tại của doanh nghiệp, logo đã đổi sang địa chỉ hiển thị được. */
function toSettings(tenant: MockTenant, db: TenantDb): BrandingSettings {
  return {
    logoUrl: resolveLogoUrl(tenant.code, db.settings.logoUrl),
    primaryColor: db.settings.primaryColor,
    displayName: db.settings.displayName,
    tenantName: tenant.name,
  };
}

/** Báo tệp logo không hợp lệ → 400, kèm đuôi và dung lượng thật của tệp. */
function failLogo(endpoint: EndpointCode, file: File): never {
  const sizeMb = Math.round((file.size / BYTES_PER_MB) * 100) / 100;
  fail(endpoint, 400, 'MSG-84', {
    params: { danhSachDuoi: LOGO_EXTENSIONS.join(', '), n: LOGO_MAX_MB, duoiThat: fileExtension(file.name) || '—', kichThuocThat: sizeMb },
    fields: [{ key: 'file', message: '' }],
  });
}

/** Gỡ thẻ nguy hiểm, thuộc tính sự kiện `on…` và liên kết `javascript:` khỏi nội dung SVG. */
function sanitizeSvg(svgText: string): string {
  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
  for (const tag of UNSAFE_SVG_TAGS) {
    doc.querySelectorAll(tag).forEach((element) => element.remove());
  }
  doc.querySelectorAll('*').forEach((element) => {
    for (const attribute of [...element.attributes]) {
      const isEventHandler = attribute.name.toLowerCase().startsWith('on');
      const isScriptLink = /^\s*javascript:/i.test(attribute.value);
      if (isEventHandler || isScriptLink) element.removeAttribute(attribute.name);
    }
  });
  return new XMLSerializer().serializeToString(doc);
}

/** Đổi chuỗi SVG thành data URL (mã hoá base64 qua UTF-8 để giữ được chữ có dấu). */
function svgToDataUrl(svgText: string): string {
  const bytes = new TextEncoder().encode(svgText);
  let binary = '';
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return `data:image/svg+xml;base64,${btoa(binary)}`;
}

/** Kiểm tệp logo rồi trả nội dung data URL (SVG đã làm sạch). */
async function readValidLogo(endpoint: EndpointCode, file: File): Promise<string> {
  const extension = fileExtension(file.name);
  const isAllowedExtension = (LOGO_EXTENSIONS as readonly string[]).includes(extension);
  if (!isAllowedExtension || file.size > LOGO_MAX_MB * BYTES_PER_MB) failLogo(endpoint, file);
  const size = await readImageSize(file);
  if (!size || Math.max(size.width, size.height) > LOGO_MAX_EDGE_PX) failLogo(endpoint, file);
  if (extension === 'svg') return svgToDataUrl(sanitizeSvg(await file.text()));
  return readFileAsDataUrl(file);
}

/** Bộ điều hợp mock của cổng nhận diện doanh nghiệp. */
export const brandingMockApi: BrandingApi = {
  async getBranding() {
    await delay();
    const { tenant, db, user } = tenantSession('EP-05-38');
    requirePermission('EP-05-38', db, user, 'BRANDING_EDIT');
    return toSettings(tenant, db);
  },

  async saveBranding(input) {
    await delay();
    const { tenant, db, user } = tenantSession('EP-05-39');
    requirePermission('EP-05-39', db, user, 'BRANDING_EDIT');
    const primaryColor = input.primaryColor?.trim() || null;
    const displayName = input.displayName?.trim() || null;
    if (primaryColor && !HEX_COLOR.test(primaryColor)) {
      fail('EP-05-39', 400, 'MSG-58', { params: { n: 1 }, fields: [{ key: 'primaryColor', message: '' }] });
    }
    const isBadName = displayName !== null && (displayName.length < DISPLAY_NAME_MIN || displayName.length > DISPLAY_NAME_MAX);
    if (isBadName) fail('EP-05-39', 400, 'MSG-58', { params: { n: 1 }, fields: [{ key: 'displayName', message: '' }] });

    const before = `${db.settings.primaryColor ?? 'mặc định'}, ${db.settings.displayName ?? 'tên pháp lý'}`;
    db.settings.primaryColor = primaryColor ? primaryColor.toUpperCase() : null;
    db.settings.displayName = displayName;
    const after = `${db.settings.primaryColor ?? 'mặc định'}, ${db.settings.displayName ?? 'tên pháp lý'}`;
    recordAudit(db, { actorUserId: user.id, action: 'BRANDING_CHANGE', target: null, detail: `Màu, tên hiển thị: ${before} → ${after}` });
    saveDb();
    const contrastRatio = db.settings.primaryColor ? contrastWithWhite(db.settings.primaryColor) : null;
    return { ...toSettings(tenant, db), contrastRatio };
  },

  async uploadLogo(file) {
    await delay();
    const { tenant, db, user } = tenantSession('EP-05-40');
    requirePermission('EP-05-40', db, user, 'BRANDING_EDIT');
    const dataUrl = await readValidLogo('EP-05-40', file);
    try {
      db.settings.logoUrl = storeLogo(tenant.code, dataUrl);
    } catch {
      // Trình duyệt hết chỗ lưu — như máy chủ ghi tệp lỗi
      fail('EP-05-40', 500, 'MSG-59', { reference: 'MOCK-LOGO-STORAGE' });
    }
    recordAudit(db, { actorUserId: user.id, action: 'BRANDING_CHANGE', target: null, detail: `Tải logo mới: ${file.name}` });
    saveDb();
    return { logoUrl: resolveLogoUrl(tenant.code, db.settings.logoUrl) ?? '' };
  },

  async resetBranding() {
    await delay();
    const { tenant, db, user } = tenantSession('EP-05-41');
    requirePermission('EP-05-41', db, user, 'BRANDING_EDIT');
    db.settings.logoUrl = null;
    db.settings.primaryColor = null;
    db.settings.displayName = null;
    removeLogo(tenant.code);
    recordAudit(db, { actorUserId: user.id, action: 'BRANDING_CHANGE', target: null, detail: 'Khôi phục nhận diện mặc định' });
    saveDb();
    return toSettings(tenant, db);
  },
};
