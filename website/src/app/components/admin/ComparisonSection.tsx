import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import { toast } from 'sonner';
import EditableListCard, { type EditableListRow } from '@/app/components/admin/EditableListCard';
import loadRecommendedFeatures from '@/actions/loadRecommendedFeatures';
import insertRecommendedFeature from '@/actions/insertRecommendedFeature';
import updateRecommendedFeature from '@/actions/updateRecommendedFeature';
import deleteRecommendedFeature from '@/actions/deleteRecommendedFeature';
import loadOtherPlatformsDrawbacks from '@/actions/loadOtherPlatformsDrawbacks';
import insertOtherPlatformsDrawback from '@/actions/insertOtherPlatformsDrawback';
import updateOtherPlatformsDrawback from '@/actions/updateOtherPlatformsDrawback';
import deleteOtherPlatformsDrawback from '@/actions/deleteOtherPlatformsDrawback';

function ComparisonSection() {
  const [recRows, , , reloadRec] = useLoadAction(loadRecommendedFeatures, [], { onlyActive: false });
  const [insertRec] = useMutateAction(insertRecommendedFeature);
  const [updateRec] = useMutateAction(updateRecommendedFeature);
  const [removeRec] = useMutateAction(deleteRecommendedFeature);

  const [drawRows, , , reloadDraw] = useLoadAction(loadOtherPlatformsDrawbacks, [], { onlyActive: false });
  const [insertDraw] = useMutateAction(insertOtherPlatformsDrawback);
  const [updateDraw] = useMutateAction(updateOtherPlatformsDrawback);
  const [removeDraw] = useMutateAction(deleteOtherPlatformsDrawback);

  const recommended = (recRows as EditableListRow[]) ?? [];
  const drawbacks = (drawRows as EditableListRow[]) ?? [];

  return (
    <div className="space-y-4">
      <EditableListCard
        title="Why choose us: recommended features"
        description="Points shown in the 'us' column of the comparison."
        rows={recommended}
        fields={[{ key: 'label', placeholder: 'Feature' }]}
        onInsert={async values => {
          await insertRec({ label: values.label ?? '', sortOrder: recommended.length, isActive: true });
          await reloadRec();
          toast.success('Feature added');
        }}
        onUpdate={async row => {
          await updateRec({ id: row.id, label: row.label, sortOrder: row.sort_order, isActive: row.is_active });
          await reloadRec();
          toast.success('Feature saved');
        }}
        onDelete={async id => {
          await removeRec({ id });
          await reloadRec();
          toast.success('Feature removed');
        }}
      />

      <EditableListCard
        title="Why choose us: other platforms' drawbacks"
        description="Points shown in the 'other platforms' column of the comparison."
        rows={drawbacks}
        fields={[{ key: 'label', placeholder: 'Drawback' }]}
        onInsert={async values => {
          await insertDraw({ label: values.label ?? '', sortOrder: drawbacks.length, isActive: true });
          await reloadDraw();
          toast.success('Drawback added');
        }}
        onUpdate={async row => {
          await updateDraw({ id: row.id, label: row.label, sortOrder: row.sort_order, isActive: row.is_active });
          await reloadDraw();
          toast.success('Drawback saved');
        }}
        onDelete={async id => {
          await removeDraw({ id });
          await reloadDraw();
          toast.success('Drawback removed');
        }}
      />
    </div>
  );
}

export default ComparisonSection;
