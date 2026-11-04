/**
 * Trang Trình dựng bố cục mẫu đơn, ba cột: kiểu trường (kéo hoặc bấm để thêm) · bố cục (kéo thả đổi thứ tự) · thuộc tính
 * trường đang chọn. Mọi thay đổi nằm trên trình duyệt tới khi bấm Lưu — lưu một lần cả bố cục. Trường đang được điều kiện
 * quy trình tham chiếu thì khoá mã và hỏi trước khi xoá. Sửa mẫu đơn đang dùng thì máy chủ tạo bản nháp phiên bản mới và
 * trang chuyển sang bản đó. Người chỉ được xem thấy bố cục chỉ đọc. Dữ liệu lấy qua hook ở formQueries.ts.
 */
import { CheckCircleOutlined, WarningOutlined } from '@ant-design/icons';
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { Alert, App, Button, Card, Empty, Flex, Input, Space, theme, Typography } from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useSearchParams } from 'react-router';

import { DisabledReason } from '@/components/feedback/DisabledReason';
import { MessageText } from '@/components/feedback/MessageText';
import { QueryStateView } from '@/components/feedback/QueryStateView';
import { useNotify } from '@/components/feedback/useNotify';
import { UnsavedChangesDialog } from '@/components/modal/UnsavedChangesDialog';
import { PageContainer } from '@/components/page/PageContainer';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { usePermission } from '@/hooks/usePermission';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { isAppError } from '@/lib/api/envelope';
import { checkFieldDefinition, duplicateFieldKeys } from '@/lib/forms/fieldRules';
import type { FieldType } from '@/types/enums';
import { matchesQuery } from '@/utils/text/search';

import { useFieldReferences, useFormTemplate, useSaveFields } from '../api/formQueries';
import { CANVAS_DROP_ID, FieldCanvas } from '../components/FieldCanvas';
import { FieldPalette, PALETTE_PREFIX } from '../components/FieldPalette';
import { FieldPropertiesForm, type PendingCommit } from '../components/FieldPropertiesForm';
import { FieldPropertiesModal } from '../components/FieldPropertiesModal';
import { FieldReferencesModal } from '../components/FieldReferencesModal';
import { FormEditorHeader, type FormEditorStep } from '../components/FormEditorHeader';
import { PublishFormModal } from '../components/PublishFormModal';
import type { FieldReference, FormDetail, FormSaveResult } from '../types/form';
import { conditionText } from '../utils/conditionText';
import { announceDraftCreated } from '../utils/draftNotice';
import {
  duplicateDraftField,
  keysOf,
  newDraftField,
  serverErrorsToMap,
  toDefinitions,
  toDraftFields,
  type DraftField,
  type FieldErrorMap,
} from '../utils/fieldDraft';

/** Có nhiều hơn số trường này thì hiện ô tìm nhanh trên cột bố cục. */
const SEARCH_THRESHOLD = 15;
/** Bề rộng cột kiểu trường. */
const PALETTE_WIDTH = 200;
/** Bề rộng cột thuộc tính. */
const PROPERTIES_WIDTH = 340;
/** Kéo quá số điểm ảnh này mới tính là kéo — nhấp chuột vẫn là bấm. */
const DRAG_DISTANCE = 6;
/** Tham số địa chỉ: mở hộp xuất bản ngay khi vào trang (sau khi lưu chuyển sang bản nháp mới). */
const PUBLISH_PARAM = 'publish';
/** Tham số địa chỉ: chọn sẵn trường có mã này (quay lại từ trang xem trước). */
const FIELD_PARAM = 'field';

/** Đọc khoá mẫu đơn trên địa chỉ trang; `null` khi khoá sai. */
function parseId(raw: string | undefined): number | null {
  const id = Number.parseInt(raw ?? '', 10);
  return Number.isInteger(id) ? id : null;
}

/** Kiểm cả bố cục trên trình duyệt trước khi gửi: lỗi từng trường và mã trùng. */
function validateLocally(fields: DraftField[]): FieldErrorMap {
  const errors: FieldErrorMap = {};
  const duplicates = duplicateFieldKeys(fields);
  for (const field of fields) {
    const properties = checkFieldDefinition(field).map((error) => error.property);
    if (duplicates.has(field.fieldKey)) properties.push('fieldKey');
    if (properties.length > 0) errors[field.uid] = properties;
  }
  return errors;
}

