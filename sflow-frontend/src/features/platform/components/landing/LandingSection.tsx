/**
 * Khung chung của mỗi phần trên trang giới thiệu: nền toàn bề ngang, nội dung giới hạn bề rộng ở giữa, tiêu đề và câu mô tả
 * căn giữa. Mã neo để liên kết trên đầu trang cuộn tới (có chừa chỗ cho đầu trang dính).
 */
import type { ReactNode } from 'react';

/** Props của `LandingSection`. */
interface LandingSectionProps {
  /** Mã neo của phần; bỏ trống khi không có liên kết nào trỏ tới. */
  id?: string;
  /** Tiêu đề phần. */
  title?: ReactNode;
  /** Câu mô tả dưới tiêu đề. */
  subtitle?: ReactNode;
  /** Màu nền: `plain` nền trang, `tinted` nền trắng, `accent` nền nhạt màu chủ đạo. */
  tone?: 'plain' | 'tinted' | 'accent';
  /** Nội dung phần. */
  children: ReactNode;
}

/** Một phần của trang giới thiệu. */
export function LandingSection({ id, title, subtitle, tone = 'plain', children }: LandingSectionProps) {
  return (
    <section id={id} className={`sl-section sl-section-${tone}`}>
      <div className="sl-container">
        {title ? (
          <header className="sl-section-head">
            <h2>{title}</h2>
            {subtitle ? <p>{subtitle}</p> : null}
          </header>
        ) : null}
        {children}
      </div>
    </section>
  );
}
