/**
 * Trang Hồ sơ cá nhân của người đang đăng nhập: xem thông tin, sửa điện thoại, giới tính, ngày sinh, đổi ảnh đại diện và
 * ngôn ngữ giao diện (áp ngay, không cần đăng nhập lại). Họ tên, thư, đơn vị, chức danh, vai trò chỉ đọc — do quản trị
 * doanh nghiệp quản lý. Dữ liệu lấy qua hook ở profileQueries.ts.
 */
import { Alert, Button, Col, DatePicker, Descriptions, Flex, Form, Input, Row, Select, Skeleton, Tag, theme } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { MessageText } from '@/components/feedback/MessageText';
import { QueryErrorView } from '@/components/feedback/QueryStateView';
import { FormActions } from '@/components/form/FormActions';
import { FormErrorAlert } from '@/components/form/FormErrorAlert';
import { useServerFieldErrors } from '@/components/form/useServerFieldErrors';
import { PageContainer } from '@/components/page/PageContainer';
import { PageHeader } from '@/components/page/PageHeader';
import { SectionCard } from '@/components/page/SectionCard';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { changeLanguage } from '@/lib/i18n/languageSync';
import { useSessionStore } from '@/lib/store/sessionStore';
import { GENDERS, LANGUAGES, type Gender, type Language } from '@/types/enums';
import { API_DATE_FORMAT } from '@/utils/format/dateTime';

import { useMyProfile, useUpdateMyProfile } from '../api/profileQueries';
import { AvatarUpload } from '../components/AvatarUpload';
import type { MyProfile } from '../types/profile';

/** Giá trị các ô sửa được. */
interface ProfileFormValues {
  /** Số điện thoại. */
  phone?: string;
  /** Giới tính. */
  gender?: Gender;
  /** Ngày sinh. */
  dob?: Dayjs;
}

const PHONE_PATTERN = /^[0-9+().\s-]+$/;
const PHONE_MIN = 9;
const PHONE_MAX = 20;
const AGE_MIN = 16;
const AGE_MAX = 100;
const DISPLAY_DATE = 'DD/MM/YYYY';
/** Bề rộng ô chọn ngôn ngữ. */
const LANGUAGE_SELECT_WIDTH = 200;

/** Ngày ngoài khoảng 16–100 tuổi tính tới hôm nay thì không chọn được. */
function isOutsideAgeRange(date: Dayjs): boolean {
  const today = dayjs();
  return date.isAfter(today.subtract(AGE_MIN, 'year')) || date.isBefore(today.subtract(AGE_MAX, 'year'));
}

/** Giá trị ban đầu của các ô sửa được. */
function initialValuesOf(profile: MyProfile): ProfileFormValues {
  return { phone: profile.phone ?? undefined, gender: profile.gender ?? undefined, dob: profile.dob ? dayjs(profile.dob) : undefined };
}

/** Chuỗi so sánh để biết biểu mẫu đã đổi chưa. */
function snapshot(values: ProfileFormValues): string {
  return JSON.stringify([values.phone?.trim() || null, values.gender ?? null, values.dob ? values.dob.format(API_DATE_FORMAT) : null]);
}

