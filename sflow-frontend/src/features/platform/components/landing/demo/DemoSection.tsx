/**
 * Phần "Xem SFLOW hoạt động như thế nào" trên trang giới thiệu: sáu cảnh mô phỏng sản phẩm trong khung cửa sổ giả, tự chạy
 * và tự sang cảnh kế; người xem chọn cảnh, bấm vào cảnh để tự thao tác, hoặc chạy lại. Dữ liệu giả, không đăng nhập, không gọi
 * máy chủ. Trên điện thoại thanh tab thành bộ chuyển "‹ 2/6 ›".
 */
import {
  ApartmentOutlined,
  BarChartOutlined,
  CheckSquareOutlined,
  FormOutlined,
  LeftOutlined,
  ReloadOutlined,
  RightOutlined,
  RobotOutlined,
  ShareAltOutlined,
} from '@ant-design/icons';
import { Button, Tabs } from 'antd';
import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useViewport } from '@/hooks/useViewport';

import { LandingSection } from '../LandingSection';
import { AppWindow } from './AppWindow';
import { DEMO_ADDRESS, DEMO_TABS, LEAVE_DAYS_DEFAULT, type DemoTab } from './demoData';
import { ApprovalScene } from './scenes/ApprovalScene';
import { AssignmentScene } from './scenes/AssignmentScene';
import { AssistantScene } from './scenes/AssistantScene';
import { FormBuilderScene } from './scenes/FormBuilderScene';
import { ReportScene } from './scenes/ReportScene';
import { WorkflowScene } from './scenes/WorkflowScene';
import { useDemoPlayer, type DemoPlayer } from './useDemoPlayer';

/** Biểu tượng của từng cảnh trên thanh tab. */
const TAB_ICON: Record<DemoTab, ReactNode> = {
  form: <FormOutlined />,
  workflow: <ShareAltOutlined />,
  approval: <CheckSquareOutlined />,
  assign: <ApartmentOutlined />,
  assistant: <RobotOutlined />,
  report: <BarChartOutlined />,
};

/** Props của `DemoSection`. */
interface DemoSectionProps {
  /** Mã neo của phần — liên kết "Demo" trên đầu trang trỏ tới. */
  id: string;
  /** Cảnh đang mở (trang giữ để thẻ tính năng mở được đúng cảnh). */
  tab: DemoTab;
  /** Đổi cảnh đang mở. */
  onTabChange: (tab: DemoTab) => void;
  /** Bấm nút "Đăng ký tư vấn" ở cuối phần. */
  onContact: () => void;
}

/** Câu trạng thái tự chạy trên thanh công cụ của demo. */
function playerStatus(player: DemoPlayer): string {
  if (player.reduced) return 'landing.demo.statusReduced';
  if (player.autoAdvance) return 'landing.demo.statusAuto';
  return 'landing.demo.statusPaused';
}

/** Phần demo sản phẩm. */
export function DemoSection({ id, tab, onTabChange, onContact }: DemoSectionProps) {
  const { t } = useTranslation('a_platform');
  const { isPhone } = useViewport();
  const sectionRef = useRef<HTMLDivElement>(null);
  const player = useDemoPlayer(sectionRef, tab, onTabChange);
  const [leaveDays, setLeaveDays] = useState(LEAVE_DAYS_DEFAULT);
  const tabIndex = DEMO_TABS.indexOf(tab);

  const sceneProps = { playing: player.playing && !player.sceneTouched, reduced: player.reduced, onDone: player.sceneDone };

  /** Dựng cảnh đang mở. */
  const renderScene = (key: DemoTab) => {
    if (key === 'form') return <FormBuilderScene {...sceneProps} />;
    if (key === 'workflow') return <WorkflowScene {...sceneProps} leaveDays={leaveDays} onLeaveDaysChange={setLeaveDays} />;
    if (key === 'approval') return <ApprovalScene {...sceneProps} leaveDays={leaveDays} />;
    if (key === 'assign') return <AssignmentScene {...sceneProps} />;
    if (key === 'assistant') return <AssistantScene {...sceneProps} />;
    return <ReportScene {...sceneProps} />;
  };

  /** Thanh công cụ + mô tả cảnh + khung cửa sổ của một cảnh. */
  const renderStage = (key: DemoTab) => (
    <div className="sl-demo-stage">
      <div className="sl-demo-toolbar">
        <p className="sl-demo-desc">{t(`landing.demo.desc.${key}`)}</p>
        <div className="sl-demo-status">
          <span className={`sl-live-dot${player.autoAdvance && !player.reduced ? ' is-on' : ''}`} aria-hidden />
          <span className="sl-muted">{t(playerStatus(player))}</span>
          <Button size="small" className="sl-demo-replay" icon={<ReloadOutlined />} onClick={player.replay} data-testid="demo-replay">
            {t('landing.demo.replay')}
          </Button>
        </div>
      </div>
      <AppWindow address={DEMO_ADDRESS[key]} onInteract={player.touchScene}>
        <div key={`${key}-${player.runId}`} className="sl-scene-enter" data-testid={`demo-scene-${key}`}>
          {renderScene(key)}
        </div>
      </AppWindow>
    </div>
  );

  return (
    <LandingSection id={id} title={t('landing.demo.title')} subtitle={t('landing.demo.subtitle')} tone="tinted">
      <div ref={sectionRef} className="sl-demo" data-testid="landing-demo">
        {isPhone ? (
          <>
            <div className="sl-demo-stepper">
              <Button
                icon={<LeftOutlined />}
                aria-label={t('landing.demo.prev')}
                disabled={tabIndex === 0}
                onClick={() => player.selectTab(DEMO_TABS[tabIndex - 1])}
              />
              <div className="sl-demo-stepper-title" aria-live="polite">
                <span className="sl-muted">{t('landing.demo.counter', { index: tabIndex + 1, total: DEMO_TABS.length })}</span>
                <strong>
                  {TAB_ICON[tab]} {t(`landing.demo.tab.${tab}`)}
                </strong>
              </div>
              <Button
                icon={<RightOutlined />}
                aria-label={t('landing.demo.next')}
                disabled={tabIndex === DEMO_TABS.length - 1}
                onClick={() => player.selectTab(DEMO_TABS[tabIndex + 1])}
              />
            </div>
            <div className="sl-demo-dots" aria-hidden>
              {DEMO_TABS.map((key) => (
                <i key={key} className={key === tab ? 'is-active' : undefined} />
              ))}
            </div>
            {renderStage(tab)}
          </>
        ) : (
          <Tabs
            className="sl-demo-tabs"
            activeKey={tab}
            onChange={(key) => player.selectTab(key as DemoTab)}
            destroyOnHidden
            items={DEMO_TABS.map((key) => ({
              key,
              label: (
                <span data-testid={`demo-tab-${key}`}>
                  {TAB_ICON[key]} {t(`landing.demo.tab.${key}`)}
                </span>
              ),
              children: renderStage(key),
            }))}
          />
        )}

        <div className="sl-demo-cta">
          <span>{t('landing.demo.ctaText')}</span>
          <Button type="primary" size="large" onClick={onContact}>
            {t('landing.cta.contact')}
          </Button>
        </div>
      </div>
    </LandingSection>
  );
}
