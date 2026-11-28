/**
 * Chế độ sửa của trang Tải lên và phân quyền tài liệu: sửa tên, mô tả, phạm vi được đọc (thu hẹp phạm vi phải xác
 * nhận) và thay tệp — bản cũ vẫn dùng được tới khi bản mới xử lý xong.
 */
import { Alert, App, Button, Flex, Form, Input, Progress, theme, Typography } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { MessageText } from '@/components/feedback/MessageText';
import { useNotify } from '@/components/feedback/useNotify';
import { FormErrorAlert } from '@/components/form/FormErrorAlert';
import { useServerFieldErrors } from '@/components/form/useServerFieldErrors';
import { UnsavedChangesDialog } from '@/components/modal/UnsavedChangesDialog';
import { SectionCard } from '@/components/page/SectionCard';
import { FileDropInput } from '@/components/upload/FileDropInput';
import { useAppNavigate } from '@/hooks/useAppNavigate';
import { useTenantScreenPath } from '@/hooks/useTenantScreenPath';
import { useDirectoryDepartmentTree, useDirectoryRoles } from '@/lib/directory/orgDirectoryQueries';
import {
  DOC_DESCRIPTION_MAX,
  DOC_NAME_MAX,
  DOC_NAME_MIN,
  KNOWLEDGE_EXTENSIONS,
  KNOWLEDGE_MAX_FILE_BYTES,
  KNOWLEDGE_MAX_PDF_PAGES,
  inspectKnowledgeFile,
} from '@/lib/knowledge/fileRules';
import type { DirectoryDepartment } from '@/types/directory';
import { BYTES_PER_MB } from '@/utils/file/fileSize';

import { useReplaceFile, useSaveDocument } from '../api/knowledgeQueries';
import { ScopeFields, type ScopeFormValues } from './ScopeFields';
import type { KnowledgeDetail, KnowledgeScopeInput } from '../types/knowledge';
import { isNarrowing, isSameScope, toScopeInput } from '../utils/knowledgeScope';
import { isBusy } from '../utils/knowledgeStatus';
import { TYPE_LIST, type Problem, problemOf } from '../utils/uploadChecks';
import { ErrorLine } from './UploadErrorLine';

/** Tìm tên đơn vị trong cây. */
function departmentName(tree: readonly DirectoryDepartment[], id: number | null | undefined): string {
  for (const node of tree) {
    if (node.id === id) return node.deptName;
    const below = departmentName(node.children, id);
    if (below) return below;
  }
  return '';
}

/** Giá trị biểu mẫu của chế độ sửa. */
interface EditFormValues extends ScopeFormValues {
  /** Tên tài liệu. */
  docName: string;
  /** Mô tả ngắn; bỏ trống được. */
  description?: string | null;
}