/** Số ô sai trong bảng lỗi. */
function countErrors(errors: FieldErrorMap): number {
  return Object.values(errors).reduce((total, properties) => total + properties.length, 0);
}

/** Thanh dưới cùng: số trường, mã có trùng không, chỉ báo chưa lưu và các nút. */
function BuilderFooter(props: {
  fields: DraftField[];
  dirty: boolean;
  saving: boolean;
  editable: boolean;
  showPublish: boolean;
  onPreview: () => void;
  onSave: () => void;
  onPublish: () => void;
}) {
  const { t } = useTranslation(['d_form', 'common']);
  const { token } = theme.useToken();
  const hasDuplicates = duplicateFieldKeys(props.fields).size > 0;
  return (
    <Card size="small" style={{ position: 'sticky', bottom: 0, zIndex: 2, marginTop: token.margin }}>
      <Flex justify="space-between" align="center" wrap gap={token.marginSM}>
        <Space size="middle">
          <Typography.Text data-testid="field-total">{t('builder.fieldTotal', { n: props.fields.length })}</Typography.Text>
          {hasDuplicates ? (
            <Typography.Text type="danger">
              <WarningOutlined aria-hidden /> {t('builder.keysDuplicate')}
            </Typography.Text>
          ) : (
            <Typography.Text type="success">
              <CheckCircleOutlined aria-hidden /> {t('builder.keysUnique')}
            </Typography.Text>
          )}
          {props.dirty ? (
            <Typography.Text type="warning" data-testid="unsaved-indicator">
              {t('builder.unsaved')}
            </Typography.Text>
          ) : null}
        </Space>
        <Space>
          <Button disabled={props.fields.length === 0} onClick={props.onPreview}>
            {t('builder.preview')}
          </Button>
          {props.editable && props.dirty ? (
            <Button type="primary" loading={props.saving} onClick={props.onSave}>
              {t('common:action.save')}
            </Button>
          ) : null}
          {props.editable && !props.dirty ? (
            <DisabledReason reason={t('builder.nothingToSave')}>
              <Button type="primary" disabled>
                {t('common:action.save')}
              </Button>
            </DisabledReason>
          ) : null}
          {props.showPublish ? <Button onClick={props.onPublish}>{t('builder.publish')}</Button> : null}
        </Space>
      </Flex>
    </Card>
  );
}

