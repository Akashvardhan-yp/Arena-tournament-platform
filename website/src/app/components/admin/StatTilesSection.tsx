import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import { toast } from 'sonner';
import EditableListCard, { type EditableListRow } from '@/app/components/admin/EditableListCard';
import loadStatTiles from '@/actions/loadStatTiles';
import insertStatTile from '@/actions/insertStatTile';
import updateStatTile from '@/actions/updateStatTile';
import deleteStatTile from '@/actions/deleteStatTile';

function StatTilesSection() {
  const [rows, , , reload] = useLoadAction(loadStatTiles, [], { onlyActive: false });
  const [insert] = useMutateAction(insertStatTile);
  const [update] = useMutateAction(updateStatTile);
  const [remove] = useMutateAction(deleteStatTile);

  const stats = (rows as EditableListRow[]) ?? [];

  return (
    <EditableListCard
      title="Stats strip"
      description="Big numbers shown under the hero, e.g. 10,000+ Players, 500+ Tournaments."
      rows={stats}
      fields={[
        { key: 'value', placeholder: 'Value (e.g. 10,000+)' },
        { key: 'label', placeholder: 'Label' },
      ]}
      onInsert={async values => {
        await insert({ value: values.value ?? '', label: values.label ?? '', sortOrder: stats.length, isActive: true });
        await reload();
        toast.success('Stat added');
      }}
      onUpdate={async row => {
        await update({
          id: row.id,
          value: row.value,
          label: row.label,
          sortOrder: row.sort_order,
          isActive: row.is_active,
        });
        await reload();
        toast.success('Stat saved');
      }}
      onDelete={async id => {
        await remove({ id });
        await reload();
        toast.success('Stat removed');
      }}
    />
  );
}

export default StatTilesSection;