/** Khối thay tệp: chọn một tệp mới, kiểm theo nội dung thật, tải lên và xử lý lại. */
function ReplaceFileSection({ document, onReplaced }: { document: KnowledgeDetail; onReplaced: () => void }) {
  const { t } = useTranslation('i_assistant');
  const { token } = theme.useToken();
  const notify = useNotify();
  const [searchParams] = useSearchParams();
  const replace = useReplaceFile();
  const [file, setFile] = useState<File | undefined>();
  const [problem, setProblem] = useState<Problem | null>(null);
  const [progress, setProgress] = useState(0);
  const sectionRef = useRef<HTMLDivElement>(null);
  const busy = isBusy(document);
  const openedForReplace = searchParams.get('replace') === '1';

  useEffect(() => {
    if (openedForReplace) sectionRef.current?.scrollIntoView({ block: 'center' });
  }, [openedForReplace]);

  const choose = (chosen: File | undefined) => {
    setFile(chosen);
    setProblem(null);
    replace.reset();
    if (!chosen) return;
    void inspectKnowledgeFile(chosen, chosen.name).then((inspection) =>
      setProblem(problemOf(t, chosen, inspection)),
    );
  };

  const submit = () => {
    if (!file) return;
    setProgress(0);
    replace.mutate(
      { id: document.id, file, onProgress: setProgress },
      {
        onSuccess: () => {
          notify.show({ code: 'MSG-132', params: { n: 1 } });
          onReplaced();
        },
      },
    );
  };

  return (
    <div ref={sectionRef} id="replace-file">
      <SectionCard title={t('edit.replaceTitle')}>
        <Flex vertical gap={token.marginSM}>
          <Typography.Text type="secondary">{t('edit.replaceHint')}</Typography.Text>
          <FileDropInput
            id="knowledge-replace-file"
            value={file}
            onChange={choose}
            onReject={(_reason, rejected) => {
              setFile(undefined);
              setProblem({
                code: 'MSG-84',
                params: {
                  danhSachDuoi: TYPE_LIST,
                  n: KNOWLEDGE_MAX_FILE_BYTES / BYTES_PER_MB,
                  duoiThat: rejected.name.split('.').pop() ?? '?',
                  kichThuocThat: (rejected.size / BYTES_PER_MB).toFixed(1),
                },
              });
            }}
            extensions={KNOWLEDGE_EXTENSIONS}
            maxBytes={KNOWLEDGE_MAX_FILE_BYTES}
            disabled={busy || replace.isPending}
            title={t('upload.dropTitleOne')}
            hint={t('upload.dropHintOne', {
              types: TYPE_LIST,
              fileMb: KNOWLEDGE_MAX_FILE_BYTES / BYTES_PER_MB,
              pages: KNOWLEDGE_MAX_PDF_PAGES,
            })}
          />
          {problem ? (
            <Alert
              type="error"
              showIcon
              message={<MessageText code={problem.code} params={problem.params} />}
            />
          ) : null}
          {replace.error ? (
            <Alert type="error" showIcon message={<ErrorLine error={replace.error} />} />
          ) : null}
          {replace.isPending ? <Progress percent={progress} size="small" /> : null}
          <Flex justify="flex-end">
            <Button
              type="primary"
              disabled={!file || problem !== null || busy}
              loading={replace.isPending}
              onClick={submit}
            >
              {t('edit.replaceSubmit')}
            </Button>
          </Flex>
        </Flex>
      </SectionCard>
    </div>
  );
}

