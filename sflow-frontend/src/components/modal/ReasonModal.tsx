/**
 * Popup xác nhận có ô LÝ DO và ô GÕ LẠI MÃ — dùng chung cho các thao tác hệ trọng: tạm khoá, chấm dứt, xoá dữ liệu
 * doanh nghiệp; khoá, xoá, ẩn danh nhân viên; sau này từ chối, huỷ đơn.
 * - Lý do mặc định 5–500 ký tự, bắt buộc hoặc tuỳ chọn theo thao tác; thao tác cần giới hạn khác thì truyền `reasonMin`,
 *   `reasonMax` (ví dụ ghi đè người xử lý 5–2000).
 * - Gõ lại mã: nút xác nhận chỉ bật khi gõ khớp khít.
 * - Hai bước: bước 1 chỉ hiện nội dung cảnh báo + "Tiếp tục", bước 2 mới hiện ô nhập (dùng cho xoá dữ liệu doanh nghiệp).
 * Lỗi máy chủ hiện ngay trong popup: lỗi theo ô gắn dưới ô, lỗi chung hiện thành câu báo ở đầu. Trên điện thoại popup phủ
 * trọn màn.
 */
import { Alert, Button, Flex, Form, Input, Modal, theme } from 'antd';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { useServerFieldErrors } from '@/components/form/useServerFieldErrors';
import { isMsgCode } from '@/config/messages';
import { isAppError } from '@/lib/api/envelope';

import { usePhoneModalProps } from './usePhoneModalProps';

/** Độ dài lý do mặc định, ký tự. */
const DEFAULT_REASON_MIN = 5;
const DEFAULT_REASON_MAX = 500;

/** Giá trị người dùng đã nhập. */
interface ReasonModalValues {
  /** Lý do đã cắt khoảng trắng; chuỗi rỗng khi không nhập. */
  reason: string;
  /** Mã đã gõ lại; chuỗi rỗng khi popup không có ô này. */
  confirmCode: string;
}

/** Props của `ReasonModal`. */
interface ReasonModalProps {
  /** Đang mở. */
  open: boolean;
  /** Tiêu đề popup. */
  title: ReactNode;
  /** Nội dung cảnh báo — nêu rõ hậu quả. */
  description: ReactNode;
  /** Tô đỏ nút xác nhận và khối cảnh báo cho thao tác không hoàn tác được. */
  danger?: boolean;
  /** Ô lý do: `required` bắt buộc, `optional` tuỳ chọn, `none` không có ô. */
  reason: 'required' | 'optional' | 'none';
  /** Nhãn của ô lý do, ví dụ "Ghi chú đối soát"; mặc định "Lý do". */
  reasonLabel?: string;
  /** Số ký tự tối thiểu của lý do khi có nhập; mặc định 5. */
  reasonMin?: number;
  /** Số ký tự tối đa của lý do; mặc định 500. */
  reasonMax?: number;
  /** Nội dung thêm dưới câu báo lỗi — ví dụ nút chuyển sang thao tác khác khi máy chủ từ chối. */
  extra?: ReactNode;
  /** Mã phải gõ lại để xác nhận; bỏ trống thì không có ô gõ lại. */
  confirmCode?: string;
  /** Nhãn của ô gõ lại, ví dụ "Gõ lại họ tên để xác nhận"; mặc định "Gõ lại mã … để xác nhận". */
  confirmCodeLabel?: string;
  /** Có bước 1 riêng chỉ để đọc cảnh báo. */
  twoStep?: boolean;
  /** Chữ trên nút xác nhận. */
  confirmLabel: string;
  /** Đang gửi yêu cầu. */
  loading: boolean;
  /** Lỗi của lần gửi gần nhất, nếu có. */
  error?: unknown;
  /** Người dùng bấm xác nhận với dữ liệu hợp lệ. */
  onConfirm: (values: ReasonModalValues) => void;
  /** Người dùng đóng popup. */
  onCancel: () => void;
}

