/**
 * Cảnh "Trợ lý ảo" của demo: người xem chọn một câu hỏi mẫu, trợ lý "gõ" câu trả lời kèm dấu trích dẫn [1]; bảng bên phải mở
 * đúng tệp tài liệu nội bộ và tô sáng đoạn được trích. Kịch bản tự hỏi câu đầu tiên. Câu trả lời là chữ soạn sẵn, không gọi
 * mô hình ngôn ngữ nào.
 */
import { FilePdfOutlined, RobotOutlined, UserOutlined } from '@ant-design/icons';
import { Fragment, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  ASSISTANT_QUESTIONS,
  ASSISTANT_THINKING_MS,
  CITED_PARAGRAPH,
  TYPING_CHARS_PER_TICK,
  TYPING_TICK_MS,
  type AssistantQuestion,
} from '../demoData';
import type { SceneProps } from '../SceneControls';

/** Dấu trích dẫn trong câu trả lời soạn sẵn. */
const CITATION_MARK = '[1]';
/** Ba đoạn tài liệu hiện trong bảng xem tài liệu. */
const PARAGRAPH_KEYS = ['p1', 'p2', 'p3'] as const;
/** Kịch bản chờ chừng này rồi mới tự hỏi câu đầu tiên, mili giây. */
const AUTO_ASK_DELAY_MS = 900;

/** Giai đoạn của câu trả lời. */
type AnswerPhase = 'thinking' | 'typing' | 'done';

/** Cảnh trợ lý ảo. */
export function AssistantScene({ playing, reduced, onDone }: SceneProps) {
  const { t } = useTranslation('a_platform');
  const [question, setQuestion] = useState<AssistantQuestion | null>(reduced ? ASSISTANT_QUESTIONS[0] : null);
  const [phase, setPhase] = useState<AnswerPhase>(reduced ? 'done' : 'thinking');
  const [typedLength, setTypedLength] = useState(0);
  const [flashKey, setFlashKey] = useState(0);
  const doneRef = useRef(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  const answer = question ? t(`landing.demo.assistant.q.${question}.answer`) : '';

  /** Hỏi một câu: xoá câu trả lời cũ, chờ "suy nghĩ" rồi gõ (giảm chuyển động thì hiện ngay). */
  const ask = (next: AssistantQuestion) => {
    setQuestion(next);
    setTypedLength(0);
    setPhase(reduced ? 'done' : 'thinking');
  };

  // Kịch bản: chưa ai hỏi gì thì tự hỏi câu đầu
  useEffect(() => {
    if (!playing || question) return undefined;
    const timer = window.setTimeout(() => ask(ASSISTANT_QUESTIONS[0]), AUTO_ASK_DELAY_MS);
    return () => window.clearTimeout(timer);
    // `ask` chỉ đọc `reduced` — không cần làm phụ thuộc
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, question]);

  // "Suy nghĩ" xong thì bắt đầu gõ
  useEffect(() => {
    if (!question || phase !== 'thinking') return undefined;
    const timer = window.setTimeout(() => setPhase('typing'), ASSISTANT_THINKING_MS);
    return () => window.clearTimeout(timer);
  }, [question, phase]);

  // Gõ từng cụm ký tự tới hết câu
  useEffect(() => {
    if (phase !== 'typing') return undefined;
    if (typedLength >= answer.length) {
      setPhase('done');
      return undefined;
    }
    const timer = window.setTimeout(() => setTypedLength((value) => value + TYPING_CHARS_PER_TICK), TYPING_TICK_MS);
    return () => window.clearTimeout(timer);
  }, [phase, typedLength, answer.length]);

  // Câu trả lời đầu tiên xong là cảnh đã chạy xong kịch bản
  useEffect(() => {
    if (phase === 'done' && question && !doneRef.current) {
      doneRef.current = true;
      onDoneRef.current();
    }
  }, [phase, question]);

  const isDone = phase === 'done';
  const shownText = isDone ? answer : answer.slice(0, typedLength);
  const answerParts = shownText.split(CITATION_MARK);

  return (
    <div className="sl-scene sl-assistant-scene">
      <div className="sl-panel sl-chat">
        <div className="sl-chips" role="group" aria-label={t('landing.demo.assistant.sampleQuestions')}>
          {ASSISTANT_QUESTIONS.map((key) => (
            <button type="button" key={key} className="sl-chip" aria-pressed={question === key} onClick={() => ask(key)}>
              {t(`landing.demo.assistant.q.${key}.question`)}
            </button>
          ))}
        </div>
        <div className="sl-chat-log" aria-live="polite">
          {question ? (
            <>
              <div className="sl-bubble sl-bubble-user">
                <UserOutlined aria-hidden /> {t(`landing.demo.assistant.q.${question}.question`)}
              </div>
              <div className="sl-bubble sl-bubble-bot" data-testid="demo-assistant-answer">
                <RobotOutlined aria-hidden />{' '}
                {phase === 'thinking' ? (
                  <span className="sl-typing-dots" aria-label={t('landing.demo.assistant.thinking')}>
                    <i />
                    <i />
                    <i />
                  </span>
                ) : (
                  <span>
                    {answerParts.map((part, index) => (
                      <Fragment key={index}>
                        {part}
                        {index < answerParts.length - 1 ? (
                          <button
                            type="button"
                            className="sl-cite"
                            onClick={() => setFlashKey((value) => value + 1)}
                            aria-label={t('landing.demo.assistant.openSource', { file: t(`landing.demo.assistant.q.${question}.file`) })}
                          >
                            1
                          </button>
                        ) : null}
                      </Fragment>
                    ))}
                    {isDone ? null : <span className="sl-caret" aria-hidden />}
                  </span>
                )}
              </div>
            </>
          ) : (
            <p className="sl-muted">{t('landing.demo.assistant.empty')}</p>
          )}
        </div>
        <p className="sl-hint">{t('landing.demo.assistant.hint')}</p>
      </div>

      <div className="sl-panel sl-doc">
        {question && isDone ? (
          <>
            <div className="sl-doc-head">
              <FilePdfOutlined aria-hidden />
              <span>
                <strong data-testid="demo-assistant-file">{t(`landing.demo.assistant.q.${question}.file`)}</strong>
                <small className="sl-muted">{t(`landing.demo.assistant.q.${question}.section`)}</small>
              </span>
            </div>
            {PARAGRAPH_KEYS.map((key, index) =>
              index === CITED_PARAGRAPH[question] ? (
                <p key={`${key}-${flashKey}`} className="sl-doc-para">
                  <mark className="sl-highlight">{t(`landing.demo.assistant.q.${question}.${key}`)}</mark>
                </p>
              ) : (
                <p key={key} className="sl-doc-para sl-muted">
                  {t(`landing.demo.assistant.q.${question}.${key}`)}
                </p>
              ),
            )}
          </>
        ) : (
          <p className="sl-muted sl-doc-empty">{t('landing.demo.assistant.docEmpty')}</p>
        )}
      </div>
    </div>
  );
}
