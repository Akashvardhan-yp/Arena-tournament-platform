import { useEffect, useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Loader2 } from 'lucide-react';
import loadContactInfo from '@/actions/loadContactInfo';
import saveContactInfo from '@/actions/saveContactInfo';
import type { ContactInfo } from '@/app/landing/types';

function ContactInfoSection() {
  const [rows, loading, , reload] = useLoadAction(loadContactInfo, [], {});
  const [save, saving] = useMutateAction(saveContactInfo);
  const [draft, setDraft] = useState<ContactInfo | null>(null);

  const contact = ((rows as ContactInfo[]) ?? [])[0] ?? null;

  useEffect(() => {
    if (contact && !draft) {
      setDraft(contact);
    }
  }, [contact, draft]);

  if (loading || !draft) {
    return (
      <Card>
        <CardContent className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading contact info…
        </CardContent>
      </Card>
    );
  }

  const handleSave = async () => {
    await save({
      id: draft.id,
      supportEmail: draft.support_email,
      supportPhone: draft.support_phone,
      addressLine: draft.address_line,
    });
    await reload();
    toast.success('Contact info saved');
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Contact & footer info</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <Label>Support email</Label>
          <Input value={draft.support_email} onChange={e => setDraft({ ...draft, support_email: e.target.value })} />
        </div>
        <div className="space-y-1.5">
          <Label>Support phone</Label>
          <Input value={draft.support_phone} onChange={e => setDraft({ ...draft, support_phone: e.target.value })} />
        </div>
        <div className="space-y-1.5">
          <Label>Address</Label>
          <Input value={draft.address_line} onChange={e => setDraft({ ...draft, address_line: e.target.value })} />
        </div>

        <Button onClick={handleSave} disabled={saving} className="bg-brand-gradient text-white shadow-brand hover:opacity-90">
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Save contact info
        </Button>
      </CardContent>
    </Card>
  );
}

export default ContactInfoSection;