/** Popup xác nhận có lý do, gõ lại mã, tuỳ chọn hai bước. */
export function ReasonModal(props: ReasonModalProps) {
  const { open, title, description, danger, reason, reasonLabel, confirmCode, confirmCodeLabel, twoStep, confirmLabel, loading, error, onConfirm, onCancel } =
    props;
  const reasonMin = props.reasonMin ?? DEFAULT_REASON_MIN;
  const reasonMax = props.reasonMax ?? DEFAULT_REASON_MAX;
  const { t } = useTranslation('common');
  const { token } = theme.useToken();
  const [form] = Form.useForm<ReasonModalValues>();
  const applyFieldErrors = useServerFieldErrors(form);
  const [step, setStep] = useState(twoStep ? 1 : 2);
  const typedCode = Form.useWatch('confirmCode', form) ?? '';
  const phoneModalProps = usePhoneModalProps();

  // Mở lại popup thì về trạng thái ban đầu
  useEffect(() => {
    if (open) {
      form.resetFields();
      setStep(twoStep ? 1 : 2);
    }
  }, [open, twoStep, form]);

  // Lỗi theo ô gắn dưới ô (làm trong effect vì phải sửa trạng thái biểu mẫu); lỗi chung hiện ở đầu popup
  const [hasFieldErrors, setHasFieldErrors] = useState(false);
  useEffect(() => {
    setHasFieldErrors(error ? applyFieldErrors(error) : false);
  }, [error, applyFieldErrors]);
  const generalError = !hasFieldErrors && isAppError(error) && isMsgCode(error.code) ? error : null;

  const codeMatches = !confirmCode || typedCode === confirmCode;
  const submit = (values: ReasonModalValues) => {
    onConfirm({ reason: values.reason?.trim() ?? '', confirmCode: values.confirmCode ?? '' });
  };

  const footer =
    step === 1 ? (
      <Flex justify="flex-end" gap={token.marginSM}>
        <Button onClick={onCancel}>{t('action.cancel')}</Button>
        <Button type="primary" danger={danger} onClick={() => setStep(2)}>
          {t('action.continue')}
        </Button>
      </Flex>
    ) : (
      <Flex justify="flex-end" gap={token.marginSM}>
        <Button onClick={onCancel} disabled={loading}>
          {t('action.cancel')}
        </Button>
        <Button type="primary" danger={danger} loading={loading} disabled={!codeMatches} onClick={() => form.submit()}>
          {confirmLabel}
        </Button>
      </Flex>
    );

  return (
    <Modal {...phoneModalProps} open={open} title={title} onCancel={onCancel} footer={footer} destroyOnHidden maskClosable={!loading}>
      <Flex vertical gap={token.margin}>
        <Alert type={danger ? 'error' : 'warning'} showIcon message={description} />
        {generalError?.code && isMsgCode(generalError.code) ? (
          <Alert type="error" showIcon message={<MessageText code={generalError.code} params={generalError.params} serverMessage={generalError.serverMessage} reference={generalError.reference} />} />
        ) : null}
        {props.extra}
        {step === 2 ? (
          <Form form={form} layout="vertical" onFinish={submit} requiredMark>
            {reason !== 'none' ? (
              <Form.Item
                name="reason"
                label={reasonLabel ?? t('reasonModal.reason')}
                rules={[
                  { required: reason === 'required', whitespace: true, message: t('reasonModal.reasonRequired') },
                  { min: reasonMin, max: reasonMax, message: t('reasonModal.reasonLength', { min: reasonMin, max: reasonMax }) },
                ]}
              >
                <Input.TextArea rows={3} maxLength={reasonMax} showCount />
              </Form.Item>
            ) : null}
            {confirmCode ? (
              <Form.Item name="confirmCode" label={confirmCodeLabel ?? t('reasonModal.retypeCode', { code: confirmCode })} required>
                <Input autoComplete="off" spellCheck={false} />
              </Form.Item>
            ) : null}
          </Form>
        ) : null}
      </Flex>
    </Modal>
  );
}
