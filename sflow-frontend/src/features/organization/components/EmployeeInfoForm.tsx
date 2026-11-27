/**
 * Biểu mẫu tab "Thông tin" của hồ sơ nhân viên: tài khoản (tên đăng nhập, thư), thông tin cá nhân, vị trí trong tổ chức
 * (đơn vị, chức danh), ngôn ngữ, buộc đổi mật khẩu. Tạo mới thì gợi ý tên đăng nhập theo họ tên; sửa thì tên đăng nhập khoá.
 * Đổi chức danh khi sửa thì hỏi có áp bộ vai trò mặc định của chức danh mới hay giữ nguyên vai trò hiện tại.
 */
import { App, Button, Checkbox, Col, DatePicker, Divider, Form, Input, Row, Select, theme, TreeSelect, Typography } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { FormActions } from '@/components/form/FormActions';
import { FormErrorAlert } from '@/components/form/FormErrorAlert';
import { useServerFieldErrors } from '@/components/form/useServerFieldErrors';
import { UnsavedChangesDialog } from '@/components/modal/UnsavedChangesDialog';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { usePermission } from '@/hooks/usePermission';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { GENDERS, LANGUAGES, type Gender, type Language } from '@/types/enums';
import { suggestUsername } from '@/utils/text/suggest';
import { DEPARTMENT_TREE_POPUP, toDepartmentOptions } from '@/components/org/departmentOptions';
import { API_DATE_FORMAT } from '@/utils/format/dateTime';

import { useDepartmentTree, usePositionLadder } from '../api/organizationQueries';
import { useAssignRoles, useCreateUser, useUpdateUser } from '../api/userQueries';
import type { PositionRow } from '../types/organization';
import type { UserCreateResult, UserInput, UserPositionRef, UserProfile } from '../types/user';


/** Giá trị các ô của biểu mẫu. */
interface EmployeeFormValues {
  /** Tên đăng nhập. */
  username: string;
  /** Địa chỉ thư. */
  email: string;
  /** Họ và tên. */
  fullName: string;
  /** Số điện thoại. */
  phone?: string;
  /** Giới tính. */
  gender?: Gender;
  /** Ngày sinh. */
  dob?: Dayjs;
  /** Đơn vị công tác. */
  departmentId?: number;
  /** Chức danh. */
  positionId?: number;
  /** Ngôn ngữ giao diện và thư gửi cho người này. */
  language: Language;
  /** Bắt đổi mật khẩu ở lần đăng nhập đầu. */
  mustChangePassword: boolean;
}

const USERNAME_PATTERN = /^[a-zA-Z0-9._-]+$/;
const USERNAME_MIN = 3;
const USERNAME_MAX = 50;
const EMAIL_MIN = 6;
const EMAIL_MAX = 100;
const NAME_MIN = 3;
const NAME_MAX = 100;
const PHONE_PATTERN = /^[0-9+().\s-]+$/;
const PHONE_MIN = 9;
const PHONE_MAX = 20;
/** Khoảng tuổi hợp lệ của ngày sinh. */
const AGE_MIN = 16;
const AGE_MAX = 100;
/** Định dạng ngày hiển thị. */
const DISPLAY_DATE = 'DD/MM/YYYY';

/** Props của `EmployeeInfoForm`. */
interface EmployeeInfoFormProps {
  /** Hồ sơ đang sửa; `undefined` = tạo mới. */
  profile: UserProfile | undefined;
  /** Chỉ xem: không có quyền sửa, hoặc nhân viên đã nghỉ việc. */
  readOnly: boolean;
  /** Gọi sau khi tạo tài khoản xong. */
  onCreated: (result: UserCreateResult) => void;
  /** Gọi khi người dùng rời biểu mẫu (huỷ hoặc quay lại danh sách). */
  onLeave: () => void;
}

/** Giá trị ban đầu của biểu mẫu từ hồ sơ; tạo mới thì để trống, ngôn ngữ tiếng Việt, buộc đổi mật khẩu. */
function initialValuesOf(profile: UserProfile | undefined): EmployeeFormValues {
  if (!profile) return { username: '', email: '', fullName: '', language: 'vi', mustChangePassword: true };
  return {
    username: profile.username,
    email: profile.email,
    fullName: profile.fullName,
    phone: profile.phone ?? undefined,
    gender: profile.gender ?? undefined,
    dob: profile.dob ? dayjs(profile.dob) : undefined,
    departmentId: profile.department?.id,
    positionId: profile.position?.id,
    language: profile.language,
    mustChangePassword: profile.mustChangePassword,
  };
}

