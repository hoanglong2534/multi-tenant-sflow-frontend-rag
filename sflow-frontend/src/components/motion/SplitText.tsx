/**
 * Hiệu ứng tiêu đề tách từ: mỗi từ trượt lên từ sau một mặt nạ, lần lượt từ trái sang phải. Viết bằng CSS thuần
 * (lớp ở lib/motion/motion.css), không dùng thư viện Motion — màn đăng nhập dùng nó mà phải nhẹ.
 * Đặt BÊN TRONG thẻ tiêu đề có sẵn; chữ của tiêu đề giữ nguyên (các từ là span nội dòng, dấu cách giữ nguyên) nên
 * trình đọc màn hình và kiểm thử vẫn đọc được đủ câu.
 */
import { useEffect, useState, type CSSProperties } from 'react';

/** Các khoá đã chạy hiệu ứng trong lần tải trang này — khoá nào có ở đây thì lần gắn sau hiện tĩnh. */
const playedKeys = new Set<string>();

/** Tham số của tiêu đề tách từ. */
interface SplitTextProps {
  /** Câu cần hiện. */
  text: string;
  /**
   * Có thì hiệu ứng chỉ chạy lần đầu trong một lần tải trang (ví dụ khẩu hiệu dùng chung cho mọi màn trước đăng nhập —
   * đi từ đăng nhập sang quên mật khẩu không chạy lại). Bỏ trống thì chạy mỗi lần gắn.
   */
  playOnceKey?: string;
}

/** Tách câu thành các từ và khoảng trắng, giữ nguyên khoảng trắng để chữ ghép lại đúng câu cũ. */
function splitWords(text: string): string[] {
  return text.split(/(\s+)/).filter((part) => part.length > 0);
}

/** Chữ của một tiêu đề, mỗi từ trượt lên từ mặt nạ khi gắn. */
export function SplitText({ text, playOnceKey }: SplitTextProps) {
  // Quyết một lần lúc gắn có chạy hay không; chạy xong thì gỡ lớp, để hoạt cảnh không chạy lại khi vẽ lại
  const [playing, setPlaying] = useState(() => playOnceKey === undefined || !playedKeys.has(playOnceKey));

  useEffect(() => {
    if (playOnceKey !== undefined) playedKeys.add(playOnceKey);
  }, [playOnceKey]);

  const parts = splitWords(text);
  const wordCount = parts.filter((part) => part.trim().length > 0).length;
  let wordIndex = 0;

  return (
    <>
      {parts.map((part, partIndex) => {
        if (part.trim().length === 0) return part;
        const style = { '--sflow-split-index': wordIndex } as CSSProperties;
        wordIndex += 1;
        const isLast = wordIndex === wordCount;
        return (
          <span key={partIndex} className="sflow-split-mask">
            <span
              className={playing ? 'sflow-split-word sflow-split-play' : 'sflow-split-word'}
              style={style}
              onAnimationEnd={isLast && playing ? () => setPlaying(false) : undefined}
            >
              {part}
            </span>
          </span>
        );
      })}
    </>
  );
}
