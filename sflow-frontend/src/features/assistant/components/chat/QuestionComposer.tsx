/**
 * Ô nhập câu hỏi của trang hỏi đáp: tự giãn theo nội dung, Enter để gửi, Shift+Enter để xuống dòng; kiểm độ dài 3–2.000 ký
 * tự trước khi gửi (báo dưới ô), hiện bộ đếm khi còn dưới 200 ký tự. Bị khoá khi đang chờ câu trả lời hoặc hết lượt hỏi.
 */
import { SendOutlined } from '@ant-design/icons';
import { Button, Flex, Input, Typography, theme } from 'antd';
import { useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { formatNumber } from '@/utils/format/number';
import { currentLanguage } from '@/lib/i18n/i18n';

/** Số ký tự tối thiểu của câu hỏi. */
export const QUESTION_MIN = 3;
/** Số ký tự tối đa của câu hỏi. */
export const QUESTION_MAX = 2_000;
/** Bộ đếm ký tự hiện khi còn dưới bấy nhiêu ký tự. */
const COUNTER_THRESHOLD = 200;
/** Số dòng tối đa ô nhập tự giãn tới. */
const MAX_ROWS = 6;

/** Props của `QuestionComposer`. */
interface QuestionComposerProps {
  /** `true` khi không gửi được (đang chờ, hết lượt). */
  disabled: boolean;
  /** Gửi câu hỏi đã làm sạch khoảng trắng hai đầu. */
  onSend: (question: string) => void;
  /** Đặt con trỏ vào ô nhập khi mở trang. */
  autoFocus?: boolean;
}

/** Ô nhập và nút gửi câu hỏi. */
export function QuestionComposer({ disabled, onSend, autoFocus }: QuestionComposerProps) {
  const { t } = useTranslation('i_assistant');
  const { token } = theme.useToken();
  const [text, setText] = useState('');
  const [lengthError, setLengthError] = useState<number | null>(null);
  const trimmedLength = text.trim().length;
  const remaining = QUESTION_MAX - text.length;

  const send = () => {
    if (disabled) return;
    if (trimmedLength < QUESTION_MIN || trimmedLength > QUESTION_MAX) {
      setLengthError(trimmedLength);
      return;
    }
    setLengthError(null);
    onSend(text.trim());
    setText('');
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter gửi; Shift+Enter xuống dòng; đang gõ dấu tiếng Việt bằng bộ gõ (isComposing) thì Enter là chốt chữ, không gửi
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    send();
  };

  return (
    <Flex vertical gap={token.marginXXS}>
      <Flex gap={token.marginXS} align="end">
        <Input.TextArea
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            if (lengthError !== null) setLengthError(null);
          }}
          onKeyDown={onKeyDown}
          autoSize={{ minRows: 1, maxRows: MAX_ROWS }}
          placeholder={t('chat.placeholder')}
          aria-label={t('chat.questionLabel')}
          disabled={disabled}
          autoFocus={autoFocus}
          status={lengthError !== null ? 'error' : undefined}
          data-testid="chat-input"
        />
        <Button type="primary" icon={<SendOutlined />} disabled={disabled} onClick={send}>
          {t('chat.send')}
        </Button>
      </Flex>
      <Flex justify="space-between" gap={token.marginXS}>
        {lengthError !== null ? (
          <Typography.Text type="danger" data-testid="chat-length-error">
            <MessageText code="MSG-137" params={{ n: formatNumber(lengthError, currentLanguage()) }} />
          </Typography.Text>
        ) : (
          <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
            {t('chat.enterHint')}
          </Typography.Text>
        )}
        {remaining < COUNTER_THRESHOLD ? (
          <Typography.Text type={remaining < 0 ? 'danger' : 'secondary'} style={{ fontSize: token.fontSizeSM }} data-testid="chat-counter">
            {formatNumber(text.length, currentLanguage())}/{formatNumber(QUESTION_MAX, currentLanguage())}
          </Typography.Text>
        ) : null}
      </Flex>
    </Flex>
  );
}
