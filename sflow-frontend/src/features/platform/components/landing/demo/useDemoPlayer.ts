/**
 * Bộ điều khiển phần demo trên trang giới thiệu. `useDemoPlayer` giữ cảnh đang mở, biết phần demo có đang hiện trên màn
 * không, tự sang cảnh kế khi một cảnh chạy xong; `useSceneTimeline` đếm các nhịp kịch bản của từng cảnh.
 * Giảm chuyển động thì không tự chạy, không tự chuyển cảnh — cảnh hiện ngay trạng thái cuối, người xem tự bấm từng bước.
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

import { useReducedMotion } from '@/lib/motion';

import { DEMO_AUTO_ADVANCE_MS, DEMO_TABS, DEMO_VISIBLE_RATIO, type DemoTab } from './demoData';

/** Trạng thái và thao tác của phần demo. */
export interface DemoPlayer {
  /** Cảnh đang mở. */
  tab: DemoTab;
  /** `true` = phần demo đang trên màn, thẻ trình duyệt đang mở và người xem không bật giảm chuyển động — kịch bản được chạy. */
  playing: boolean;
  /** `true` = người xem đã bật giảm chuyển động. */
  reduced: boolean;
  /** `true` = còn tự sang cảnh kế khi cảnh hiện tại chạy xong. */
  autoAdvance: boolean;
  /** `true` = người xem đã bấm vào bên trong cảnh — kịch bản của cảnh dừng, người xem tự thao tác. */
  sceneTouched: boolean;
  /** Đổi mỗi lần chạy lại demo — dùng làm `key` để dựng lại cảnh từ đầu. */
  runId: number;
  /** Người xem chọn một cảnh: mở cảnh đó và thôi tự chuyển. */
  selectTab: (tab: DemoTab) => void;
  /** Người xem bấm vào bên trong cảnh. */
  touchScene: () => void;
  /** Cảnh báo đã chạy xong kịch bản. */
  sceneDone: () => void;
  /** Chạy lại demo: về cảnh đang mở từ đầu và bật lại tự chuyển. */
  replay: () => void;
}

/** Cảnh kế tiếp; cảnh cuối thì `null` (không quay vòng — người xem đã xem đủ). */
function nextTab(tab: DemoTab): DemoTab | null {
  const index = DEMO_TABS.indexOf(tab);
  return index < DEMO_TABS.length - 1 ? DEMO_TABS[index + 1] : null;
}

/** Theo dõi phần tử có đang lộ ra trên màn ít nhất `ratio` không. */
function useInView(ref: RefObject<HTMLElement>, ratio: number): boolean {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === 'undefined') {
      // Trình duyệt quá cũ không có IntersectionObserver: coi như luôn hiện để demo vẫn chạy
      setInView(true);
      return undefined;
    }
    const observer = new IntersectionObserver(([entry]) => setInView(entry.intersectionRatio >= ratio), { threshold: [0, ratio, 1] });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, ratio]);
  return inView;
}

