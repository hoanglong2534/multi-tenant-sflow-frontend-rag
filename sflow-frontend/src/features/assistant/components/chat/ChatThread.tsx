/**
 * Khung hội thoại của một phiên: từng lượt hỏi đáp (câu hỏi bên phải, câu trả lời bên trái kèm danh sách nguồn, hàm tra cứu
 * đã dùng, nút đánh giá), câu hỏi chưa có câu trả lời kèm nút Gửi lại, và câu hỏi đang chờ với chỉ báo "đang soạn" cùng nút
 * Dừng chờ. Mọi thao tác báo lên trang qua hàm gọi lại — thành phần này không gọi máy chủ.
 * Lượt mới hiện dần và trồi lên; câu hỏi đang chờ mờ đi khi câu trả lời về (danh sách tự sắp xếp, không trượt).
 */
import { DislikeOutlined, LikeOutlined, PaperClipOutlined, ToolOutlined } from '@ant-design/icons';
import { Button, Flex, Tooltip, Typography, theme } from 'antd';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { AnimatedList } from '@/components/motion/AnimatedList';
import { useCompactButtonSize, useViewport } from '@/hooks/useViewport';
import { formatSourceLocation } from '@/lib/knowledge/sourceFormat';
import { layoutSize } from '@/lib/theme/tokens';
import type { KnowledgeSource } from '@/lib/knowledge/sourceTypes';
import type { MessageRating } from '@/types/enums';
import { formatDateTime } from '@/utils/format/dateTime';

import type { ChatMessage } from '../../types/chat';
import { canRate, type ChatExchange } from '../../utils/chatThread';

import { AnswerContent } from './AnswerContent';

/** Bề rộng tối đa một bóng tin nhắn so với khung, phần trăm. */
const BUBBLE_MAX_WIDTH = '80%';

/** Câu hỏi đang gửi, chưa có kết quả. */
export interface PendingQuestion {
  /** Nội dung câu hỏi. */
  text: string;
  /** `true` khi đã chờ đủ lâu để hiện chỉ báo ba chấm. */
  showDots: boolean;
  /** `true` khi đã chờ quá 5 giây — thêm dòng "Đang tìm trong tài liệu nội bộ…". */
  slow: boolean;
}

/** Props của `ChatThread`. */
interface ChatThreadProps {
  /** Các lượt hỏi đáp đã lưu. */
  exchanges: ChatExchange[];
  /** Câu hỏi bị lỗi dịch vụ ở lần gửi gần nhất — hiện câu "trợ lý không trả lời được" thay câu "chưa hoàn tất". */
  failedQuestionId: number | null;
  /** Câu hỏi đang chờ; `null` khi không chờ. */
  pending: PendingQuestion | null;
  /** `true` khi tạm không gửi được (đang chờ, hết lượt) — khoá nút Gửi lại. */
  sendLocked: boolean;
  /** Ngừng chờ câu trả lời. */
  onStop: () => void;
  /** Gửi lại một câu hỏi chưa có câu trả lời. */
  onResend: (question: ChatMessage) => void;
  /** Đánh giá câu trả lời; `null` để bỏ. */
  onRate: (answer: ChatMessage, rating: MessageRating | null) => void;
  /** Mở popup nguồn. */
  onOpenSource: (source: KnowledgeSource) => void;
}

/** Bóng câu hỏi của người dùng, căn phải. */
function QuestionBubble({ text, time }: { text: string; time: string | null }) {
  const { token } = theme.useToken();
  return (
    <Flex vertical align="end" gap={token.marginXXS}>
      <div
        data-testid="chat-question"
        style={{
          maxWidth: BUBBLE_MAX_WIDTH,
          padding: `${token.paddingXS}px ${token.paddingSM}px`,
          background: token.colorPrimaryBg,
          borderRadius: token.borderRadiusLG,
          whiteSpace: 'pre-wrap',
          overflowWrap: 'anywhere',
        }}
      >
        {text}
      </div>
      {time ? (
        <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
          {formatDateTime(time)}
        </Typography.Text>
      ) : null}
    </Flex>
  );
}

