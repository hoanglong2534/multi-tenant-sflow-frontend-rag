/**
 * Trang Hỏi đáp trợ lý ảo: cột phiên bên trái, khung hội thoại bên phải. Người dùng hỏi bằng câu tự nhiên; trợ lý trả lời
 * từ tài liệu nội bộ người hỏi được đọc (kèm dấu `[n]` mở được đoạn gốc) hoặc tra cứu đơn của chính người hỏi. Câu trả lời
 * chỉ hiện một lần khi máy chủ đã kiểm trích dẫn xong; trong lúc chờ có chỉ báo ba chấm và nút Dừng chờ. Hết lượt hỏi tháng,
 * nền tảng hết lượt chung trong ngày thì khoá ô nhập. Phiên đang mở nằm trên địa chỉ trang (`?session=`); phiên mới chỉ được
 * tạo khi gửi câu hỏi đầu tiên. Trên điện thoại cột phiên vào ngăn kéo, vùng hỏi đáp cao trọn màn để ô nhập luôn ở đáy.
 * Dữ liệu lấy qua hook ở chatQueries.ts.
 */
import { HistoryOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Drawer, Flex, Skeleton, Typography, theme } from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { MessageText } from '@/components/feedback/MessageText';
import { QueryStateView } from '@/components/feedback/QueryStateView';
import { SourceModal } from '@/components/knowledge/SourceModal';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { useCompactButtonSize, useViewport } from '@/hooks/useViewport';
import { isAppError, type AppError } from '@/lib/api/envelope';
import { currentLanguage } from '@/lib/i18n/i18n';
import { layoutSize } from '@/lib/theme/tokens';
import type { KnowledgeSource } from '@/lib/knowledge/sourceTypes';
import { formatDateTime } from '@/utils/format/dateTime';
import { formatNumber } from '@/utils/format/number';
import { parseId } from '@/utils/route/parseId';

import { refreshChat, useAskQuestion, useChatMessages, useChatSessions, useCreateSession, useRateMessage } from '../api/chatQueries';
import { useConfirmDeleteSession } from '../hooks/useConfirmDelete';
import { ChatThread, type PendingQuestion } from '../components/chat/ChatThread';
import { QuestionComposer } from '../components/chat/QuestionComposer';
import { SessionSidebar } from '../components/chat/SessionSidebar';
import type { ChatMessage, ChatQuota, ChatSessionRow } from '../types/chat';
import { toExchanges, type ChatExchange } from '../utils/chatThread';

/** Số phiên gần nhất ở cột trái. */
const RECENT_SESSIONS = 10;
/** Chờ bấy nhiêu mili giây mới hiện ba chấm — câu chào trả về gần như ngay, không nhấp nháy chỉ báo. */
const DOTS_DELAY_MS = 600;
/** Chờ quá bấy nhiêu mili giây thì thêm dòng "Đang tìm trong tài liệu nội bộ…". */
const SLOW_DELAY_MS = 5_000;
/** Bề rộng cột phiên, điểm ảnh. */
const SIDEBAR_WIDTH = 260;
/** Chiều cao vùng hỏi đáp: trọn màn hình trừ thanh trên, tiêu đề trang và lề. */
const CHAT_HEIGHT = 'calc(100vh - 220px)';
const CHAT_MIN_HEIGHT = 520;
/** Chiều cao tối thiểu vùng hỏi đáp trên điện thoại — máy màn thấp vẫn thấy vài tin nhắn phía trên ô nhập. */
const PHONE_CHAT_MIN_HEIGHT = 320;
/** Bề rộng ngăn kéo phiên trên điện thoại: chừa một dải bên phải để người dùng thấy vẫn đang ở trang hỏi đáp. */
const PHONE_SESSIONS_WIDTH = 'min(320px, 85vw)';
/** Cuộn lên cách đỉnh khung hội thoại dưới bấy nhiêu điểm ảnh thì tải lô tin nhắn cũ hơn. */
const LOAD_OLDER_THRESHOLD_PX = 40;
/** Bốn câu hỏi gợi ý ở màn chào của phiên mới. */
const SUGGESTION_KEYS = ['myTickets', 'myTasks', 'leaveDays', 'advance'] as const;