/** Đổi giá trị biểu mẫu thành dữ liệu gửi máy chủ. */
function toInput(values: EmployeeFormValues): UserInput {
  return {
    username: values.username.trim(),
    email: values.email.trim().toLowerCase(),
    fullName: values.fullName.trim(),
    phone: values.phone?.trim() || null,
    gender: values.gender ?? null,
    dob: values.dob ? values.dob.format(API_DATE_FORMAT) : null,
    departmentId: values.departmentId ?? 0,
    positionId: values.positionId ?? 0,
    language: values.language,
    mustChangePassword: values.mustChangePassword,
  };
}

/** Ngày ngoài khoảng 16–100 tuổi tính tới hôm nay thì không chọn được. */
function isOutsideAgeRange(date: Dayjs): boolean {
  const today = dayjs();
  return date.isAfter(today.subtract(AGE_MIN, 'year')) || date.isBefore(today.subtract(AGE_MAX, 'year'));
}

/** Chức danh chọn được cho một đơn vị: chức danh dùng chung, hoặc chức danh gắn đúng đơn vị đó. */
function positionsFor(positions: PositionRow[], departmentId: number | undefined): PositionRow[] {
  return positions.filter((position) => position.department === null || position.department.id === departmentId);
}

/** Chỉ chức danh hiện tại của nhân viên — cho người không xem được danh mục chức danh; tạo mới thì rỗng. */
function currentPositionOf(profile: UserProfile | undefined): UserPositionRef[] {
  return profile?.position ? [profile.position] : [];
}

