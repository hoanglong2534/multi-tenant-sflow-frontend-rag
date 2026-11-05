/**
 * Cảnh "Tạo mẫu đơn" của demo: bên trái là bảng các kiểu trường, bên phải là mẫu "Đơn xin nghỉ phép". Kịch bản tự kéo lần
 * lượt bốn trường (họ tên, ngày nghỉ, lý do, tệp đính kèm) sang mẫu đơn; người xem bấm một kiểu trường để tự thêm.
 */
import {
  CalendarOutlined,
  CheckSquareOutlined,
  DownSquareOutlined,
  FieldNumberOutlined,
  FontSizeOutlined,
  HolderOutlined,
  PaperClipOutlined,
  PlusOutlined,
  ProfileOutlined,
} from '@ant-design/icons';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import {
  FORM_DRAG_MS,
  FORM_FIELD_TYPES,
  FORM_MAX_FIELDS,
  FORM_SCRIPT_FIELDS,
  FORM_STEP_MS,
  type DemoFieldType,
} from '../demoData';
import { StepControls, type SceneProps } from '../SceneControls';
import { useSceneTimeline } from '../useDemoPlayer';

/** Biểu tượng của từng kiểu trường. */
const FIELD_ICON: Record<DemoFieldType, ReactNode> = {
  text: <FontSizeOutlined />,
  date: <CalendarOutlined />,
  textarea: <ProfileOutlined />,
  file: <PaperClipOutlined />,
  number: <FieldNumberOutlined />,
  select: <DownSquareOutlined />,
  checkbox: <CheckSquareOutlined />,
};

/** Một trường đã nằm trong mẫu đơn giả. */
interface PlacedField {
  /** Khoá duy nhất trong mẫu đơn. */
  id: string;
  /** Kiểu trường. */
  type: DemoFieldType;
  /** Khoá dịch nhãn: trường kịch bản dùng tên riêng, trường người xem thêm dùng tên kiểu. */
  labelKey: string;
}

/** Trường thứ `index` của kịch bản, ở dạng đã đặt vào mẫu đơn. */
function scriptField(index: number): PlacedField {
  const field = FORM_SCRIPT_FIELDS[index];
  return { id: field.key, type: field.type, labelKey: `landing.demo.form.field.${field.key}` };
}

/** Ô nhập giả của một kiểu trường (chỉ để nhìn, không nhập được). */
function FakeInput({ type }: { type: DemoFieldType }) {
  const { t } = useTranslation('a_platform');
  if (type === 'textarea') return <span className="sl-fake-input sl-fake-input-tall" />;
  if (type === 'file') {
    return (
      <span className="sl-fake-input sl-fake-file">
        <PaperClipOutlined /> {t('landing.demo.form.dropFile')}
      </span>
    );
  }
  if (type === 'checkbox') return <span className="sl-fake-check" />;
  return <span className="sl-fake-input">{type === 'date' ? <CalendarOutlined /> : null}</span>;
}

/** Hình "kéo" một trường: nhãn nổi bay từ bảng chọn sang mẫu đơn. */
interface Flight {
  /** Khoá trường kịch bản đang bay. */
  fieldKey: string;
  /** Nhịp kịch bản của lần bay này — bay xong thì mẫu đơn có đúng chừng này trường kịch bản. */
  step: number;
  /** Kiểu trường đang bay. */
  type: DemoFieldType;
  /** Toạ độ bắt đầu và kết thúc so với khung cảnh, điểm ảnh. */
  from: { x: number; y: number };
  to: { x: number; y: number };
}

