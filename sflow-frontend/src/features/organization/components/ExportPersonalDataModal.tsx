/**
 * Popup xuất dữ liệu cá nhân của một nhân viên: liệt kê các nhóm dữ liệu sẽ xuất, chọn bảng tính hoặc PDF rồi tải về.
 * PDF do trình duyệt tự dựng từ dữ liệu có cấu trúc (mẫu in ngoài vùng nhìn thấy). Thao tác chỉ đọc nhưng máy chủ vẫn ghi
 * nhật ký ai đã xuất dữ liệu của ai.
 */
import { Alert, Button, Flex, List, Modal, Radio, theme, Typography } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { saveFile } from '@/lib/api/download';
import { exportElementToPdf } from '@/lib/export/pdf';

import { useExportPersonalDataFile, useFetchPersonalData } from '../api/userQueries';
import type { PersonalData } from '../types/user';

import { PERSONAL_PRINT_WIDTH_PX, PersonalDataPrintView } from './PersonalDataPrintView';

/** Vị trí đặt mẫu in: ngoài màn hình, vẫn được trình duyệt dựng để chụp. */
const OFFSCREEN_LEFT_PX = -10_000;
/** Các nhóm dữ liệu sẽ xuất, theo thứ tự hiển thị. */
const DATA_GROUPS = ['identity', 'contact', 'organization', 'roles', 'tickets', 'steps'] as const;

/** Định dạng tệp người dùng chọn. */
type ExportFormat = 'xlsx' | 'pdf';

/** Người được xuất dữ liệu. */
export interface PersonalDataTarget {
  /** Khoá người dùng. */
  id: number;
  /** Họ và tên. */
  fullName: string;
  /** Tên đăng nhập. */
  username: string;
}

/** Props của `ExportPersonalDataModal`. */
interface ExportPersonalDataModalProps {
  /** Người được xuất; `null` = popup đóng. */
  target: PersonalDataTarget | null;
  /** Gọi khi popup đóng. */
  onClose: () => void;
}

/** Popup xuất dữ liệu cá nhân. */
export function ExportPersonalDataModal({ target, onClose }: ExportPersonalDataModalProps) {
  const { t } = useTranslation(['c_org', 'common']);
  const { token } = theme.useToken();
  const [format, setFormat] = useState<ExportFormat>('xlsx');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // Dữ liệu đang chờ chụp thành PDF — mẫu in chỉ có trong DOM sau lần dựng kế tiếp
  const [printData, setPrintData] = useState<PersonalData | null>(null);
  const printRef = useRef<HTMLDivElement>(null);
  const exportFile = useExportPersonalDataFile();
  const fetchData = useFetchPersonalData();

  useEffect(() => {
    const element = printRef.current;
    if (!printData || !element || !target) return;
    exportElementToPdf(element, `du-lieu-ca-nhan-${target.username}.pdf`)
      .then(onClose)
      .catch(() => setFailed(true))
      .finally(() => {
        setPrintData(null);
        setBusy(false);
      });
  }, [printData, target, onClose]);

  const runExport = async () => {
    if (!target) return;
    setFailed(false);
    setBusy(true);
    try {
      if (format === 'xlsx') {
        saveFile(await exportFile.mutateAsync(target.id));
        setBusy(false);
        onClose();
        return;
      }
      setPrintData(await fetchData.mutateAsync(target.id));
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <Modal
      open={target !== null}
      title={t('personalData.title')}
      onCancel={onClose}
      destroyOnHidden
      footer={
        <Flex justify="flex-end" gap={token.marginSM}>
          <Button onClick={onClose} disabled={busy}>
            {t('common:action.cancel')}
          </Button>
          <Button type="primary" loading={busy} onClick={() => void runExport()}>
            {t('personalData.export')}
          </Button>
        </Flex>
      }
    >
      <Flex vertical gap={token.margin}>
        <Typography.Text>
          {t('personalData.subject')}: <b>{target?.fullName}</b> ({target?.username})
        </Typography.Text>
        <List
          size="small"
          bordered
          header={<Typography.Text strong>{t('personalData.contents')}</Typography.Text>}
          dataSource={[...DATA_GROUPS]}
          renderItem={(group) => <List.Item>{t(`personalData.group.${group}`)}</List.Item>}
        />
        <Radio.Group value={format} onChange={(event) => setFormat(event.target.value as ExportFormat)}>
          <Radio value="xlsx">{t('personalData.formatSheet')}</Radio>
          <Radio value="pdf">{t('personalData.formatPdf')}</Radio>
        </Radio.Group>
        <Typography.Text type="secondary">{t('personalData.auditNote')}</Typography.Text>
        {failed ? <Alert type="error" showIcon message={<MessageText code="MSG-59" />} /> : null}
      </Flex>
      {printData
        ? createPortal(
            <div ref={printRef} aria-hidden style={{ position: 'fixed', top: 0, left: OFFSCREEN_LEFT_PX, width: PERSONAL_PRINT_WIDTH_PX }}>
              <PersonalDataPrintView data={printData} />
            </div>,
            document.body,
          )
        : null}
    </Modal>
  );
}
