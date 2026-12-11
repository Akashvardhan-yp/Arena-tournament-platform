import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import { toast } from 'sonner';
import EditableListCard, { type EditableListRow } from '@/app/landing/admin/EditableListCard';
import loadFaqItems from '@/actions/loadSiteFaqItems';
import insertFaqItem from '@/actions/insertSiteFaqItem';
import updateFaqItem from '@/actions/updateSiteFaqItem';
import deleteFaqItem from '@/actions/deleteSiteFaqItem';

function FaqSection() {
  const [rows, , , reload] = useLoadAction(loadFaqItems, [], { onlyActive: false });
  const [insert] = useMutateAction(insertFaqItem);
  const [update] = useMutateAction(updateFaqItem);
  const [remove] = useMutateAction(deleteFaqItem);

  const items = (rows as EditableListRow[]) ?? [];

  return (
    <EditableListCard
      title="Frequently asked questions"
      rows={items}
      fields={[
        { key: 'question', placeholder: 'Question' },
        { key: 'answer', placeholder: 'Answer' },
      ]}
      onInsert={async values => {
        await insert({ question: values.question ?? '', answer: values.answer ?? '', sortOrder: items.length, isActive: true });
        await reload();
        toast.success('FAQ added');
      }}
      onUpdate={async row => {
        await update({
          id: row.id,
          question: row.question,
          answer: row.answer,
          sortOrder: row.sort_order,
          isActive: row.is_active,
        });
        await reload();
        toast.success('FAQ saved');
      }}
      onDelete={async id => {
        await remove({ id });
        await reload();
        toast.success('FAQ removed');
      }}
    />
  );
}

export default FaqSection;