/** Cảnh tạo mẫu đơn. */
export function FormBuilderScene({ playing, reduced, onDone }: SceneProps) {
  const { t } = useTranslation('a_platform');
  const sceneRef = useRef<HTMLDivElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);
  const paletteRefs = useRef<Partial<Record<DemoFieldType, HTMLButtonElement | null>>>({});
  const flightRef = useRef<HTMLDivElement>(null);
  const timeline = useSceneTimeline({ total: FORM_SCRIPT_FIELDS.length, stepMs: FORM_STEP_MS, playing, reduced, onDone });
  const [extraFields, setExtraFields] = useState<PlacedField[]>([]);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [landedCount, setLandedCount] = useState(timeline.step);
  const [lastAddedId, setLastAddedId] = useState<string | null>(null);

  // Mỗi nhịp kịch bản mới: cho nhãn trường bay từ bảng chọn sang mẫu đơn, bay xong mới hiện trường trong mẫu
  useEffect(() => {
    if (timeline.step <= landedCount) {
      setLandedCount(timeline.step);
      return;
    }
    const field = FORM_SCRIPT_FIELDS[timeline.step - 1];
    const scene = sceneRef.current;
    const source = paletteRefs.current[field.type];
    const target = dropRef.current;
    if (reduced || !scene || !source || !target) {
      setLandedCount(timeline.step);
      setLastAddedId(field.key);
      return;
    }
    const origin = scene.getBoundingClientRect();
    const from = source.getBoundingClientRect();
    const to = target.getBoundingClientRect();
    setFlight({
      fieldKey: field.key,
      step: timeline.step,
      type: field.type,
      from: { x: from.left - origin.left, y: from.top - origin.top },
      to: { x: to.left - origin.left + 12, y: to.top - origin.top + 8 },
    });
  }, [timeline.step, landedCount, reduced]);

  // Chạy hình bay bằng Web Animations rồi thả trường vào mẫu đơn
  useLayoutEffect(() => {
    const element = flightRef.current;
    if (!flight || !element) return undefined;
    const dx = flight.to.x - flight.from.x;
    const dy = flight.to.y - flight.from.y;
    const animation = element.animate(
      [
        { transform: 'translate(0, 0) scale(1)', opacity: 0.4 },
        { transform: 'translate(0, -6px) scale(1.05)', opacity: 1, offset: 0.15 },
        { transform: `translate(${dx}px, ${dy}px) scale(1)`, opacity: 1 },
      ],
      { duration: FORM_DRAG_MS, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' },
    );
    // Đặt thẳng số trường đã thả (không cộng dồn) — lỡ gọi hai lần vẫn đúng
    const land = () => {
      setFlight(null);
      setLandedCount(flight.step);
      setLastAddedId(flight.fieldKey);
    };
    animation.onfinish = land;
    return () => {
      // Bị huỷ giữa chừng (cảnh dựng lại, đổi nhịp) thì vẫn thả trường xuống, không để nhãn bay treo lại
      if (animation.playState !== 'finished') land();
      animation.cancel();
    };
  }, [flight]);

  const placed: PlacedField[] = [...Array.from({ length: landedCount }, (_value, index) => scriptField(index)), ...extraFields];
  const isFull = placed.length >= FORM_MAX_FIELDS;

  /** Người xem bấm một kiểu trường: thêm ngay vào cuối mẫu đơn. */
  const addField = (type: DemoFieldType) => {
    if (isFull) return;
    const id = `extra-${extraFields.length + 1}`;
    setExtraFields((fields) => [...fields, { id, type, labelKey: `landing.demo.form.type.${type}` }]);
    setLastAddedId(id);
  };

  return (
    <div className="sl-scene sl-form-scene" ref={sceneRef}>
      <div className="sl-panel">
        <div className="sl-panel-title">{t('landing.demo.form.palette')}</div>
        <div className="sl-palette">
          {FORM_FIELD_TYPES.map((type) => (
            <button
              type="button"
              key={type}
              className={`sl-palette-item${flight?.type === type ? ' is-picked' : ''}`}
              ref={(element) => {
                paletteRefs.current[type] = element;
              }}
              onClick={() => addField(type)}
              disabled={isFull}
              aria-label={t('landing.demo.form.addField', { type: t(`landing.demo.form.type.${type}`) })}
            >
              {FIELD_ICON[type]}
              <span className="sl-palette-label">{t(`landing.demo.form.type.${type}`)}</span>
              <PlusOutlined className="sl-palette-plus" />
            </button>
          ))}
        </div>
        <p className="sl-hint">{t('landing.demo.form.hint')}</p>
      </div>

      <div className="sl-panel sl-form-preview">
        <div className="sl-panel-title">
          {t('landing.demo.form.formName')}
          <span className="sl-pill sl-pill-muted">{t('landing.demo.form.fieldCount', { count: placed.length })}</span>
        </div>
        <ul className="sl-form-fields" aria-live="polite">
          {placed.map((field) => (
            <li key={field.id} className={`sl-form-field${field.id === lastAddedId ? ' sl-drop-in' : ''}`}>
              <HolderOutlined className="sl-muted" aria-hidden />
              <div className="sl-form-field-body">
                <span className="sl-form-label">
                  {FIELD_ICON[field.type]} {t(field.labelKey)}
                </span>
                <FakeInput type={field.type} />
              </div>
            </li>
          ))}
        </ul>
        <div ref={dropRef} className={`sl-dropzone${flight ? ' is-active' : ''}`}>
          {isFull ? t('landing.demo.form.full') : t('landing.demo.form.dropHere')}
        </div>
        <StepControls timeline={timeline} reduced={reduced} />
      </div>

      {flight ? (
        <div ref={flightRef} className="sl-flight" style={{ left: flight.from.x, top: flight.from.y }} aria-hidden>
          {FIELD_ICON[flight.type]} {t(`landing.demo.form.type.${flight.type}`)}
          <svg className="sl-cursor" viewBox="0 0 16 16" width="18" height="18">
            <path d="M2 1 L2 13 L5.5 9.8 L8 15 L10 14 L7.6 8.9 L12.5 8.9 Z" />
          </svg>
        </div>
      ) : null}
    </div>
  );
}
