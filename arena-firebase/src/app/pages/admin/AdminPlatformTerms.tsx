import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadAllPlatformTerms from '@/actions/loadAllPlatformTerms';
import publishPlatformTerms from '@/actions/publishPlatformTerms';
import PageHeader from '@/app/components/PageHeader';
import TermsVersionEditor from '@/app/components/TermsVersionEditor';
import type { PlatformTerms } from '@/app/lib/types';

export default function AdminPlatformTerms() {
  const [versions, loading, , refresh]: [PlatformTerms[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadAllPlatformTerms, []);
  const [publish, publishing] = useMutateAction(publishPlatformTerms);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Terms & Conditions"
        description="Edit and publish the general Terms & Conditions and responsible-play disclosure shown across the platform."
      />
      <TermsVersionEditor
        versions={versions ?? []}
        loading={loading}
        publishing={publishing}
        onPublish={async content => {
          await publish({ content });
          await refresh();
        }}
      />
    </div>
  );
}