/** Biểu mẫu hồ sơ sau khi đã nạp xong. */
function ProfileEditor({ profile }: { profile: MyProfile }) {
  const { t } = useTranslation(['b_auth', 'c_org', 'common']);
  const { token } = theme.useToken();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const language = useSessionStore((state) => state.language);
  const [form] = Form.useForm<ProfileFormValues>();
  const applyFieldErrors = useServerFieldErrors(form);
  const update = useUpdateMyProfile();
  const initialValues = useMemo(() => initialValuesOf(profile), [profile]);
  const watched = Form.useWatch([], form) as ProfileFormValues | undefined;
  const isDirty = watched !== undefined && snapshot(watched) !== snapshot(initialValues);
  const [languageError, setLanguageError] = useState(false);
  // Máy chủ thiếu danh sách vai trò thì hiện "—" như các trường thiếu khác, không để trang sập
  const roleNames = profile.roleNames ?? [];
  const empty = '—';

  const save = async (values: ProfileFormValues) => {
    try {
      await update.mutateAsync({
        phone: values.phone?.trim() || null,
        gender: values.gender ?? null,
        dob: values.dob ? values.dob.format(API_DATE_FORMAT) : null,
        language,
      });
    } catch (error) {
      applyFieldErrors(error);
    }
  };

  const switchLanguage = (next: Language) => {
    setLanguageError(false);
    changeLanguage(next).catch(() => setLanguageError(true));
  };

  return (
    <Row gutter={[token.marginLG, token.marginLG]}>
      <Col xs={24} lg={7}>
        <SectionCard>
          <Flex vertical align="center" gap={token.margin}>
            <AvatarUpload fullName={profile.fullName} avatarUrl={profile.avatarUrl} />
            <Button block onClick={() => navigate(screenPath('SCR-05'))}>
              {t('profile.changePassword')}
            </Button>
          </Flex>
        </SectionCard>
      </Col>
      <Col xs={24} lg={17}>
        <Flex vertical gap={token.marginLG}>
          <SectionCard title={t('profile.accountSection')}>
            <Descriptions column={{ xs: 1, md: 2 }} size="small">
              <Descriptions.Item label={t('c_org:users.username')}>{profile.username}</Descriptions.Item>
              <Descriptions.Item label={t('c_org:users.fullName')}>{profile.fullName}</Descriptions.Item>
              <Descriptions.Item label={t('c_org:users.email')}>{profile.email}</Descriptions.Item>
              <Descriptions.Item label={t('c_org:users.department')}>{profile.departmentName ?? empty}</Descriptions.Item>
              <Descriptions.Item label={t('c_org:users.position')}>{profile.positionName ?? empty}</Descriptions.Item>
              <Descriptions.Item label={t('c_org:users.roles')}>
                <Flex wrap gap={token.marginXXS}>
                  {roleNames.length > 0
                    ? roleNames.map((name) => (
                        <Tag key={name} style={{ marginInlineEnd: 0 }}>
                          {name}
                        </Tag>
                      ))
                    : empty}
                </Flex>
              </Descriptions.Item>
            </Descriptions>
            <Alert type="info" showIcon message={t('profile.readOnlyNote')} style={{ marginTop: token.margin }} />
          </SectionCard>
          <SectionCard title={t('profile.personalSection')}>
            <Form<ProfileFormValues> form={form} layout="vertical" initialValues={initialValues} onFinish={(values) => void save(values)}>
              <Row gutter={token.marginLG}>
                <Col xs={24} md={8}>
                  <Form.Item
                    name="phone"
                    label={t('c_org:users.phone')}
                    rules={[
                      { pattern: PHONE_PATTERN, message: t('c_org:userProfile.phoneInvalid') },
                      { min: PHONE_MIN, max: PHONE_MAX, message: t('c_org:userProfile.phoneLength', { min: PHONE_MIN, max: PHONE_MAX }) },
                    ]}
                  >
                    <Input maxLength={PHONE_MAX} />
                  </Form.Item>
                </Col>
                <Col xs={24} md={8}>
                  <Form.Item name="gender" label={t('c_org:users.genderLabel')}>
                    <Select allowClear options={GENDERS.map((gender) => ({ value: gender, label: t(`c_org:users.gender.${gender}`) }))} />
                  </Form.Item>
                </Col>
                <Col xs={24} md={8}>
                  <Form.Item name="dob" label={t('c_org:users.dob')}>
                    <DatePicker format={DISPLAY_DATE} disabledDate={isOutsideAgeRange} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
              </Row>
              <FormErrorAlert error={update.error} />
              <FormActions>
                <Button type="primary" htmlType="submit" disabled={!isDirty} loading={update.isPending}>
                  {t('profile.save')}
                </Button>
              </FormActions>
            </Form>
          </SectionCard>
          <SectionCard title={t('profile.languageSection')}>
            <Flex vertical gap={token.marginXS}>
              <Select<Language>
                aria-label={t('profile.languageSection')}
                value={language}
                onChange={switchLanguage}
                options={LANGUAGES.map((option) => ({ value: option, label: t(`common:language.${option}`) }))}
                style={{ width: LANGUAGE_SELECT_WIDTH }}
              />
              <span style={{ color: token.colorTextSecondary }}>{t('profile.languageHint')}</span>
              {languageError ? <Alert type="error" showIcon message={<MessageText code="MSG-59" />} /> : null}
            </Flex>
          </SectionCard>
        </Flex>
      </Col>
    </Row>
  );
}

/** Trang hồ sơ cá nhân. */
export function ProfilePage() {
  const { t } = useTranslation('b_auth');
  const profile = useMyProfile();
  let content;
  if (profile.isLoading) content = <Skeleton active paragraph={{ rows: 10 }} />;
  else if (profile.error || !profile.data) content = <QueryErrorView error={profile.error} onRetry={() => void profile.refetch()} />;
  else content = <ProfileEditor key={profile.data.username} profile={profile.data} />;
  return (
    <PageContainer>
      <PageHeader title={t('common:screens.SCR-06')} description={t('profile.description')} />
      {content}
    </PageContainer>
  );
}
