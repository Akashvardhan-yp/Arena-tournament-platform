import { useLoadAction } from '@arena/firebase-data';
import loadActiveSocialMediaAccounts from '@/actions/loadActiveSocialMediaAccounts';
import PageHeader from '@/app/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ExternalLink } from 'lucide-react';
import { getSocialPlatformIcon, getSocialActionLabel } from '@/app/lib/socialPlatforms';
import type { SocialMediaAccount } from '@/app/lib/types';

export default function SocialMedia() {
  const [rows, loading] = useLoadAction(loadActiveSocialMediaAccounts, [], {});
  const accounts: SocialMediaAccount[] = rows ?? [];

  return (
    <div className="mx-auto max-w-3xl p-4 md:p-8">
      <PageHeader
        title="Social Media & Networks"
        description="Follow EsportsArena across your favorite platforms."
      />

      {loading && <p className="text-sm text-muted-foreground">Loading accounts...</p>}

      <div className="space-y-4">
        {accounts.map(account => {
          const Icon = getSocialPlatformIcon(account.platform);
          return (
            <Card key={account.id}>
              <CardContent className="flex items-center gap-4 p-5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-3">
                    {account.logo_url ? (
                      <img
                        src={account.logo_url}
                        alt={account.platform}
                        className="h-10 w-10 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-500 to-purple-600 text-white">
                        <Icon className="h-5 w-5" />
                      </div>
                    )}
                    <p className="truncate font-semibold">{account.platform}</p>
                  </div>
                  {account.description && (
                    <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">{account.description}</p>
                  )}
                </div>
                <div className="flex shrink-0 flex-col gap-2">
                  <Button
                    asChild
                    size="sm"
                    className="border-none bg-brand-gradient text-white shadow-brand hover:opacity-90"
                  >
                    <a href={account.profile_url} target="_blank" rel="noopener noreferrer">
                      {getSocialActionLabel(account.platform)} <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                    </a>
                  </Button>
                  {account.website_url && (
                    <Button
                      asChild
                      size="sm"
                      variant="outline"
                      className="border-fuchsia-300 text-fuchsia-700 hover:bg-fuchsia-50"
                    >
                      <a href={account.website_url} target="_blank" rel="noopener noreferrer">
                        Explore <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                      </a>
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
        {accounts.length === 0 && !loading && (
          <p className="text-sm text-muted-foreground">No social accounts yet. Check back soon!</p>
        )}
      </div>
    </div>
  );
}
