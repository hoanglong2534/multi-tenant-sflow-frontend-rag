/**
 * Kiểm một lượt tải tài liệu tri thức ở trình duyệt trước khi gửi: tên tài liệu, loại và cỡ tệp, dung lượng còn lại
 * của gói, trần số đoạn tri thức — mỗi lỗi kèm mã câu báo để trang hiện.
 */
import type { TFunction } from 'i18next';

import type { MsgCode } from '@/config/messages';
import {
  DOC_NAME_MAX,
  DOC_NAME_MIN,
  KNOWLEDGE_EXTENSIONS,
  KNOWLEDGE_MAX_FILE_BYTES,
  type KnowledgeFileInspection,
} from '@/lib/knowledge/fileRules';
import type { MessageParams } from '@/types/common';
import { BYTES_PER_MB } from '@/utils/file/fileSize';

import type { KnowledgeSummary } from '../types/knowledge';

const MB_PER_GB = 1024;

/** Danh sách loại tệp nhận, dạng chữ cho câu báo — ví dụ "PDF, DOCX, TXT, XLSX". */
export const TYPE_LIST = KNOWLEDGE_EXTENSIONS.map((extension) => extension.slice(1).toUpperCase()).join(', ');

/** Một câu báo kèm tham số. */
export interface Problem {
  /** Mã câu báo. */
  code: MsgCode;
  /** Tham số điền vào câu báo. */
  params: MessageParams;
}

/** `true` khi tên tài liệu đủ độ dài. */
export function isValidName(name: string): boolean {
  const length = name.trim().length;
  return length >= DOC_NAME_MIN && length <= DOC_NAME_MAX;
}

/** Câu báo cho một tệp bị loại khi kiểm. */
export function problemOf(t: TFunction, file: File, inspection: KnowledgeFileInspection): Problem | null {
  if (inspection.issue === null) return null;
  if (inspection.issue === 'PAGES') {
    return {
      code: 'MSG-120',
      params: {
        tenTep: file.name,
        soTrangHoacSoDong: t('i_assistant:upload.pageCount', { n: inspection.pageCount ?? 0 }),
      },
    };
  }
  return {
    code: 'MSG-84',
    params: {
      danhSachDuoi: TYPE_LIST,
      n: KNOWLEDGE_MAX_FILE_BYTES / BYTES_PER_MB,
      duoiThat: inspection.actualExtension,
      kichThuocThat: (file.size / BYTES_PER_MB).toFixed(1),
    },
  };
}

/** Lượng dung lượng còn lại của gói, MB; `null` = không giới hạn. */
export function storageLeftMb(summary: KnowledgeSummary | undefined): number | null {
  if (!summary || summary.storageLimitMb === null) return null;
  return summary.storageLimitMb - summary.storageUsedMb;
}

/** Câu báo hết dung lượng của gói. */
export function storageProblem(summary: KnowledgeSummary): Problem {
  return {
    code: 'MSG-41',
    params: {
      tenGoi: summary.packageName,
      hanMuc: (summary.storageLimitMb ?? 0) / MB_PER_GB,
      hienTai: (summary.storageUsedMb / MB_PER_GB).toFixed(2),
    },
  };
}

/** Câu báo kho đã chạm trần số đoạn, hoặc `null` khi còn chỗ. */
export function chunkProblem(summary: KnowledgeSummary | undefined): Problem | null {
  if (!summary || summary.chunkLimit === null || summary.chunkUsed < summary.chunkLimit) return null;
  return {
    code: 'MSG-121',
    params: {
      hienTai: summary.chunkUsed,
      tran: summary.chunkLimit,
      tenGoi: summary.packageName,
      tenTaiLieu: '…',
      soDoan: 0,
    },
  };
}