/** Chữ của một dòng nguồn: "[1] Tên tài liệu › vị trí"; đoạn không có mục lẫn trang thì chỉ "[1] Tên tài liệu". */
function sourceLineText(t: TFunction, source: KnowledgeSource): string {
  const location = formatSourceLocation(t, source);
  if (!location) return t('chat.sourceLineNoLocation', { n: source.index, name: source.docName });
  return t('chat.sourceLine', { n: source.index, name: source.docName, location });
}

/** Danh sách nguồn dưới câu trả lời: số thứ tự, tên tài liệu, vị trí — nhấp để mở popup nguồn. */
function SourceList({ sources, onOpenSource }: { sources: KnowledgeSource[]; onOpenSource: (source: KnowledgeSource) => void }) {
  const { t } = useTranslation('i_assistant');
  const { token } = theme.useToken();
  const { isPhone } = useViewport();
  return (
    <Flex vertical gap={token.marginXXS} data-testid="answer-sources">
      {sources.map((source) => (
        <Button
          key={source.index}
          type="link"
          size="small"
          icon={<PaperClipOutlined />}
          onClick={() => onOpenSource(source)}
          style={{ padding: 0, height: 'auto', minHeight: isPhone ? layoutSize.touchTargetSize : undefined, justifyContent: 'flex-start', whiteSpace: 'normal', textAlign: 'left' }}
        >
          {sourceLineText(t, source)}
        </Button>
      ))}
    </Flex>
  );
}

/** Cặp nút đánh giá; bấm lại nút đang chọn để bỏ đánh giá. */
function RatingButtons({ answer, onRate }: { answer: ChatMessage; onRate: ChatThreadProps['onRate'] }) {
  const { t } = useTranslation('i_assistant');
  const buttonSize = useCompactButtonSize();
  const toggle = (rating: MessageRating) => onRate(answer, answer.rating === rating ? null : rating);
  return (
    <Flex gap={4} justify="end">
      <Tooltip title={t('chat.helpful')}>
        <Button
          size={buttonSize}
          type={answer.rating === 'HELPFUL' ? 'primary' : 'text'}
          icon={<LikeOutlined />}
          aria-label={t('chat.helpful')}
          aria-pressed={answer.rating === 'HELPFUL'}
          onClick={() => toggle('HELPFUL')}
        />
      </Tooltip>
      <Tooltip title={t('chat.notHelpful')}>
        <Button
          size={buttonSize}
          type={answer.rating === 'NOT_HELPFUL' ? 'primary' : 'text'}
          icon={<DislikeOutlined />}
          aria-label={t('chat.notHelpful')}
          aria-pressed={answer.rating === 'NOT_HELPFUL'}
          onClick={() => toggle('NOT_HELPFUL')}
        />
      </Tooltip>
    </Flex>
  );
}

/** Bóng câu trả lời của trợ lý, căn trái. */
function AnswerBubble({ answer, onRate, onOpenSource }: { answer: ChatMessage } & Pick<ChatThreadProps, 'onRate' | 'onOpenSource'>) {
  const { t } = useTranslation('i_assistant');
  const { token } = theme.useToken();
  return (
    <Flex
      vertical
      gap={token.marginXS}
      data-testid="chat-answer"
      data-kind={answer.answerKind ?? ''}
      style={{ maxWidth: BUBBLE_MAX_WIDTH, padding: `${token.paddingXS}px ${token.paddingSM}px`, background: token.colorFillQuaternary, borderRadius: token.borderRadiusLG }}
    >
      {answer.messageCode ? (
        <Flex vertical gap={token.marginXXS}>
          <MessageText code={answer.messageCode} />
          {answer.messageCode === 'MSG-123' ? <Typography.Text type="secondary">{t('chat.noGroundHint')}</Typography.Text> : null}
        </Flex>
      ) : (
        <AnswerContent content={answer.content} sources={answer.sources} ticketRefs={answer.ticketRefs} onOpenSource={onOpenSource} />
      )}
      {answer.sources.length > 0 ? <SourceList sources={answer.sources} onOpenSource={onOpenSource} /> : null}
      {answer.functionCalled ? (
        <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }} data-testid="answer-function">
          <ToolOutlined /> {t('chat.functionUsed', { name: t(`chat.function.${answer.functionCalled}`) })}
        </Typography.Text>
      ) : null}
      {canRate(answer) ? <RatingButtons answer={answer} onRate={onRate} /> : null}
    </Flex>
  );
}

