import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Radio, Trophy } from 'lucide-react';
import type { FeaturedTournament } from '@/app/lib/types';

type FeaturedTournamentSpotlightProps = {
  featured: FeaturedTournament | null;
  downloadAvailable?: boolean;
};

function FeaturedTournamentSpotlight({ featured, downloadAvailable = false }: FeaturedTournamentSpotlightProps) {
  if (!featured) return null;

  const percent = featured.players_capacity > 0 ? Math.min(100, Math.round((featured.players_joined / featured.players_capacity) * 100)) : 0;

  return (
    <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
      <Card className="overflow-hidden border-none bg-brand-gradient text-white shadow-brand">
        <CardContent className="grid gap-6 p-8 sm:p-10 md:grid-cols-2 md:items-center">
          <div>
            {featured.is_live ? (
              <Badge className="mb-4 gap-1.5 bg-white/20 text-white hover:bg-white/20">
                <Radio className="h-3.5 w-3.5 animate-pulse" />
                Live Now
              </Badge>
            ) : null}
            <h3 className="text-2xl font-extrabold sm:text-3xl">{featured.title}</h3>
            <p className="mt-1 text-white/85">{featured.game_name} &middot; {featured.starts_at}</p>

            <div className="mt-6 flex gap-8">
              <div>
                <div className="text-xs uppercase tracking-wide text-white/70">Prize Pool</div>
                <div className="text-xl font-bold">{featured.prize_pool}</div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wide text-white/70">Entry Fee</div>
                <div className="text-xl font-bold">{featured.entry_fee}</div>
              </div>
            </div>

            {downloadAvailable ? (
              <Button asChild size="lg" className="mt-6 bg-white text-fuchsia-700 hover:bg-white/90">
                <a href="#download">
                  <Trophy className="mr-2 h-4 w-4" />
                  Download app to participate
                </a>
              </Button>
            ) : (
              <Button size="lg" disabled className="mt-6 bg-white text-fuchsia-700 opacity-70">
                App release in preparation
              </Button>
            )}
          </div>

          <div className="rounded-2xl bg-white/10 p-6 backdrop-blur">
            <div className="mb-2 flex items-center justify-between text-sm">
              <span>Players Joined</span>
              <span className="font-semibold">
                {featured.players_joined} / {featured.players_capacity}
              </span>
            </div>
            <Progress value={percent} className="h-3 bg-white/20" />
            <div className="mt-2 text-right text-xs text-white/70">{percent}% full</div>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}

export default FeaturedTournamentSpotlight;
