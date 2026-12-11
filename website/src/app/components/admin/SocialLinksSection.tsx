import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import { toast } from 'sonner';
import EditableListCard, { type EditableListRow } from '@/app/components/admin/EditableListCard';
import loadSocialLinks from '@/actions/loadSocialLinks';
import insertSocialLink from '@/actions/insertSocialLink';
import updateSocialLink from '@/actions/updateSocialLink';
import deleteSocialLink from '@/actions/deleteSocialLink';

function SocialLinksSection() {
  const [rows, , , reload] = useLoadAction(loadSocialLinks, [], { onlyActive: false });
  const [insert] = useMutateAction(insertSocialLink);
  const [update] = useMutateAction(updateSocialLink);
  const [remove] = useMutateAction(deleteSocialLink);

  const links = (rows as EditableListRow[]) ?? [];

  return (
    <EditableListCard
      title="Social links"
      description="Platform names: discord, youtube, instagram, twitter/x, facebook, twitch."
      rows={links}
      fields={[
        { key: 'platform', placeholder: 'Platform' },
        { key: 'url', placeholder: 'URL' },
      ]}
      onInsert={async values => {
        await insert({ platform: values.platform ?? '', url: values.url ?? '', sortOrder: links.length, isActive: true });
        await reload();
        toast.success('Social link added');
      }}
      onUpdate={async row => {
        await update({
          id: row.id,
          platform: row.platform,
          url: row.url,
          sortOrder: row.sort_order,
          isActive: row.is_active,
        });
        await reload();
        toast.success('Social link saved');
      }}
      onDelete={async id => {
        await remove({ id });
        await reload();
        toast.success('Social link removed');
      }}
    />
  );
}

export default SocialLinksSection;
