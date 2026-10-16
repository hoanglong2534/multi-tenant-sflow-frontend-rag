/**
 * Khối chú thích ở hồ sơ nhân viên khi người này đang làm trưởng một hoặc nhiều đơn vị: nhắc rằng đơn của nhân viên trong
 * đơn vị sẽ đi về người này ở các bước duyệt theo cây tổ chức, kèm nút đổi trưởng đơn vị (mở popup sửa đơn vị).
 */
import { Alert, Button, Flex, theme } from 'antd';
import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { usePermission } from '@/hooks/usePermission';

import { useDepartmentTree, useOrgLevels } from '../api/organizationQueries';
import type { ManagedDepartment } from '../types/user';

import { findById } from './departmentTree';
import { DepartmentFormModal } from './DepartmentFormModal';

/** Props của `ManagedDepartmentsNote`. */
interface ManagedDepartmentsNoteProps {
  /** Các đơn vị người này đang làm trưởng; rỗng thì không hiện gì. */
  departments: ManagedDepartment[];
}

/** Chú thích vị trí trưởng đơn vị kèm nút đổi trưởng. */
export function ManagedDepartmentsNote({ departments }: ManagedDepartmentsNoteProps) {
  const { t } = useTranslation('c_org');
  const { token } = theme.useToken();
  const canEditOrg = usePermission('ORG_EDIT');
  const [editingId, setEditingId] = useState<number | null>(null);
  const tree = useDepartmentTree().data ?? [];
  const levels = useOrgLevels().data ?? [];
  if (departments.length === 0) return null;

  const editing = findById(tree, editingId);
  return (
    <>
      <Alert
        type="info"
        showIcon
        data-testid="managed-departments"
        message={
          <Flex vertical gap={token.marginXS}>
            {departments.map((department) => (
              <Flex key={department.id} justify="space-between" align="center" gap={token.marginSM} wrap>
                <span>
                  <Trans t={t} i18nKey="userProfile.managerNote" values={{ name: department.deptName, n: department.memberCount }} components={{ b: <b /> }} />
                </span>
                {canEditOrg ? (
                  <Button size="small" type="link" onClick={() => setEditingId(department.id)}>
                    {t('userProfile.changeManager')}
                  </Button>
                ) : null}
              </Flex>
            ))}
          </Flex>
        }
      />
      <DepartmentFormModal
        open={editing !== null}
        department={editing}
        defaultParentId={editing?.parent?.id ?? null}
        tree={tree}
        levels={levels}
        onClose={() => setEditingId(null)}
        onSaved={() => setEditingId(null)}
      />
    </>
  );
}
