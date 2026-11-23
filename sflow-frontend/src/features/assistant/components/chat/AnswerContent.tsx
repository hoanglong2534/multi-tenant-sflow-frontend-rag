/**
 * Hiện nội dung câu trả lời của trợ lý với định dạng cơ bản — đoạn văn, chữ đậm `**…**`, danh sách (dòng bắt đầu `- `),
 * bảng (dòng `| … |`) — dựng thành phần React, không chèn HTML. Dấu `[n]` thành nút mở nguồn thứ n; mã đơn có trong danh
 * sách mã đơn của câu trả lời thành liên kết tới trang chi tiết đơn. Không có ảnh, không có liên kết ra ngoài.
 */
import { Button, Typography, theme } from 'antd';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { TransitionLink } from '@/components/motion/TransitionLink';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { pickHighlight } from '@/lib/knowledge/sourceFormat';
import type { KnowledgeSource } from '@/lib/knowledge/sourceTypes';

import type { TicketRef } from '../../types/chat';

/** Một khối nội dung: đoạn văn, danh sách hay bảng. */
type Block = { kind: 'paragraph'; lines: string[] } | { kind: 'list'; items: string[] } | { kind: 'table'; rows: string[][] };

/** Dòng ngăn cách tiêu đề bảng, dạng `| --- | --- |`. */
const TABLE_SEPARATOR = /^\|(\s*:?-+:?\s*\|)+$/;

/** Tách các ô của một dòng bảng `| a | b |`. */
function tableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((cell) => cell.trim());
}

/** Chia nội dung thành các khối theo dòng. */
function parseBlocks(content: string): Block[] {
  const blocks: Block[] = [];
  for (const rawLine of content.split('\n')) {
    const line = rawLine.trimEnd();
    const last = blocks[blocks.length - 1];
    if (line.trim() === '') {
      blocks.push({ kind: 'paragraph', lines: [] });
      continue;
    }
    if (line.startsWith('- ')) {
      if (last?.kind === 'list') last.items.push(line.slice(2));
      else blocks.push({ kind: 'list', items: [line.slice(2)] });
      continue;
    }
    if (line.startsWith('|')) {
      if (TABLE_SEPARATOR.test(line)) continue;
      if (last?.kind === 'table') last.rows.push(tableCells(line));
      else blocks.push({ kind: 'table', rows: [tableCells(line)] });
      continue;
    }
    if (last?.kind === 'paragraph') last.lines.push(line);
    else blocks.push({ kind: 'paragraph', lines: [line] });
  }
  return blocks.filter((block) => block.kind !== 'paragraph' || block.lines.length > 0);
}

/** Dấu trích dẫn `[n]`. */
const CITATION_MARK = /^\[(\d+)\]$/;

/** Ý ngắn hơn chừng này ký tự (ví dụ chỉ còn dấu chấm giữa hai dấu) thì lấy cả dòng làm ý được trích. */
const MIN_CLAIM_CHARS = 12;

/** Ý được trích của một dấu: phần chữ đứng trước dấu trong dòng; quá ngắn thì lấy cả dòng (bỏ các dấu `[n]`). */
function claimText(before: string, line: string): string {
  const claim = before.replace(/\*\*/g, '').trim();
  if (claim.length >= MIN_CLAIM_CHARS) return claim;
  return line.replace(/\[\d+\]/g, ' ').replace(/\*\*/g, '');
}

/** Escape ký tự đặc biệt của biểu thức chính quy trong mã đơn. */
function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Props của `AnswerContent`. */
interface AnswerContentProps {
  /** Nội dung câu trả lời. */
  content: string;
  /** Nguồn trích dẫn — dấu `[n]` trỏ tới `index` của nguồn. */
  sources: KnowledgeSource[];
  /** Mã đơn nhắc tới kèm khoá đơn. */
  ticketRefs: TicketRef[];
  /** Mở popup nguồn khi nhấp dấu trích dẫn. */
  onOpenSource: (source: KnowledgeSource) => void;
}

