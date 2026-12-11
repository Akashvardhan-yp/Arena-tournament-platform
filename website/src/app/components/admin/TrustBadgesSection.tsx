import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import { toast } from 'sonner';
import EditableListCard, { type EditableListRow } from '@/app/components/admin/EditableListCard';
import loadTrustBadges from '@/actions/loadTrustBadges';
import insertTrustBadge from '@/actions/insertTrustBadge';
import updateTrustBadge from '@/actions/updateTrustBadge';
import deleteTrustBadge from '@/actions/deleteTrustBadge';

function TrustBadgesSection() {
  const [rows, , , reload] = useLoadAction(loadTrustBadges, [], { onlyActive: false });
  const [insert] = useMutateAction(insertTrustBadge);
  const [update] = useMutateAction(updateTrustBadge);
  const [remove] = useMutateAction(deleteTrustBadge);

  const badges = (rows as EditableListRow[]) ?? [];

  return (
    <EditableListCard
      title="Trust & credibility badges"
      description="Icon field uses lucide-react icon names (e.g. ShieldCheck, Zap, Award)."
      rows={badges}
      fields={[
        { key: 'icon', placeholder: 'Icon name' },
        { key: 'label', placeholder: 'Label' },
      ]}
      onInsert={async values => {
        await insert({ icon: values.icon ?? '', label: values.label ?? '', sortOrder: badges.length, isActive: true });
        await reload();
        toast.success('Badge added');
      }}
      onUpdate={async row => {
        await update({
          id: row.id,
          icon: row.icon,
          label: row.label,
          sortOrder: row.sort_order,
          isActive: row.is_active,
        });
        await reload();
        toast.success('Badge saved');
      }}
      onDelete={async id => {
        await remove({ id });
        await reload();
        toast.success('Badge removed');
      }}
    />
  );
}

export default TrustBadgesSection;