/** Dòng báo dưới câu hỏi chưa có câu trả lời, kèm nút gửi lại. */
function UnansweredNotice({ failed, disabled, onResend }: { failed: boolean; disabled: boolean; onResend: () => void }) {
  const { t } = useTranslation('i_assistant');
  const { token } = theme.useToken();
  const buttonSize = useCompactButtonSize();
  return (
    <Flex vertical align="start" gap={token.marginXXS} data-testid="chat-unanswered" data-failed={failed}>
      <Typography.Text type={failed ? 'danger' : 'warning'}>
        <MessageText code={failed ? 'MSG-57' : 'MSG-126'} />
      </Typography.Text>
      <Button size={buttonSize} disabled={disabled} onClick={onResend}>
        {failed ? t('chat.retry') : t('chat.resend')}
      </Button>
    </Flex>
  );
}

/** Chỉ báo "đang soạn câu trả lời" kèm nút Dừng chờ. */
function TypingIndicator({ pending, onStop }: { pending: PendingQuestion; onStop: () => void }) {
  const { t } = useTranslation('i_assistant');
  const { token } = theme.useToken();
  const buttonSize = useCompactButtonSize();
  return (
    <Flex vertical align="start" gap={token.marginXXS} data-testid="chat-typing" aria-live="polite">
      <Flex align="center" gap={token.marginSM} style={{ padding: `${token.paddingXS}px ${token.paddingSM}px`, background: token.colorFillQuaternary, borderRadius: token.borderRadiusLG }}>
        {pending.showDots ? (
          <span aria-label={t('chat.composing')} role="img" style={{ color: token.colorTextSecondary }}>
            <span className="sflow-typing-dot" />
            <span className="sflow-typing-dot" />
            <span className="sflow-typing-dot" />
          </span>
        ) : null}
        <Button size={buttonSize} onClick={onStop}>
          {t('chat.stopWaiting')}
        </Button>
      </Flex>
      {pending.slow ? <Typography.Text type="secondary">{t('chat.searching')}</Typography.Text> : null}
    </Flex>
  );
}

/** Một mục của khung hội thoại: lượt hỏi đáp đã lưu, hoặc câu hỏi đang chờ. */
type ThreadItem = { kind: 'exchange'; exchange: ChatExchange } | { kind: 'pending'; pending: PendingQuestion };

/** Khoá của mục đang chờ — chỉ có tối đa một câu hỏi đang chờ. */
const PENDING_KEY = 'pending';

/** Khung hội thoại của một phiên. */
export function ChatThread({ exchanges, failedQuestionId, pending, sendLocked, onStop, onResend, onRate, onOpenSource }: ChatThreadProps) {
  const { token } = theme.useToken();
  const items: ThreadItem[] = exchanges.map((exchange) => ({ kind: 'exchange', exchange }));
  if (pending) items.push({ kind: 'pending', pending });

  const renderItem = (item: ThreadItem) => {
    if (item.kind === 'pending') {
      return (
        <Flex vertical gap={token.marginXS}>
          <QuestionBubble text={item.pending.text} time={null} />
          <TypingIndicator pending={item.pending} onStop={onStop} />
        </Flex>
      );
    }
    const { question, answer } = item.exchange;
    return (
      <Flex vertical gap={token.marginXS} data-testid="chat-exchange">
        <QuestionBubble text={question.content} time={question.createdAt} />
        {answer ? (
          <AnswerBubble answer={answer} onRate={onRate} onOpenSource={onOpenSource} />
        ) : (
          <UnansweredNotice failed={question.id === failedQuestionId} disabled={sendLocked} onResend={() => onResend(question)} />
        )}
      </Flex>
    );
  };

  return (
    <AnimatedList
      items={items}
      getKey={(item) => (item.kind === 'pending' ? PENDING_KEY : item.exchange.question.id)}
      renderItem={renderItem}
      layout={false}
      style={{ display: 'flex', flexDirection: 'column', gap: token.margin }}
    />
  );
}