/** Biểu mẫu thông tin nhân viên. */
export function EmployeeInfoForm({ profile, readOnly, onCreated, onLeave }: EmployeeInfoFormProps) {
  const { t } = useTranslation(['c_org', 'common']);
  const { token } = theme.useToken();
  const { modal } = App.useApp();
  const screenPath = useTenantScreenPath();
  const [form] = Form.useForm<EmployeeFormValues>();
  const applyFieldErrors = useServerFieldErrors(form);
  const createUser = useCreateUser();
  const updateUser = useUpdateUser();
  const assignRoles = useAssignRoles();
  const treeQuery = useDepartmentTree();
  // Người không có quyền xem chức danh chỉ thấy chức danh hiện tại của nhân viên, không tải cả danh mục
  const canViewPositions = usePermission('POSITION_VIEW');
  const ladder = usePositionLadder(canViewPositions);
  const tree = treeQuery.data ?? [];
  const positions = useMemo(() => ladder.data?.items ?? [], [ladder.data]);
  const isCreating = profile === undefined;
  const initialValues = useMemo(() => initialValuesOf(profile), [profile]);
  const departmentId = Form.useWatch('departmentId', form);
  // Tên đăng nhập chỉ tự gợi ý theo họ tên cho tới khi người dùng tự sửa ô tên đăng nhập
  const [usernameTouched, setUsernameTouched] = useState(!isCreating);
  const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);
  const saving = createUser.isPending || updateUser.isPending || assignRoles.isPending;
  const saveError = isCreating ? createUser.error : updateUser.error;
  const noPositions = canViewPositions && !ladder.isLoading && positions.length === 0;
  const noDepartments = !treeQuery.isLoading && tree.length === 0;

  /** Sau khi sửa: chức danh đổi mà bộ vai trò mặc định khác vai trò hiện tại thì hỏi có áp không. */
  const askApplyDefaultRoles = (newPosition: PositionRow, saved: UserProfile) => {
    const defaultIds = newPosition.defaultRoles.map((role) => role.id);
    const currentIds = saved.roles.map((role) => role.id);
    const isSame = defaultIds.length === currentIds.length && defaultIds.every((id) => currentIds.includes(id));
    if (isSame || defaultIds.length === 0) return;
    modal.confirm({
      title: t('userProfile.positionRolesTitle'),
      content: t('userProfile.positionRolesBody', { roles: newPosition.defaultRoles.map((role) => role.roleName).join(', ') }),
      okText: t('userProfile.applyDefaultRoles'),
      cancelText: t('userProfile.keepRoles'),
      // Lỗi gán vai trò (ví dụ tự gỡ vai trò quản trị của mình) do bộ xử lý chung báo — ở đây chỉ bỏ qua để hộp hỏi đóng
      onOk: () => assignRoles.mutateAsync({ id: saved.id, roleIds: defaultIds }).catch(() => undefined),
    });
  };

  const persist = async (values: EmployeeFormValues): Promise<boolean> => {
    const input = toInput(values);
    try {
      if (isCreating) {
        onCreated(await createUser.mutateAsync(input));
        return true;
      }
      const saved = await updateUser.mutateAsync({ id: profile.id, input });
      const newPosition = positions.find((position) => position.id === input.positionId);
      if (newPosition && profile.position?.id !== input.positionId) askApplyDefaultRoles(newPosition, saved);
      return true;
    } catch (error) {
      applyFieldErrors(error);
      return false;
    }
  };

  const isDirty = () => {
    const current = toInput(form.getFieldsValue(true));
    const initial = toInput(initialValues);
    return JSON.stringify(current) !== JSON.stringify(initial);
  };

  const cancel = () => {
    if (!readOnly && isDirty()) {
      setLeaveDialogOpen(true);
      return;
    }
    onLeave();
  };

  const saveFromDialog = async () => {
    try {
      const values = await form.validateFields();
      if (await persist(values)) onLeave();
    } catch {
      // Ô còn lỗi — đóng hộp hỏi để người dùng sửa ngay trên biểu mẫu
      setLeaveDialogOpen(false);
    }
  };

  const selectablePositions: UserPositionRef[] = canViewPositions ? positionsFor(positions, departmentId) : currentPositionOf(profile);
  const positionOptions = selectablePositions.map((position) => ({
    value: position.id,
    label: t('userProfile.positionOption', { name: position.positionName, n: position.rankLevel }),
  }));

  return (
    <Form<EmployeeFormValues>
      form={form}
      layout="vertical"
      initialValues={initialValues}
      disabled={readOnly}
      onFinish={(values) => void persist(values)}
      onValuesChange={(changed: Partial<EmployeeFormValues>) => {
        if (changed.username !== undefined) setUsernameTouched(true);
        if (changed.fullName !== undefined && !usernameTouched && isCreating) {
          form.setFieldValue('username', suggestUsername(changed.fullName));
        }
        // Đổi đơn vị mà chức danh đang chọn không dùng được cho đơn vị mới thì bỏ chọn chức danh
        if (changed.departmentId !== undefined) {
          const chosen = positions.find((position) => position.id === form.getFieldValue('positionId'));
          if (chosen && chosen.department !== null && chosen.department.id !== changed.departmentId) {
            form.setFieldValue('positionId', undefined);
          }
        }
      }}
    >
      <Divider orientation="left">{t('userProfile.accountSection')}</Divider>
      <Row gutter={token.marginLG}>
        <Col xs={24} md={12}>
          <Form.Item
            name="username"
            label={t('users.username')}
            extra={isCreating ? t('userProfile.usernameHint') : t('userProfile.usernameLocked')}
            rules={[
              { required: true, message: t('userProfile.usernameRequired') },
              { min: USERNAME_MIN, max: USERNAME_MAX, message: t('userProfile.usernameLength', { min: USERNAME_MIN, max: USERNAME_MAX }) },
              { pattern: USERNAME_PATTERN, message: t('userProfile.usernamePattern') },
            ]}
          >
            <Input disabled={readOnly || !isCreating} maxLength={USERNAME_MAX} autoComplete="off" style={{ fontFamily: token.fontFamilyCode }} />
          </Form.Item>
        </Col>
        <Col xs={24} md={12}>
          <Form.Item
            name="email"
            label={t('users.email')}
            rules={[
              { required: true, message: t('userProfile.emailRequired') },
              { type: 'email', message: t('userProfile.emailInvalid') },
              { min: EMAIL_MIN, max: EMAIL_MAX, message: t('userProfile.emailLength', { min: EMAIL_MIN, max: EMAIL_MAX }) },
            ]}
          >
            <Input maxLength={EMAIL_MAX} autoComplete="off" />
          </Form.Item>
        </Col>
      </Row>

      <Divider orientation="left">{t('userProfile.personalSection')}</Divider>
      <Row gutter={token.marginLG}>
        <Col xs={24} md={12}>
          <Form.Item
            name="fullName"
            label={t('users.fullName')}
            rules={[
              { required: true, whitespace: true, message: t('userProfile.fullNameRequired') },
              { min: NAME_MIN, max: NAME_MAX, message: t('userProfile.fullNameLength', { min: NAME_MIN, max: NAME_MAX }) },
            ]}
          >
            <Input maxLength={NAME_MAX} />
          </Form.Item>
        </Col>
        <Col xs={24} md={12}>
          <Form.Item
            name="phone"
            label={t('users.phone')}
            rules={[
              { pattern: PHONE_PATTERN, message: t('userProfile.phoneInvalid') },
              { min: PHONE_MIN, max: PHONE_MAX, message: t('userProfile.phoneLength', { min: PHONE_MIN, max: PHONE_MAX }) },
            ]}
          >
            <Input maxLength={PHONE_MAX} />
          </Form.Item>
        </Col>
        <Col xs={24} md={12}>
          <Form.Item name="gender" label={t('users.genderLabel')}>
            <Select allowClear options={GENDERS.map((gender) => ({ value: gender, label: t(`users.gender.${gender}`) }))} />
          </Form.Item>
        </Col>
        <Col xs={24} md={12}>
          <Form.Item name="dob" label={t('users.dob')} extra={t('userProfile.dobHint', { min: AGE_MIN, max: AGE_MAX })}>
            <DatePicker format={DISPLAY_DATE} disabledDate={isOutsideAgeRange} style={{ width: '100%' }} />
          </Form.Item>
        </Col>
      </Row>

      <Divider orientation="left">{t('userProfile.positionSection')}</Divider>
      <Row gutter={token.marginLG}>
        <Col xs={24} md={12}>
          <Form.Item
            name="departmentId"
            label={t('users.department')}
            rules={[{ required: true, message: t('userProfile.departmentRequired') }]}
            extra={
              noDepartments ? (
                <span>
                  {t('userProfile.noDepartments')} <TransitionLink to={screenPath('SCR-31')}>{t('common:screens.SCR-31')}</TransitionLink>
                </span>
              ) : undefined
            }
          >
            <TreeSelect<number> {...DEPARTMENT_TREE_POPUP} showSearch treeNodeFilterProp="title" treeDefaultExpandAll treeData={toDepartmentOptions(tree)} />
          </Form.Item>
        </Col>
        <Col xs={24} md={12}>
          <Form.Item
            name="positionId"
            label={t('users.position')}
            rules={[{ required: true, message: t('userProfile.positionRequired') }]}
            extra={
              noPositions ? (
                <span>
                  {t('userProfile.noPositions')} <TransitionLink to={screenPath('SCR-32')}>{t('common:screens.SCR-32')}</TransitionLink>
                </span>
              ) : undefined
            }
          >
            <Select showSearch optionFilterProp="label" options={positionOptions} />
          </Form.Item>
        </Col>
        <Col xs={24} md={12}>
          <Form.Item name="language" label={t('userProfile.language')} rules={[{ required: true }]}>
            <Select options={LANGUAGES.map((language) => ({ value: language, label: t(`common:language.${language}`) }))} />
          </Form.Item>
        </Col>
        <Col xs={24} md={12}>
          <Form.Item name="mustChangePassword" valuePropName="checked" label=" ">
            <Checkbox>{t('userProfile.mustChangePassword')}</Checkbox>
          </Form.Item>
        </Col>
      </Row>

      <FormErrorAlert error={saveError} />
      <FormActions>
        <Button disabled={false} onClick={cancel}>
          {readOnly ? t('userProfile.backToList') : t('common:action.cancel')}
        </Button>
        {readOnly ? null : (
          <Button type="primary" htmlType="submit" loading={saving} disabled={noPositions || noDepartments}>
            {isCreating ? t('userProfile.create') : t('common:action.save')}
          </Button>
        )}
      </FormActions>
      {isCreating ? (
        <Typography.Paragraph type="secondary" style={{ marginTop: token.margin, marginBottom: 0 }}>
          {t('userProfile.createHint')}
        </Typography.Paragraph>
      ) : null}
      <UnsavedChangesDialog
        open={leaveDialogOpen}
        saving={saving}
        onSaveAndLeave={() => void saveFromDialog()}
        onLeave={onLeave}
        onStay={() => setLeaveDialogOpen(false)}
      />
    </Form>
  );
}
