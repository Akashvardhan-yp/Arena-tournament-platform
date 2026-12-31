import { Card, CardContent } from '@/components/ui/card';
import { ClipboardList, Gamepad2, Trophy, Users, ShieldCheck, Smartphone, Headphones, CalendarDays } from 'lucide-react';

const highlights = [
  { icon: Gamepad2, title: 'Game-focused competition', description: 'Explore supported games and find tournaments that match the titles and formats currently listed in the app.' },
  { icon: CalendarDays, title: 'Tournament discovery', description: 'Review tournament status, entry details, schedules and available slots before deciding to join.' },
  { icon: Users, title: 'Player community', description: 'Create your player profile and take part in the community features available in Arena League.' },
  { icon: Trophy, title: 'Track your progress', description: 'Follow your registrations and tournament information from your account as events are updated.' },
];

const steps = [
  { number: '01', title: 'Download Arena League', description: 'Install the Android app after the signed release is published on this website.' },
  { number: '02', title: 'Create your account', description: 'Register with your account details and complete any verification steps shown in the app.' },
  { number: '03', title: 'Choose a tournament', description: 'Browse the available games, tournament rules, entry requirements and schedule.' },
  { number: '04', title: 'Register and get ready', description: 'Join only when you understand the event details. Check the app for updates and match instructions.' },
];

function PlatformGuideSection() {
  return (
    <>
      <section id="about" className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
        <div className="mx-auto mb-9 max-w-2xl text-center">
          <span className="text-xs font-bold uppercase tracking-[0.18em] text-fuchsia-700">Welcome to Arena League</span>
          <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-neutral-900 sm:text-4xl">A home for competitive mobile gaming</h2>
          <p className="mt-4 text-sm leading-7 text-neutral-600 sm:text-base">
            Arena League brings tournament discovery, player accounts and gaming community features together in one place.
            Explore the events currently available, read the rules and make informed choices before you enter.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {highlights.map(item => {
            const Icon = item.icon;
            return (
              <Card key={item.title} className="h-full border-border/60 shadow-sm">
                <CardContent className="p-5">
                  <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-fuchsia-100 text-fuchsia-700">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-base font-bold text-neutral-900">{item.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-neutral-600">{item.description}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      <section id="how-it-works" className="bg-neutral-950 py-14 text-white sm:py-16">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          <div className="mx-auto mb-9 max-w-2xl text-center">
            <span className="text-xs font-bold uppercase tracking-[0.18em] text-fuchsia-300">Getting started</span>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">Your next match starts here</h2>
            <p className="mt-3 text-sm leading-6 text-neutral-300 sm:text-base">Four simple steps to get started with the Arena League app.</p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map(step => (
              <div key={step.number} className="rounded-2xl border border-white/10 bg-white/[0.06] p-5">
                <div className="text-sm font-extrabold tracking-widest text-fuchsia-300">{step.number}</div>
                <h3 className="mt-4 text-lg font-bold">{step.title}</h3>
                <p className="mt-2 text-sm leading-6 text-neutral-300">{step.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="fair-play" className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-6 px-4 py-14 sm:px-6 md:grid-cols-2 md:items-center sm:py-16">
        <div>
          <span className="text-xs font-bold uppercase tracking-[0.18em] text-fuchsia-700">Play informed</span>
          <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-neutral-900">Clear rules. Responsible competition.</h2>
          <p className="mt-4 text-sm leading-7 text-neutral-600">
            Every tournament can have its own eligibility, entry, team, room and match rules. Read the full event details in the app before registering,
            and follow the organiser's instructions throughout the competition.
          </p>
        </div>
        <div className="grid gap-3">
          <div className="flex gap-3 rounded-xl border border-border/60 p-4">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-fuchsia-700" />
            <div><h3 className="text-sm font-bold text-neutral-900">Check event rules first</h3><p className="mt-1 text-sm leading-6 text-neutral-600">Confirm eligibility, participation requirements, schedules and cancellation terms before joining.</p></div>
          </div>
          <div className="flex gap-3 rounded-xl border border-border/60 p-4">
            <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-fuchsia-700" />
            <div><h3 className="text-sm font-bold text-neutral-900">Keep your account secure</h3><p className="mt-1 text-sm leading-6 text-neutral-600">Use your own account, keep sign-in details private and never share passwords or verification codes.</p></div>
          </div>
          <div className="flex gap-3 rounded-xl border border-border/60 p-4">
            <Headphones className="mt-0.5 h-5 w-5 shrink-0 text-fuchsia-700" />
            <div><h3 className="text-sm font-bold text-neutral-900">Need help?</h3><p className="mt-1 text-sm leading-6 text-neutral-600">Use the support contact details shown on this website or in the app for account and event questions.</p></div>
          </div>
        </div>
      </section>

      <section className="bg-fuchsia-50 py-12">
        <div className="mx-auto flex w-full max-w-5xl flex-col items-center gap-5 px-4 text-center sm:px-6">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-fuchsia-700 shadow-sm"><ClipboardList className="h-6 w-6" /></div>
          <h2 className="text-2xl font-extrabold tracking-tight text-neutral-900 sm:text-3xl">Ready to explore Arena League?</h2>
          <p className="max-w-xl text-sm leading-6 text-neutral-600">Download the Android app to view the latest available tournaments, game listings and account features.</p>
          <a href="#download" className="inline-flex min-h-11 items-center justify-center rounded-lg bg-brand-gradient px-6 py-3 text-sm font-semibold text-white shadow-brand">Go to app download</a>
        </div>
      </section>
    </>
  );
}

export default PlatformGuideSection;