/** Câu hỏi đang gửi kèm mốc để nhận ra câu hỏi đó trong danh sách tin nhắn máy chủ trả về. */
interface PendingSend {
  /** Số thứ tự lần gửi — lần gửi đã dừng chờ thì kết quả về sau không đụng tới trạng thái trang. */
  token: number;
  /** Nội dung câu hỏi. */
  text: string;
  /** Phiên của câu hỏi; `null` trong lúc đang tạo phiên mới cho câu hỏi đầu tiên. */
  sessionId: number | null;
  /** Khoá tin nhắn lớn nhất trang đã biết lúc gửi — câu hỏi mới ghi có khoá lớn hơn. */
  afterMessageId: number;
}


/** `true` khi doanh nghiệp đã dùng hết lượt hỏi tháng (chỉ tính khi dùng khoá nền tảng). */
function isMonthlyLimitReached(quota: ChatQuota): boolean {
  return quota.keyMode === 'PLATFORM_KEY' && quota.limit !== null && quota.used >= quota.limit;
}

/** Câu hỏi chưa có câu trả lời đầu tiên ghi sau mốc — câu hỏi của lần gửi bị dịch vụ trả lời lỗi. */
function firstUnansweredAfter(exchanges: ChatExchange[], afterMessageId: number): number | null {
  const stranded = exchanges.find((exchange) => exchange.answer === null && exchange.question.id > afterMessageId);
  return stranded?.question.id ?? null;
}

/** Nhãn lượt hỏi đầu trang: "đã dùng/hạn mức", hoặc "Dùng khoá riêng". */
function QuotaLabel({ quota }: { quota: ChatQuota }) {
  const { t } = useTranslation('i_assistant');
  const language = currentLanguage();
  if (quota.keyMode === 'TENANT_KEY') return <Typography.Text data-testid="chat-quota">{t('chat.ownKey')}</Typography.Text>;
  const limit = quota.limit === null ? t('knowledge.unlimited') : formatNumber(quota.limit, language);
  return <Typography.Text data-testid="chat-quota">{t('chat.quota', { used: formatNumber(quota.used, language), limit })}</Typography.Text>;
}

/** Dải báo phía trên ô nhập: hết lượt tháng, hết lượt chung trong ngày, kho rỗng, tài liệu đang xử lý. */
function ComposerBanners({ quota, blockedError }: { quota: ChatQuota | undefined; blockedError: AppError | null }) {
  const { t } = useTranslation('i_assistant');
  const { token } = theme.useToken();
  if (!quota) return null;
  const monthlyReached = isMonthlyLimitReached(quota);
  const showBlocked = blockedError !== null && !monthlyReached && !quota.dailyLimitReached && blockedError.code !== null;
  return (
    <Flex vertical gap={token.marginXS}>
      {monthlyReached ? (
        <Alert type="error" showIcon data-testid="chat-monthly-limit" message={<MessageText code="MSG-44" params={{ tenGoi: quota.packageName, hanMuc: formatNumber(quota.limit ?? 0, currentLanguage()) }} />} />
      ) : null}
      {quota.dailyLimitReached ? (
        <Alert type="warning" showIcon data-testid="chat-daily-limit" message={<MessageText code="MSG-122" params={{ gioDatLai: formatDateTime(quota.dailyResetAt ?? '') }} />} />
      ) : null}
      {showBlocked && blockedError?.code ? <Alert type="error" showIcon message={<MessageText code={blockedError.code} params={blockedError.params} serverMessage={blockedError.serverMessage} reference={blockedError.reference} />} /> : null}
      {quota.usableDocuments === 0 ? <Alert type="info" showIcon message={t('chat.emptyKnowledge')} data-testid="chat-empty-knowledge" /> : null}
      {quota.processingDocuments > 0 ? (
        <Alert type="warning" showIcon banner data-testid="chat-processing" message={<MessageText code="MSG-125" params={{ n: quota.processingDocuments }} />} />
      ) : null}
    </Flex>
  );
}