/** Chế độ sửa một tài liệu. */
export function EditMode({ document }: { document: KnowledgeDetail }) {
  const { t } = useTranslation(['i_assistant', 'common']);
  const { token } = theme.useToken();
  const { modal } = App.useApp();
  const navigate = useAppNavigate();
  const screenPath = useTenantScreenPath();
  const [form] = Form.useForm<EditFormValues>();
  const save = useSaveDocument();
  const applyFieldErrors = useServerFieldErrors(form);
  const departments = useDirectoryDepartmentTree();
  const roles = useDirectoryRoles();
  const [leaveOpen, setLeaveOpen] = useState(false);
  const busy = isBusy(document);
  const detailPath = screenPath('SCR-67', { documentId: document.id });
  const initialScope = toScopeInput(document.scope);

  /** Tên phạm vi mới để điền vào câu hỏi xác nhận thu hẹp. */
  const scopeName = (scope: KnowledgeScopeInput) => {
    if (scope.scopeType === 'DEPARTMENT')
      return t('scope.departmentName', { name: departmentName(departments.data ?? [], scope.scopeDeptId) });
    if (scope.scopeType === 'ROLE')
      return t('scope.roleName', {
        name: roles.data?.find((role) => role.id === scope.scopeRoleId)?.roleName ?? '',
      });
    return t('scope.ALL');
  };

  /** Lưu phần đã đổi; thu hẹp phạm vi thì hỏi xác nhận trước. @returns `true` khi lưu xong hoặc không có gì để lưu. */
  const submit = async (): Promise<boolean> => {
    const values = await form.validateFields().catch(() => null);
    if (!values) return false;
    const info = { docName: values.docName.trim(), description: values.description?.trim() || null };
    const infoChanged = info.docName !== document.docName || info.description !== document.description;
    const nextScope: KnowledgeScopeInput = {
      scopeType: values.scopeType,
      scopeDeptId: values.scopeType === 'DEPARTMENT' ? (values.scopeDeptId ?? null) : null,
      scopeRoleId: values.scopeType === 'ROLE' ? (values.scopeRoleId ?? null) : null,
    };
    const scopeChanged = !isSameScope(initialScope, nextScope);
    if (!infoChanged && !scopeChanged) {
      navigate(detailPath);
      return true;
    }
    if (scopeChanged && isNarrowing(initialScope, nextScope, departments.data ?? [])) {
      const confirmed = await modal.confirm({
        title: t('edit.narrowTitle'),
        content: (
          <MessageText
            code="MSG-131"
            params={{ tenTaiLieu: document.docName, phamViMoi: scopeName(nextScope) }}
          />
        ),
        okText: t('edit.narrowConfirm'),
        cancelText: t('common:action.cancel'),
      });
      if (!confirmed) return false;
    }
    try {
      await save.mutateAsync({
        id: document.id,
        info: infoChanged ? info : null,
        scope: scopeChanged ? nextScope : null,
      });
    } catch (error) {
      // Lỗi chung hiện ở đầu biểu mẫu qua `save.error`; lỗi từng ô hiện ngay dưới ô
      applyFieldErrors(error);
      return false;
    }
    navigate(detailPath);
    return true;
  };

  const cancel = () => (form.isFieldsTouched() ? setLeaveOpen(true) : navigate(detailPath));

  return (
    <Flex vertical gap={token.marginMD}>
      {busy ? (
        <Alert
          type="info"
          showIcon
          message={<MessageText code="MSG-136" params={{ tenTaiLieu: document.docName }} />}
        />
      ) : null}
      <SectionCard title={t('edit.infoTitle')}>
        <Form<EditFormValues>
          form={form}
          layout="vertical"
          disabled={busy}
          initialValues={{
            docName: document.docName,
            description: document.description,
            scopeType: initialScope.scopeType,
            scopeDeptId: initialScope.scopeDeptId,
            scopeRoleId: initialScope.scopeRoleId,
          }}
        >
          <FormErrorAlert error={save.error} />
          <Form.Item
            name="docName"
            label={t('edit.docName')}
            extra={t('edit.docNameHint')}
            rules={[
              {
                required: true,
                whitespace: true,
                min: DOC_NAME_MIN,
                max: DOC_NAME_MAX,
                message: t('upload.nameRule', { min: DOC_NAME_MIN, max: DOC_NAME_MAX }),
              },
            ]}
          >
            <Input maxLength={DOC_NAME_MAX} />
          </Form.Item>
          <Form.Item name="description" label={t('edit.descriptionLabel')}>
            <Input.TextArea maxLength={DOC_DESCRIPTION_MAX} showCount autoSize={{ minRows: 2, maxRows: 6 }} />
          </Form.Item>
          <ScopeFields label={t('edit.scopeTitle')} disabled={busy} />
          <Flex justify="flex-end" gap={token.marginSM} style={{ marginTop: token.marginMD }}>
            <Button onClick={cancel} disabled={false}>
              {t('common:action.cancel')}
            </Button>
            <Button type="primary" loading={save.isPending} onClick={() => void submit()}>
              {t('common:action.save')}
            </Button>
          </Flex>
        </Form>
      </SectionCard>
      <ReplaceFileSection document={document} onReplaced={() => navigate(detailPath)} />
      <UnsavedChangesDialog
        open={leaveOpen}
        saving={save.isPending}
        onStay={() => setLeaveOpen(false)}
        onLeave={() => navigate(detailPath)}
        onSaveAndLeave={() => {
          void submit().then((saved) => {
            if (!saved) setLeaveOpen(false);
          });
        }}
      />
    </Flex>
  );
}
