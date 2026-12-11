import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadAllPartnerProgramTerms from '@/actions/loadAllPartnerProgramTerms';
import publishPartnerProgramTerms from '@/actions/publishPartnerProgramTerms';
import PageHeader from '@/app/components/PageHeader';
import TermsVersionEditor from '@/app/components/TermsVersionEditor';
import type { PartnerProgramTerms } from '@/app/lib/types';

export default function AdminPartnerProgramTerms() {
  const [versions, loading, , refresh]: [PartnerProgramTerms[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadAllPartnerProgramTerms, []);
  const [publish, publishing] = useMutateAction(publishPartnerProgramTerms);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Partner Program Terms"
        description="Edit and publish new versions of the terms applicants must accept before applying."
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
