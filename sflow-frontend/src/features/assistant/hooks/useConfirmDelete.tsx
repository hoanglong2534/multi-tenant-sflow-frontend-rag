/**
 * Hai luồng xoá có hộp xác nhận dùng ở nhiều trang trợ lý: xoá một phiên trò chuyện (trang hỏi đáp, trang lịch sử) và xoá
 * một tài liệu tri thức (bảng kho tri thức, trang chi tiết tài liệu). Xoá xong báo "Đã xoá …".
 */
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { notifier } from '@/components/feedback/notifier';
import { useConfirmDanger } from '@/components/modal/useConfirmDanger';
import { currentLanguage } from '@/lib/i18n/i18n';
import { formatNumber } from '@/utils/format/number';

import { useDeleteSession } from '../api/chatQueries';
import { useDeleteDocument } from '../api/knowledgeQueries';
import type { ChatSessionRow } from '../types/chat';
import type { KnowledgeRow } from '../types/knowledge';

/** Hàm mở hộp xác nhận xoá kèm trạng thái đang xoá. */
interface DeleteFlow<T> {
  /** Mở hộp xác nhận; `afterDelete` chạy sau khi xoá xong và đã báo. */
  confirmDelete: (target: T, afterDelete?: () => void) => void;
  /** `true` khi đang gửi lệnh xoá — để nút thao tác hiện vòng quay. */
  isPending: boolean;
}

/** Xoá một phiên trò chuyện sau khi người dùng xác nhận. */
export function useConfirmDeleteSession(): DeleteFlow<ChatSessionRow> {
  const { t } = useTranslation('i_assistant');
  const confirmDanger = useConfirmDanger();
  const deleteSession = useDeleteSession();
  const confirmDelete = (session: ChatSessionRow, afterDelete?: () => void) => {
    const name = session.title ?? t('chat.untitled');
    confirmDanger({
      title: t('chat.deleteTitle'),
      content: t('chat.deleteConfirm', { name }),
      onOk: async () => {
        await deleteSession.mutateAsync(session.id);
        notifier.showDeleted(t('chat.sessionObject', { name }));
        afterDelete?.();
      },
    });
  };
  return { confirmDelete, isPending: deleteSession.isPending };
}

/** Phần thông tin tài liệu cần để hỏi xác nhận xoá. */
type DeletableDocument = Pick<KnowledgeRow, 'id' | 'docName' | 'chunkCount'>;

/** Xoá một tài liệu tri thức sau khi người dùng xác nhận — hộp nêu số đoạn sẽ mất khỏi kho. */
export function useConfirmDeleteDocument(): DeleteFlow<DeletableDocument> {
  const { t } = useTranslation('i_assistant');
  const confirmDanger = useConfirmDanger();
  const remove = useDeleteDocument();
  const confirmDelete = (document: DeletableDocument, afterDelete?: () => void) => {
    const chunkText = formatNumber(document.chunkCount ?? 0, currentLanguage());
    confirmDanger({
      title: t('knowledge.deleteTitle'),
      content: <MessageText code="MSG-130" params={{ tenTaiLieu: document.docName, soDoan: chunkText }} />,
      onOk: async () => {
        await remove.mutateAsync(document.id);
        notifier.showDeleted(t('knowledge.deletedName', { name: document.docName }));
        afterDelete?.();
      },
    });
  };
  return { confirmDelete, isPending: remove.isPending };
}
