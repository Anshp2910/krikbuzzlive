import { MatchCentre } from '@/components/MatchCentre';
import { MatchErrorBoundary } from '@/components/MatchErrorBoundary';
import { Footer } from '@/components/Footer';

export default function HomePage() {
  return (
    <MatchErrorBoundary>
      <div className="broadcast-frame min-h-screen flex flex-col">
        {/* Hero Banner */}
        <section className="relative isolate bg-gradient-to-br from-bg-deep via-bg-surface to-bg-deep border-b border-line/80">
          {/* Floating accent elements */}
          <div className="pointer-events-none absolute -top-12 -left-12 h-48 w-48 rounded-full bg-accent/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-12 -right-12 h-48 w-48 rounded-full bg-sky/20 blur-3xl" />

          <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
            <div className="text-center">
              {/* Logo & Brand */}
              <div className="mb-6 inline-block">
                <h1 className="text-5xl font-extrabold tracking-tighter text-text-primary sm:text-6xl lg:text-7xl">
                  KRIK<span className="text-gradient-emerald">BUZZ</span>
                </h1>
                <p className="mt-2 text-lg text-text-dim">
                  Live cricket scoreboard • Over predictions • Fan chat • AI insights
                </p>
              </div>

              {/* Value Proposition */}
              <p className="mx-auto mb-8 max-w-2xl text-lg text-text-dim/90">
                Experience cricket like never before — ball-by-ball live scores, predict overs for leaderboard glory,
                chat with fellow fans, and get AI-powered match insights grounded in real data.
              </p>

              {/* Primary CTA */}
              <a
                href="#match-centre"
                className="btn-primary px-8 py-3 text-base shadow-xl hover:scale-[1.02] focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-accent"
              >
                Watch Live Match
              </a>
            </div>
          </div>
        </section>

        {/* Main Match Centre */}
        <MatchCentre />

        {/* Footer */}
        <Footer />
      </div>
    </MatchErrorBoundary>
  );
}