/** Nội dung câu trả lời có định dạng cơ bản. */
export function AnswerContent({ content, sources, ticketRefs, onOpenSource }: AnswerContentProps) {
  const { t } = useTranslation('i_assistant');
  const { token } = theme.useToken();
  const screenPath = useTenantScreenPath();
  const codePattern = ticketRefs.length > 0 ? ticketRefs.map((ref) => escapeRegExp(ref.ticketCode)).join('|') : null;
  const inlinePattern = new RegExp(`(\\*\\*[^*]+\\*\\*|\\[\\d+\\]${codePattern ? `|${codePattern}` : ''})`, 'g');

  /** Một mẩu chữ trong dòng: chữ đậm, dấu trích dẫn, mã đơn hay chữ thường. `claim` là ý đứng trước dấu trích dẫn. */
  const renderPiece = (piece: string, key: number, claim: string): ReactNode => {
    if (piece.startsWith('**') && piece.endsWith('**') && piece.length > 4) return <strong key={key}>{piece.slice(2, -2)}</strong>;
    const citation = CITATION_MARK.exec(piece);
    if (citation) {
      const source = sources.find((candidate) => candidate.index === Number(citation[1]));
      if (!source) return null;
      return (
        <Button
          key={key}
          type="link"
          size="small"
          style={{ padding: 0, height: 'auto' }}
          // Dấu [n] nằm trong câu chữ nên giữ cỡ chữ; trên điện thoại vùng chạm đủ lớn là các dòng nguồn dưới câu trả lời
          data-inline-ref=""
          aria-label={t('chat.citationLabel', { n: source.index, name: source.docName })}
          // Tô câu của đoạn trích khớp với ý cạnh dấu vừa bấm; không câu nào khớp thì giữ câu máy chủ đã chọn
          onClick={() => onOpenSource({ ...source, highlight: pickHighlight(source.excerpt, claim) ?? source.highlight })}
        >
          [{source.index}]
        </Button>
      );
    }
    const ticket = ticketRefs.find((ref) => ref.ticketCode === piece);
    if (ticket) {
      return (
        <TransitionLink key={key} to={screenPath('SCR-54', { ticketId: ticket.ticketId })} style={{ fontFamily: token.fontFamilyCode }}>
          {piece}
        </TransitionLink>
      );
    }
    return <span key={key}>{piece}</span>;
  };

  /** Một dòng chữ đã tách thành các mẩu; mỗi dấu trích dẫn biết ý đứng trước nó (cụm `[1][2]` dùng chung một ý). */
  const renderInline = (text: string): ReactNode[] => {
    const pieces = text.split(inlinePattern).filter((piece) => piece !== '');
    let before = '';
    let afterCitation = false;
    return pieces.map((piece, key) => {
      const isCitation = CITATION_MARK.test(piece);
      if (!isCitation && afterCitation) before = '';
      afterCitation = isCitation;
      if (!isCitation) before += piece;
      return renderPiece(piece, key, isCitation ? claimText(before, text) : '');
    });
  };

  return (
    <div data-testid="answer-content">
      {parseBlocks(content).map((block, blockIndex) => {
        if (block.kind === 'list') {
          return (
            <ul key={blockIndex} style={{ margin: `${token.marginXXS}px 0`, paddingInlineStart: token.paddingLG }}>
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>{renderInline(item)}</li>
              ))}
            </ul>
          );
        }
        if (block.kind === 'table') {
          const [header = [], ...rows] = block.rows;
          const cellStyle = { border: `1px solid ${token.colorBorderSecondary}`, padding: `${token.paddingXXS}px ${token.paddingXS}px`, textAlign: 'left' as const };
          return (
            <table key={blockIndex} style={{ borderCollapse: 'collapse', margin: `${token.marginXS}px 0`, fontSize: token.fontSizeSM }}>
              <thead>
                <tr>
                  {header.map((cell, cellIndex) => (
                    <th key={cellIndex} style={{ ...cellStyle, background: token.colorFillQuaternary }}>
                      {renderInline(cell)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, rowIndex) => (
                  <tr key={rowIndex}>
                    {row.map((cell, cellIndex) => (
                      <td key={cellIndex} style={cellStyle}>
                        {renderInline(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          );
        }
        return (
          <Typography.Paragraph key={blockIndex} style={{ margin: `${token.marginXXS}px 0` }}>
            {block.lines.map((line, lineIndex) => (
              <span key={lineIndex}>
                {lineIndex > 0 ? <br /> : null}
                {renderInline(line)}
              </span>
            ))}
          </Typography.Paragraph>
        );
      })}
    </div>
  );
}
