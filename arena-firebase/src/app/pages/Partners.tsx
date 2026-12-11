import { useLoadAction } from '@arena/firebase-data';
import loadActivePartners from '@/actions/loadActivePartners';
import PageHeader from '@/app/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Handshake, ExternalLink } from 'lucide-react';
import type { Partner } from '@/app/lib/types';

export default function Partners() {
  const [rows, loading] = useLoadAction(loadActivePartners, [], {});
  const partners: Partner[] = rows ?? [];

  return (
    <div className="mx-auto max-w-3xl p-4 md:p-8">
      <PageHeader
        title="Partners & Sponsorship"
        description="Meet the brands and organizations supporting EsportsArena."
      />

      {loading && <p className="text-sm text-muted-foreground">Loading partners...</p>}

      <div className="space-y-4">
        {partners.map(partner => (
          <Card key={partner.id}>
            <CardContent className="flex items-center gap-4 p-5">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-3">
                  {partner.logo_url ? (
                    <img
                      src={partner.logo_url}
                      alt={partner.name}
                      className="h-10 w-10 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-500 to-purple-600 text-white">
                      <Handshake className="h-5 w-5" />
                    </div>
                  )}
                  <p className="truncate font-semibold">{partner.name}</p>
                </div>
                {partner.description && (
                  <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">{partner.description}</p>
                )}
              </div>
              <Button
                asChild
                size="sm"
                className="shrink-0 border-none bg-brand-gradient text-white shadow-brand hover:opacity-90"
              >
                <a href={partner.website_url} target="_blank" rel="noopener noreferrer">
                  Explore <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                </a>
              </Button>
            </CardContent>
          </Card>
        ))}
        {partners.length === 0 && !loading && (
          <p className="text-sm text-muted-foreground">No partners or sponsors yet. Check back soon!</p>
        )}
      </div>
    </div>
  );
}