/** Màn chào của phiên mới: lời giới thiệu và bốn câu hỏi gợi ý bấm được. */
function WelcomeView({ disabled, onAsk }: { disabled: boolean; onAsk: (question: string) => void }) {
  const { t } = useTranslation('i_assistant');
  const { token } = theme.useToken();
  return (
    <Flex vertical align="center" gap={token.margin} style={{ padding: token.paddingLG, textAlign: 'center' }} data-testid="chat-welcome">
      <Typography.Title level={4} style={{ margin: 0 }}>
        {t('chat.welcomeTitle')}
      </Typography.Title>
      <Typography.Text type="secondary">{t('chat.welcome')}</Typography.Text>
      <Flex wrap justify="center" gap={token.marginXS}>
        {SUGGESTION_KEYS.map((key) => (
          <Button key={key} disabled={disabled} onClick={() => onAsk(t(`chat.suggestion.${key}`))}>
            {t(`chat.suggestion.${key}`)}
          </Button>
        ))}
      </Flex>
    </Flex>
  );
}

/** Trang Hỏi đáp trợ lý ảo. */
export function AssistantChatPage() {
  const { t } = useTranslation('i_assistant');
  const { token } = theme.useToken();
  const { isPhone } = useViewport();
  const buttonSize = useCompactButtonSize();
  const [searchParams, setSearchParams] = useSearchParams();
  const sessionId = parseId(searchParams.get('session'));
  const sessions = useChatSessions({ page: 0, size: RECENT_SESSIONS });
  const messages = useChatMessages(sessionId);
  const ask = useAskQuestion();
  const createSession = useCreateSession();
  const rate = useRateMessage();
  const deleteSessionFlow = useConfirmDeleteSession();

  const [pending, setPending] = useState<PendingSend | null>(null);
  const [pendingView, setPendingView] = useState<PendingQuestion | null>(null);
  const [failure, setFailure] = useState<{ sessionId: number; afterMessageId: number } | null>(null);
  const [blockedError, setBlockedError] = useState<AppError | null>(null);
  const [sendError, setSendError] = useState<AppError | null>(null);
  const [openedSource, setOpenedSource] = useState<KnowledgeSource | null>(null);
  const [sessionsOpen, setSessionsOpen] = useState(false);
  const sendCounter = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  const quota = sessions.data?.quota;
  const loaded = useMemo(() => (messages.data?.pages ?? []).flatMap((page) => page.items), [messages.data]);
  const maxKnownId = loaded.reduce((max, message) => Math.max(max, message.id), 0);
  const quotaLocked = quota ? isMonthlyLimitReached(quota) || quota.dailyLimitReached : false;
  const sendLocked = pending !== null || quotaLocked;
  const pendingHere = pending !== null && pending.sessionId === sessionId;

  // Trong lúc chờ, câu hỏi đã được máy chủ ghi có thể xuất hiện trong danh sách (khi danh sách tự làm mới) — ẩn nó để không
  // hiện hai lần cùng câu hỏi đang chờ
  const exchanges = toExchanges(loaded).filter((exchange) => !(pendingHere && exchange.answer === null && exchange.question.id > (pending?.afterMessageId ?? 0)));
  const failedQuestionId = failure && failure.sessionId === sessionId ? firstUnansweredAfter(exchanges, failure.afterMessageId) : null;
  const lastQuestionId = exchanges[exchanges.length - 1]?.question.id ?? 0;

  // Chỉ báo ba chấm hiện sau một nhịp ngắn, dòng "đang tìm…" sau 5 giây
  useEffect(() => {
    if (!pending) {
      setPendingView(null);
      return;
    }
    setPendingView({ text: pending.text, showDots: false, slow: false });
    const dots = window.setTimeout(() => setPendingView((view) => (view ? { ...view, showDots: true } : view)), DOTS_DELAY_MS);
    const slow = window.setTimeout(() => setPendingView((view) => (view ? { ...view, slow: true } : view)), SLOW_DELAY_MS);
    return () => {
      window.clearTimeout(dots);
      window.clearTimeout(slow);
    };
  }, [pending]);

  // Có câu hỏi mới hoặc đang chờ thì cuộn xuống cuối khung hội thoại (tải tin cũ hơn thì không cuộn)
  useEffect(() => {
    const box = scrollRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [lastQuestionId, pendingHere, sessionId]);

  const openSession = (id: number | null) => {
    setSessionsOpen(false);
    setFailure(null);
    setSendError(null);
    setSearchParams(id === null ? {} : { session: String(id) });
  };

  /**
   * Tạo phiên cho câu hỏi đầu tiên rồi mở phiên đó; trả `null` khi không tạo được — lỗi đã hiện qua bộ xử lý chung, chỉ
   * cần mở khoá ô nhập.
   */
  const startSession = async (current: PendingSend): Promise<number | null> => {
    try {
      const created = await createSession.mutateAsync();
      setSearchParams({ session: String(created.id) }, { replace: true });
      if (sendCounter.current === current.token) setPending({ ...current, sessionId: created.id });
      return created.id;
    } catch {
      // Lỗi tạo phiên đã được bộ xử lý chung báo cho người dùng — ở đây chỉ trả ô nhập về trạng thái gửi được
      if (sendCounter.current === current.token) setPending(null);
      return null;
    }
  };

  /** Gửi một câu hỏi; phiên mới thì tạo phiên trước. */
  const send = async (question: string, retryOf: ChatMessage | null = null) => {
    if (sendLocked) return;
    setFailure(null);
    setBlockedError(null);
    setSendError(null);
    // Khoá ô nhập ngay từ đầu, cả lúc còn đang tạo phiên mới: khoá sau khi tạo phiên xong thì bấm đúp câu gợi ý trong lúc
    // chờ gửi hai lần cùng một câu hỏi vào cùng một phiên
    sendCounter.current += 1;
    const current: PendingSend = { token: sendCounter.current, text: question, sessionId, afterMessageId: maxKnownId };
    setPending(current);
    const targetSession = sessionId ?? (await startSession(current));
    if (targetSession === null) return;
    try {
      await ask.mutateAsync({ sessionId: targetSession, input: { question, retryOfMessageId: retryOf?.id } });
    } catch (error) {
      // Lần gửi đã bị dừng chờ thì bỏ qua kết quả — câu hỏi đã hiện "chưa hoàn tất" và có nút Gửi lại
      if (sendCounter.current !== current.token || !isAppError(error)) return;
      if (error.status === 503) setFailure({ sessionId: targetSession, afterMessageId: current.afterMessageId });
      else if (error.status === 429) setBlockedError(error);
      else setSendError(error);
    } finally {
      if (sendCounter.current === current.token) setPending(null);
    }
  };

  const stopWaiting = () => {
    // Đổi số thứ tự để kết quả về sau của lần gửi này không đụng tới trang; máy chủ vẫn lưu câu trả lời nếu nó về
    sendCounter.current += 1;
    setPending(null);
    void refreshChat();
  };

  const confirmDelete = (session: ChatSessionRow) =>
    deleteSessionFlow.confirmDelete(session, () => {
      if (session.id === sessionId) openSession(null);
    });

  const loadOlderOnScroll = () => {
    const box = scrollRef.current;
    const nearTop = box !== null && box.scrollTop < LOAD_OLDER_THRESHOLD_PX;
    if (nearTop && messages.hasNextPage && !messages.isFetchingNextPage) void messages.fetchNextPage();
  };

  const showWelcome = !pendingHere && (sessionId === null || (messages.isSuccess && exchanges.length === 0));

  const sidebar = (
    <SessionSidebar
      sessions={sessions.data?.items}
      activeId={sessionId}
      onOpen={openSession}
      onNew={() => openSession(null)}
      onDelete={confirmDelete}
      hideHeading={isPhone}
    />
  );

  const headerExtra = (
    <Flex align="center" wrap gap={token.marginSM}>
      {quota ? <QuotaLabel quota={quota} /> : null}
      {isPhone ? (
        <Button icon={<HistoryOutlined />} onClick={() => setSessionsOpen(true)} data-testid="open-sessions">
          {t('chat.sessions')}
        </Button>
      ) : null}
    </Flex>
  );

  const chatArea = (
    <Flex
      gap={token.margin}
      align="stretch"
      style={isPhone ? { flex: 1, minHeight: PHONE_CHAT_MIN_HEIGHT } : { height: CHAT_HEIGHT, minHeight: CHAT_MIN_HEIGHT }}
    >
      {isPhone ? null : (
        <Card variant="outlined" style={{ width: SIDEBAR_WIDTH, flexShrink: 0 }} styles={{ body: { height: '100%', padding: token.paddingSM } }}>
          {sidebar}
        </Card>
      )}
      <Card variant="outlined" style={{ flex: 1, minWidth: 0 }} styles={{ body: { height: '100%', display: 'flex', flexDirection: 'column', gap: token.marginSM, padding: token.paddingSM } }}>
        <div ref={scrollRef} onScroll={loadOlderOnScroll} style={{ flex: 1, overflowY: 'auto', paddingInline: token.paddingXS }} data-testid="chat-scroll">
          <QueryStateView isLoading={false} error={sessionId !== null ? messages.error : null} onRetry={() => void messages.refetch()}>
            {messages.hasNextPage ? (
              <Flex justify="center" style={{ marginBottom: token.marginSM }}>
                <Button size={buttonSize} loading={messages.isFetchingNextPage} onClick={() => void messages.fetchNextPage()}>
                  {t('chat.loadOlder')}
                </Button>
              </Flex>
            ) : null}
            {sessionId !== null && messages.isLoading ? <Skeleton active paragraph={{ rows: 4 }} /> : null}
            {showWelcome ? <WelcomeView disabled={sendLocked} onAsk={(question) => void send(question)} /> : null}
            <ChatThread
              exchanges={exchanges}
              failedQuestionId={failedQuestionId}
              pending={pendingHere ? pendingView : null}
              sendLocked={sendLocked}
              onStop={stopWaiting}
              onResend={(question) => void send(question.content, question)}
              onRate={(answer, rating) => rate.mutate({ messageId: answer.id, rating })}
              onOpenSource={setOpenedSource}
            />
          </QueryStateView>
        </div>
        {sendError?.code ? <Alert type="error" showIcon closable onClose={() => setSendError(null)} message={<MessageText code={sendError.code} params={sendError.params} serverMessage={sendError.serverMessage} reference={sendError.reference} />} /> : null}
        <ComposerBanners quota={quota} blockedError={blockedError} />
        {/* Trên điện thoại không tự đặt con trỏ: bàn phím ảo bật lên ngay sẽ che nửa màn khi người dùng chỉ muốn đọc phiên cũ */}
        <QuestionComposer disabled={sendLocked} onSend={(question) => void send(question)} autoFocus={!isPhone} />
      </Card>
    </Flex>
  );

  const content = (
    <>
      <PageHeader title={t('common:screens.SCR-64')} extra={headerExtra} />
      {chatArea}
      <SourceModal source={openedSource} snapshot onClose={() => setOpenedSource(null)} />
    </>
  );

  if (!isPhone) return <PageContainer>{content}</PageContainer>;
  // Trên điện thoại trang cao đúng phần màn dưới thanh trên (đơn vị dvh trừ cả thanh địa chỉ của trình duyệt), vùng hỏi
  // đáp giãn hết phần còn lại — ô nhập luôn nằm ở đáy màn mà không phải cuộn cả trang
  return (
    <div
      data-testid="chat-phone-page"
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: `calc(100dvh - ${layoutSize.headerHeight + token.lineWidth}px)`,
        padding: `${token.padding}px ${token.padding}px calc(${token.padding}px + env(safe-area-inset-bottom))`,
      }}
    >
      {content}
      <Drawer
        placement="left"
        width={PHONE_SESSIONS_WIDTH}
        title={t('chat.sessions')}
        open={sessionsOpen}
        onClose={() => setSessionsOpen(false)}
        styles={{ body: { padding: token.paddingSM } }}
      >
        {sidebar}
      </Drawer>
    </div>
  );
}