/** Trình dựng — tách khỏi trang để dựng lại trạng thái khi chuyển sang phiên bản khác. */
function Builder({ detail }: { detail: FormDetail }) {
  const { t } = useTranslation(['d_form', 'common']);
  const { token } = theme.useToken();
  const { modal } = App.useApp();
  const notify = useNotify();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const [searchParams] = useSearchParams();
  const canEdit = usePermission('FORM_EDIT');
  const canPublish = usePermission('FORM_PUBLISH');
  const save = useSaveFields();
  const isLatest = detail.id === detail.latestVersionId;
  const editable = canEdit && isLatest;

  const [fields, setFields] = useState<DraftField[]>(() => toDraftFields(detail.fields));
  const [selectedUid, setSelectedUid] = useState<string | null>(() => {
    const wanted = searchParams.get(FIELD_PARAM);
    return fields.find((field) => field.fieldKey === wanted)?.uid ?? null;
  });
  const [dirty, setDirty] = useState(false);
  // Cột thuộc tính đang có thay đổi chưa bấm Áp dụng — cũng tính là chưa lưu
  const [hasPending, setHasPending] = useState(false);
  const commitRef = useRef<(() => Promise<PendingCommit>) | null>(null);
  const [errors, setErrors] = useState<FieldErrorMap>({});
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<DraftField | null>(null);
  const [leaveTarget, setLeaveTarget] = useState<string | null>(null);
  const [publishOpen, setPublishOpen] = useState(searchParams.get(PUBLISH_PARAM) === '1');
  const [search, setSearch] = useState('');

  // Tham chiếu tra theo mã đã lưu của trường — trường mới chưa lưu thì chưa ai tham chiếu
  const savedKeyById = useMemo(() => new Map(detail.fields.map((field) => [field.id, field.fieldKey])), [detail.fields]);
  const savedKeys = useMemo(() => detail.fields.map((field) => field.fieldKey), [detail.fields]);
  const referencesByKey = useFieldReferences(detail.id, savedKeys, detail.workflow !== null);
  const referencesOf = (field: DraftField): FieldReference[] => {
    const savedKey = field.id === null ? undefined : savedKeyById.get(field.id);
    return savedKey ? (referencesByKey.get(savedKey) ?? []) : [];
  };

  // Còn thay đổi chưa lưu thì trình duyệt hỏi trước khi đóng thẻ hoặc tải lại trang
  const hasUnsaved = dirty || hasPending;
  useEffect(() => {
    if (!hasUnsaved) return undefined;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasUnsaved]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: DRAG_DISTANCE } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const isSearching = search.trim() !== '';
  const visibleFields = isSearching ? fields.filter((field) => matchesQuery(search, field.fieldLabel, field.fieldKey)) : fields;
  const selectedField = fields.find((field) => field.uid === selectedUid) ?? null;
  const editingField = fields.find((field) => field.uid === editingUid) ?? null;

  /** Đổi danh sách trường và đánh dấu có thay đổi chưa lưu. */
  const change = (next: DraftField[]) => {
    setFields(next);
    setDirty(true);
  };

  const applyField = (updated: DraftField) => {
    change(fields.map((field) => (field.uid === updated.uid ? updated : field)));
    setErrors(({ [updated.uid]: _removed, ...rest }) => rest);
  };

  /**
   * Áp dụng thay đổi đang dở ở cột thuộc tính trước khi đổi chọn, lưu hay rời trang.
   * @returns danh sách trường mới nhất; `null` khi thay đổi còn lỗi (cột thuộc tính đã báo lỗi, giữ nguyên trường đang chọn).
   */
  const commitPending = async (): Promise<DraftField[] | null> => {
    const result = commitRef.current ? await commitRef.current() : null;
    if (result === null) return fields;
    if (!result.ok) return null;
    const { updated } = result;
    if (updated === null) return fields;
    applyField(updated);
    return fields.map((field) => (field.uid === updated.uid ? updated : field));
  };

  /** Chọn một trường khác — áp dụng thay đổi đang dở của trường cũ trước. */
  const selectField = async (uid: string) => {
    if (uid === selectedUid) return;
    if (await commitPending()) setSelectedUid(uid);
  };

  /** Thêm trường theo kiểu ở vị trí cho trước (mặc định cuối) và chọn nó. */
  const addField = async (type: FieldType, index?: number) => {
    const base = await commitPending();
    if (!base) return;
    const field = newDraftField(type, t(`fieldType.${type}`), keysOf(base));
    const at = index ?? base.length;
    change([...base.slice(0, at), field, ...base.slice(at)]);
    setSelectedUid(field.uid);
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over) return;
    const activeId = String(active.id);
    if (activeId.startsWith(PALETTE_PREFIX)) {
      const type = activeId.slice(PALETTE_PREFIX.length) as FieldType;
      const overIndex = fields.findIndex((field) => field.uid === over.id);
      void addField(type, over.id === CANVAS_DROP_ID || overIndex < 0 ? undefined : overIndex);
      return;
    }
    if (active.id === over.id) return;
    const from = fields.findIndex((field) => field.uid === active.id);
    const to = fields.findIndex((field) => field.uid === over.id);
    if (from < 0 || to < 0) return;
    change(arrayMove(fields, from, to));
  };

  const duplicateField = async (uid: string) => {
    const base = await commitPending();
    if (!base) return;
    const index = base.findIndex((field) => field.uid === uid);
    const source = base[index];
    if (!source) return;
    const copy = duplicateDraftField(source, keysOf(base));
    change([...base.slice(0, index + 1), copy, ...base.slice(index + 1)]);
    setSelectedUid(copy.uid);
  };

  /** Bỏ trường khỏi bố cục (chưa lưu). */
  const removeField = (field: DraftField) => {
    change(fields.filter((candidate) => candidate.uid !== field.uid));
    if (selectedUid === field.uid) setSelectedUid(null);
    notify.show({ code: 'MSG-03', params: { tenDoiTuong: t('builder.deletedField', { name: field.fieldLabel }) } });
  };

  const requestDelete = (uid: string) => {
    const field = fields.find((candidate) => candidate.uid === uid);
    if (!field) return;
    if (referencesOf(field).length > 0) setDeleting(field);
    else removeField(field);
  };

  /**
   * Báo các điều kiện quy trình vừa mất trường — chúng sẽ bị đánh dấu lỗi ở trang điều kiện. Hộp của antd dựng ngoài bộ định
   * tuyến nên mỗi dòng là nút gọi chuyển trang, không phải liên kết.
   */
  const showBrokenConditions = (broken: FieldReference[]) => {
    const dialog = modal.warning({
      title: t('builder.brokenTitle', { n: broken.length }),
      okText: t('common:action.understood'),
      content: (
        <Flex vertical align="flex-start">
          {broken.map((item) => (
            <Button
              key={`${item.stepId}-${item.condition.fieldKey}-${item.condition.value}`}
              type="link"
              style={{ padding: 0, height: 'auto', whiteSpace: 'normal', textAlign: 'left' }}
              onClick={() => {
                dialog.destroy();
                navigate(screenPath('SCR-48', { workflowId: item.workflowId, stepId: item.stepId }));
              }}
            >
              {t('builder.brokenItem', { workflow: item.workflowName, step: item.stepOrder, stepName: item.stepName, condition: conditionText(item.condition, t) })}
            </Button>
          ))}
        </Flex>
      ),
    });
  };

  /** Lưu cả bố cục; trả kết quả hoặc `null` khi có lỗi (lỗi đã tô lên thẻ trường). */
  const persist = async (source: DraftField[] = fields): Promise<FormSaveResult | null> => {
    const localErrors = validateLocally(source);
    if (countErrors(localErrors) > 0) {
      setErrors(localErrors);
      setSelectedUid(Object.keys(localErrors)[0] ?? null);
      return null;
    }
    try {
      const saved = await save.mutateAsync({ id: detail.id, fields: toDefinitions(source) });
      setErrors({});
      setDirty(false);
      announceDraftCreated(saved, t);
      if (saved.brokenConditions?.length) showBrokenConditions(saved.brokenConditions);
      return saved;
    } catch (error) {
      if (isAppError(error)) {
        const serverErrors = serverErrorsToMap(error.fields.map((item) => item.key), source);
        setErrors(serverErrors);
        setSelectedUid(Object.keys(serverErrors)[0] ?? selectedUid);
      }
      return null;
    }
  };

  /** Sau khi lưu: cùng phiên bản thì nạp lại trường (có khoá mới); máy chủ tạo bản nháp mới thì chuyển sang bản đó. */
  const afterSave = (saved: FormSaveResult, extraQuery = '') => {
    if (saved.id !== detail.id) {
      navigate(`${screenPath('SCR-42', { formId: saved.id })}${extraQuery}`, { replace: true });
      return;
    }
    const selectedKey = selectedField?.fieldKey;
    const reloaded = toDraftFields(saved.fields);
    setFields(reloaded);
    setSelectedUid(reloaded.find((field) => field.fieldKey === selectedKey)?.uid ?? null);
    if (extraQuery) setPublishOpen(true);
  };

  const onSave = async () => {
    const current = await commitPending();
    if (!current) return;
    const saved = await persist(current);
    if (saved) afterSave(saved);
  };

  const onPublish = async () => {
    const current = await commitPending();
    if (!current) return;
    if (!dirty && current === fields) {
      setPublishOpen(true);
      return;
    }
    const saved = await persist(current);
    if (saved) afterSave(saved, `?${PUBLISH_PARAM}=1`);
  };

  /** Rời trang: áp dụng thay đổi đang dở, còn thay đổi chưa lưu thì hỏi trước. */
  const leaveTo = async (target: string) => {
    const current = await commitPending();
    if (!current) return;
    if (dirty || current !== fields) setLeaveTarget(target);
    else navigate(target);
  };

  const goToStep = (step: FormEditorStep) => {
    if (step === 'general') void leaveTo(screenPath('SCR-41', { formId: detail.id }));
    if (step === 'preview') void leaveTo(screenPath('SCR-43', { formId: detail.id }));
    if (step === 'publish') void onPublish();
  };

  const saveAndLeave = async () => {
    const target = leaveTarget;
    const saved = await persist();
    setLeaveTarget(null);
    if (!saved || !target) return;
    // Máy chủ chuyển sang bản nháp mới thì địa chỉ đích theo khoá cũ phải đổi sang khoá mới
    navigate(target.replace(`/forms/${detail.id}`, `/forms/${saved.id}`));
  };

  const errorCount = countErrors(errors);
  // Bản đang dùng chưa sửa gì thì không có gì để xuất bản; bản nháp và bản đã thu hồi (còn là bản mới nhất) thì có
  const showPublish = canPublish && isLatest && (detail.status !== 'PUBLISHED' || hasUnsaved);

  return (
    <>
      <FormEditorHeader form={detail} current="builder" onStepClick={goToStep} canPublish={canPublish} />
      {errorCount > 0 ? <Alert type="error" showIcon style={{ marginBottom: token.margin }} message={<MessageText code="MSG-58" params={{ n: errorCount }} />} /> : null}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <Flex gap={token.margin} align="flex-start">
          {editable ? (
            <Card size="small" style={{ width: PALETTE_WIDTH, flexShrink: 0, position: 'sticky', top: token.margin }}>
              <FieldPalette onAdd={(type) => void addField(type)} />
            </Card>
          ) : null}
          <Card size="small" style={{ flex: 1, minWidth: 0 }} title={t('builder.canvasTitle', { name: detail.formName, version: detail.version })}>
            {fields.length > SEARCH_THRESHOLD ? (
              <Input.Search allowClear placeholder={t('builder.search')} aria-label={t('builder.search')} value={search} onChange={(event) => setSearch(event.target.value)} style={{ marginBottom: token.marginSM }} />
            ) : null}
            <FieldCanvas
              fields={visibleFields}
              selectedUid={selectedUid}
              errors={errors}
              referencesOf={referencesOf}
              editable={editable && !isSearching}
              onSelect={(uid) => void selectField(uid)}
              onEdit={setEditingUid}
              onDuplicate={(uid) => void duplicateField(uid)}
              onDelete={requestDelete}
            />
          </Card>
          {editable ? (
            <Card size="small" style={{ width: PROPERTIES_WIDTH, flexShrink: 0 }} title={t('builder.propertiesTitle')}>
              {selectedField ? (
                <FieldPropertiesForm
                  key={selectedField.uid}
                  field={selectedField}
                  otherKeys={keysOf(fields, selectedField.uid)}
                  references={referencesOf(selectedField)}
                  serverErrors={errors[selectedField.uid] ?? []}
                  onApply={applyField}
                  commitRef={commitRef}
                  onPendingChange={setHasPending}
                />
              ) : (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('builder.noSelection')} />
              )}
            </Card>
          ) : null}
        </Flex>
      </DndContext>
      <BuilderFooter
        fields={fields}
        dirty={hasUnsaved}
        saving={save.isPending}
        editable={editable}
        showPublish={showPublish}
        onPreview={() => void leaveTo(screenPath('SCR-43', { formId: detail.id }))}
        onSave={() => void onSave()}
        onPublish={() => void onPublish()}
      />
      <FieldPropertiesModal
        field={editingField}
        otherKeys={keysOf(fields, editingField?.uid)}
        references={editingField ? referencesOf(editingField) : []}
        serverErrors={editingField ? (errors[editingField.uid] ?? []) : []}
        onApply={applyField}
        onClose={() => setEditingUid(null)}
      />
      <FieldReferencesModal
        field={deleting}
        references={deleting ? referencesOf(deleting) : []}
        onDeleteAnyway={() => {
          if (deleting) removeField(deleting);
          setDeleting(null);
        }}
        onEditConditions={(reference) => {
          setDeleting(null);
          void leaveTo(screenPath('SCR-48', { workflowId: reference.workflowId, stepId: reference.stepId }));
        }}
        onClose={() => setDeleting(null)}
      />
      <UnsavedChangesDialog
        open={leaveTarget !== null}
        saving={save.isPending}
        onSaveAndLeave={() => void saveAndLeave()}
        onLeave={() => {
          const target = leaveTarget;
          setLeaveTarget(null);
          setDirty(false);
          setHasPending(false);
          if (target) navigate(target);
        }}
        onStay={() => setLeaveTarget(null)}
      />
      <PublishFormModal formId={publishOpen ? detail.id : null} onClose={() => setPublishOpen(false)} />
    </>
  );
}

/** Trang trình dựng bố cục của một phiên bản mẫu đơn. */
export function FormBuilderPage() {
  const { formId } = useParams<{ formId: string }>();
  const form = useFormTemplate(parseId(formId));
  return (
    <PageContainer>
      <QueryStateView isLoading={form.isLoading} error={form.error} onRetry={() => void form.refetch()}>
        {form.data ? <Builder key={form.data.id} detail={form.data} /> : null}
      </QueryStateView>
    </PageContainer>
  );
}