/** `true` khi thẻ trình duyệt đang được xem (không bị ẩn sau thẻ khác). */
function usePageVisible(): boolean {
  const [visible, setVisible] = useState(() => document.visibilityState !== 'hidden');
  useEffect(() => {
    const onChange = () => setVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);
  return visible;
}

/**
 * Điều khiển phần demo.
 * @param sectionRef phần tử bọc phần demo — dùng để biết demo có đang trên màn không.
 * @param tab cảnh đang mở (trang giữ, để thẻ tính năng bên ngoài mở được đúng cảnh).
 * @param setTab đổi cảnh đang mở.
 */
export function useDemoPlayer(sectionRef: RefObject<HTMLElement>, tab: DemoTab, setTab: (tab: DemoTab) => void): DemoPlayer {
  const reduced = useReducedMotion();
  const inView = useInView(sectionRef, DEMO_VISIBLE_RATIO);
  const pageVisible = usePageVisible();
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [sceneTouched, setSceneTouched] = useState(false);
  const [runId, setRunId] = useState(0);
  const [doneTab, setDoneTab] = useState<DemoTab | null>(null);

  const playing = inView && pageVisible && !reduced;

  // Cảnh xong → chờ vài giây rồi sang cảnh kế; chỉ khi còn tự chuyển và demo vẫn trên màn
  useEffect(() => {
    if (!autoAdvance || reduced || !playing || doneTab !== tab) return undefined;
    const next = nextTab(tab);
    if (!next) return undefined;
    const timer = window.setTimeout(() => {
      setDoneTab(null);
      setSceneTouched(false);
      setTab(next);
    }, DEMO_AUTO_ADVANCE_MS);
    return () => window.clearTimeout(timer);
  }, [autoAdvance, reduced, playing, doneTab, tab, setTab]);

  const selectTab = useCallback(
    (next: DemoTab) => {
      setAutoAdvance(false);
      setSceneTouched(false);
      setDoneTab(null);
      setTab(next);
    },
    [setTab],
  );

  const touchScene = useCallback(() => {
    setAutoAdvance(false);
    setSceneTouched(true);
  }, []);

  const sceneDone = useCallback(() => setDoneTab(tab), [tab]);

  const replay = useCallback(() => {
    setAutoAdvance(!reduced);
    setSceneTouched(false);
    setDoneTab(null);
    setRunId((value) => value + 1);
  }, [reduced]);

  return { tab, playing, reduced, autoAdvance, sceneTouched, runId, selectTab, touchScene, sceneDone, replay };
}

/** Các nhịp kịch bản của một cảnh. */
export interface SceneTimeline {
  /** Nhịp hiện tại, từ 0 tới `total`; bằng `total` là kịch bản đã chạy hết. */
  step: number;
  /** Tổng số nhịp. */
  total: number;
  /** Lùi một nhịp (nút "Bước trước" khi giảm chuyển động). */
  back: () => void;
  /** Tiến một nhịp (nút "Bước tiếp" khi giảm chuyển động). */
  forward: () => void;
}

/** Tham số của `useSceneTimeline`. */
interface SceneTimelineOptions {
  /** Tổng số nhịp của kịch bản. */
  total: number;
  /** Khoảng cách giữa hai nhịp, mili giây. */
  stepMs: number;
  /** `false` = tạm dừng (demo không trên màn, người xem đã bấm vào cảnh…). */
  playing: boolean;
  /** Giảm chuyển động: bắt đầu ở nhịp `reducedStart` và không tự chạy. */
  reduced: boolean;
  /** Nhịp bắt đầu khi giảm chuyển động; bỏ trống = nhịp cuối (hiện ngay trạng thái cuối). */
  reducedStart?: number;
  /** Gọi một lần khi chạy tới nhịp cuối. */
  onDone: () => void;
}

/** Đếm nhịp kịch bản của một cảnh: mỗi `stepMs` tăng một nhịp khi đang chạy, tới `total` thì báo xong. */
export function useSceneTimeline({ total, stepMs, playing, reduced, reducedStart, onDone }: SceneTimelineOptions): SceneTimeline {
  const [step, setStep] = useState(() => (reduced ? (reducedStart ?? total) : 0));
  const doneRef = useRef(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    if (step >= total) {
      if (!doneRef.current) {
        doneRef.current = true;
        onDoneRef.current();
      }
      return undefined;
    }
    if (!playing || reduced) return undefined;
    const timer = window.setTimeout(() => setStep((value) => value + 1), stepMs);
    return () => window.clearTimeout(timer);
  }, [step, total, playing, reduced, stepMs]);

  const back = useCallback(() => setStep((value) => Math.max(0, value - 1)), []);
  const forward = useCallback(() => setStep((value) => Math.min(total, value + 1)), [total]);

  return { step, total, back, forward };
}
