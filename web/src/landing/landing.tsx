import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowUpIcon, CalendarIcon, CheckIcon, InboxIcon, KeyRoundIcon, MoonIcon, SendIcon, SunIcon } from 'lucide-react';
import { HoverArrow } from '@/components/arrow';
import { Brand, BrandMark } from '@/components/brand';
import { Highlight } from '@/components/highlight';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Laptop, Phone } from './devices';
import { FitPreview, PhoneTodayPreview, TodayPreview } from './preview';
import { useCycle } from '@/lib/hooks';
import { DEMO } from './sample';

const wrap = 'mx-auto w-full max-w-300 px-5 md:px-8';
/** Stripe's thin page rails: the content column drawn as two hairlines */
const rails = 'relative before:pointer-events-none before:absolute before:inset-y-0 before:left-1/2 before:hidden before:w-[min(1200px,100%)] before:-translate-x-1/2 before:border-x before:border-border md:before:block';

const SignIn = ({ className }: { className?: string }) => (
  <Button asChild variant="primary" size="lg" className={cn('group rounded-full px-6', className)}><a href="/auth/google">Continue with Google<HoverArrow className="ml-0.5" /></a></Button>
);
const More = ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => (
  <a href={href} className={cn('group inline-flex items-center gap-0.5 rounded-sm text-md text-accent-text hover:underline hover:underline-offset-4', className)}>
    {children}<HoverArrow className="ml-1.5" />
  </a>
);
const Reveal = ({ children, className, delay = 0, as: Tag = 'div' }: { children: ReactNode; className?: string; delay?: number; as?: 'div' | 'h2' | 'p' }) => (
  <Tag data-reveal className={className} style={delay ? ({ '--delay': `${delay}ms` } as CSSProperties) : undefined}>{children}</Tag>
);

/** A headline that rises word by word as it comes into view: the statement, then its quieter second half */
const Headline = ({ text, quiet, quietClass = 'text-foreground-3', className }: { text: string; quiet?: string; quietClass?: string; className?: string }) => {
  let i = 0;
  const words = (t: string, cls?: string) => t.split(' ').map((w, k) => (
    <Fragment key={`${cls ?? ''}${k}`}><span className={cn('word inline-block', cls)} style={{ '--i': i++ } as CSSProperties}>{w}</span>{' '}</Fragment>
  ));
  return <h2 data-reveal="words" className={className}>{words(text)}{quiet && words(quiet, quietClass)}</h2>;
};

export function Landing({ onToggleTheme }: { onToggleTheme?: () => void }) {
  return (
    <>
      <header className="sticky top-0 z-30 border-b bg-background">
        <div className={cn(wrap, 'flex h-13 items-center gap-1')}>
          <a href="/" aria-label="Aria home" className="mr-auto rounded-sm md:mr-6"><Brand /></a>
          <nav aria-label="Sections" className="mr-auto hidden md:flex">
            {[['#ask', 'Ask'], ['#fit', 'Fit my day'], ['#promises', 'Promises'], ['#teach', 'Teach'], ['#privacy', 'Privacy']].map(([href, label]) => (
              <a key={href} href={href} className="rounded-md px-3 py-1.5 text-sm text-foreground-2 transition-colors hover:text-foreground">{label}</a>
            ))}
          </nav>
          <Button variant="ghost" size="icon-sm" aria-label="Switch between light and dark" onClick={onToggleTheme}><MoonIcon className="dark:hidden" /><SunIcon className="hidden dark:block" /></Button>
          <Button asChild variant="ghost" className="text-foreground"><a href="/auth/google">Sign in</a></Button>
        </div>
      </header>

      <main>
        <Hero />
        <Ask />
        <Fit />
        <Promises />
        <Teach />
        <Privacy />
        <section className="bg-sunken">
          <div className={cn(wrap, 'flex flex-col items-center py-24 text-center md:py-32')}>
            <Headline className="max-w-180 text-[clamp(36px,5vw,56px)] leading-[1.05] tracking-[-0.03em]" text="See tomorrow with the email already in it" />
            <Reveal delay={120} className="mt-8"><SignIn /></Reveal>
            <p className="mt-4 text-sm text-foreground-3">Aria asks Google for read access to your mail and calendar, and to add events you confirm</p>
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className={cn(wrap, 'flex flex-wrap items-center justify-between gap-4 py-8 text-sm text-foreground-3')}>
          <Brand className="text-base text-foreground" />
          <div className="flex gap-5"><a href="#privacy" className="hover:text-foreground">Privacy</a><a href="/auth/google" className="hover:text-foreground">Sign in</a></div>
        </div>
      </footer>
    </>
  );
}

function Hero() {
  return (
    <section className={cn(rails, 'overflow-hidden')}>
      <div className={cn(wrap, 'relative pt-16 text-center md:pt-24')}>
        {/* Readable from the first frame: it rises into place without fading, so the page counts as shown at once */}
        <h1 className="mx-auto max-w-240 text-[clamp(44px,7.2vw,88px)] leading-[1.02] tracking-[-0.03em] motion-safe:animate-in motion-safe:slide-in-from-bottom-3 motion-safe:duration-700">
          Your email, fitted into your day
        </h1>
        <p className="mx-auto mt-6 max-w-150 text-lg text-foreground-2 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-4 motion-safe:fill-mode-backwards motion-safe:delay-150 motion-safe:duration-1000">
          Aria reads your Gmail and calendar, works out what needs you, and places it in the gaps between meetings
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-4 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:fill-mode-backwards motion-safe:delay-300 motion-safe:duration-1000">
          <SignIn />
          <More href="#fit">See how it works</More>
        </div>
      </div>
      <figure aria-label="The Today screen in Aria: meetings in ink, with eleven emails placed in cobalt between them. Sample data" className="relative mt-16 px-5 md:mt-20 md:px-8">
        <div aria-hidden className="max-md:hidden"><Laptop><TodayPreview /></Laptop></div>
        <div aria-hidden className="md:hidden"><Phone><PhoneTodayPreview /></Phone></div>
        <figcaption className="mx-auto mt-6 flex max-w-[1120px] flex-wrap justify-center gap-x-6 gap-y-2 pb-16 text-sm text-foreground-2 md:pb-24">
          <span className="flex items-center gap-2"><i className="size-2.5 rounded-[3px] bg-meeting-dot" />Meetings</span>
          <span className="flex items-center gap-2"><i className="size-2.5 rounded-[3px] bg-accent" />Email, placed by Aria</span>
          <span className="text-foreground-3">Sample day</span>
        </figcaption>
      </figure>
    </section>
  );
}

/** Like meta.ai: one big question box. Its questions change on their own until you pick one. */
function Ask() {
  const section = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [held, setHeld] = useState(false);
  useEffect(() => {
    const el = section.current;
    if (!el) return;
    const seen = new IntersectionObserver(([e]) => setVisible(!!e?.isIntersecting), { threshold: 0.4 });
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  // Goes round once, and waits while the pointer or keyboard is in the section
  const auto = useCycle(DEMO.length, visible && picked === null && !held, 7000);
  const [rounds, setRounds] = useState(0);
  useEffect(() => { if (auto === DEMO.length - 1) setRounds(1); if (auto === 0 && rounds === 1) setPicked(0); }, [auto, rounds]);
  const at = picked ?? auto;
  const demo = DEMO[at]!;
  const question = useTyped(demo.q, 24);
  const asked = question.length === demo.q.length;
  const answer = useTyped(asked ? demo.a : '', 9);
  return (
    <section ref={section} id="ask" className="scroll-mt-14 bg-sunken" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      <div className={cn(wrap, 'flex flex-col items-center py-24 text-center md:py-32')}>
        <Headline className="max-w-200 text-[clamp(34px,4.6vw,56px)] leading-[1.05] tracking-[-0.03em]" text="Ask about your day." quiet="Aria looks through your mail and calendar to answer" />
        <Reveal delay={120} className="mt-12 w-full max-w-170 text-left">
          <div className="flex items-center gap-2 rounded-3xl border border-border-strong bg-raised p-2 pl-5 shadow-lg">
            <p aria-hidden className="min-w-0 flex-1 truncate text-md">{question}<i className={cn('ml-px inline-block h-5 w-px translate-y-1 bg-foreground', asked ? 'opacity-0' : 'animate-[typing_1s_steps(1)_infinite]')} /></p>
            <span aria-hidden className="grid size-10 place-items-center rounded-full bg-accent text-on-accent"><ArrowUpIcon className="size-4" /></span>
          </div>
          <div role="group" aria-label="Sample questions" className="mt-3 flex flex-wrap justify-center gap-2">
            {DEMO.map((d, i) => (
              <Button key={d.q} aria-pressed={at === i} className="rounded-full px-3 aria-pressed:border-accent-text aria-pressed:text-accent-text" onClick={() => setPicked(i)}>{d.q}</Button>
            ))}
          </div>
          <div className="mt-10 grid min-h-52 grid-cols-[28px_minmax(0,1fr)] gap-3 border-t pt-8">
            <span aria-hidden className="grid size-7 place-items-center rounded-full border bg-raised"><BrandMark className="size-3.5" /></span>
            <div aria-hidden className="min-w-0 pt-0.5">
              {demo.steps && asked && (
                <ol className="mb-3 grid gap-1.5 text-sm text-foreground-2">
                  {demo.steps.map(([label, detail], i) => (
                    <li key={`${at}-${label}`} className="flex items-center gap-2 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:fill-mode-backwards motion-safe:duration-300" style={{ animationDelay: `${i * 220}ms` }}>
                      <CheckIcon className="size-4 shrink-0 text-foreground-3" /><span>{label}{detail && <span className="text-foreground-3">, {detail}</span>}</span>
                    </li>
                  ))}
                </ol>
              )}
              <p className="text-xl font-normal">{answer}</p>
            </div>
            {/* Screen readers get the whole answer, not each letter */}
            <p className="sr-only">{demo.q}: {demo.a}</p>
          </div>
          <p className="mt-6 text-sm text-foreground-3">Sample answers. Simple questions like “Summarize today” are answered from your sorted mail without an AI call</p>
        </Reveal>
      </div>
    </section>
  );
}

/** Types text out letter by letter when it changes. The first text shows whole, so the prerendered page matches. */
function useTyped(text: string, msPerLetter: number) {
  const last = useRef(text);
  const [typed, setTyped] = useState({ text, length: text.length });
  useEffect(() => {
    if (last.current === text) return;
    const before = last.current;
    last.current = text;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setTyped({ text, length: text.length }); return; }
    setTyped({ text, length: 0 });
    const start = performance.now();
    let frame = requestAnimationFrame(function tick(t) {
      const length = Math.min(text.length, Math.floor((t - start) / msPerLetter));
      setTyped({ text, length });
      if (length < text.length) frame = requestAnimationFrame(tick);
    });
    return () => { cancelAnimationFrame(frame); last.current = before; };
  }, [text, msPerLetter]);
  return typed.text === text ? text.slice(0, typed.length) : '';
}

const STEPS: [minutes: number, title: string, text: string][] = [
  [10, 'Ten minutes before a call', 'Aria picks the most important email that fits, and leaves the rest for later.'],
  [25, 'A gap after lunch', 'Two replies and a signature. It stops before your next meeting, never after.'],
  [60, 'A whole free hour', 'It fills the time in order of what matters, and skips anything too long to finish.'],
];

/** Apple style: the phone stays put while the story scrolls past it */
function Fit() {
  const [minutes, setMinutes] = useState(25);
  const steps = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    const seen = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) setMinutes(Number((e.target as HTMLElement).dataset.minutes));
    }, { rootMargin: '-45% 0px -45% 0px' });
    steps.current.forEach((s) => s && seen.observe(s));
    return () => seen.disconnect();
  }, []);
  return (
    <section id="fit" className={cn(rails, 'scroll-mt-14')}>
      <div className={cn(wrap, 'py-24 md:py-32')}>
        <Headline className="mx-auto max-w-200 text-center text-[clamp(34px,4.6vw,56px)] leading-[1.05] tracking-[-0.03em]" text="Say how long you have." quiet="Aria fills it with what matters" />
        <p className="mx-auto mt-6 max-w-120 text-center text-lg text-foreground-2 lg:hidden">Pick the minutes you have. Aria fills them in order of what matters, and skips anything too long to finish.</p>
        <div className="mt-12 grid items-start gap-12 lg:mt-16 lg:grid-cols-2 lg:gap-24">
          <div className="max-lg:hidden lg:py-[18vh]">
            {STEPS.map(([m, title, text], i) => (
              <div key={m} ref={(el) => { steps.current[i] = el; }} data-minutes={m} className={cn('group flex min-h-[52vh] max-w-110 flex-col justify-center', minutes !== m && 'dim')}>
                <p className="text-sm font-medium text-accent-text transition-colors duration-500 group-[.dim]:text-foreground-3">{m} minutes</p>
                <h3 className="mt-2 text-2xl transition-colors duration-500 group-[.dim]:text-foreground-3">{title}</h3>
                <p className="mt-3 text-lg text-foreground-2 transition-colors duration-500 group-[.dim]:text-foreground-3">{text}</p>
              </div>
            ))}
          </div>
          <div className="lg:sticky lg:top-[calc(50vh-291px)]">
            <Phone><FitPreview minutes={minutes} onMinutes={setMinutes} /></Phone>
          </div>
        </div>
      </div>
    </section>
  );
}

function Promises() {
  return (
    <section id="promises" className="scroll-mt-14 bg-black text-[#f5f5f7]">
      <div className={cn(wrap, 'py-24 md:py-32')}>
        <Headline className="max-w-200 text-[clamp(34px,4.6vw,56px)] leading-[1.05] tracking-[-0.03em]" text="Every promise, in the words it was made." quiet="Kept in your plan until it is done" quietClass="text-[#86868b]" />
        <div className="mt-16 grid gap-x-16 gap-y-14 md:grid-cols-2">
          <Promised title="You owe" who="To Priya Nair" note="due Friday, already in your plan" before="Thanks for the call, Priya." after="The rest looks good to me.">I’ll send the signed renewal by Friday.</Promised>
          <Promised title="Owed to you" who="From Rahul Mehta" note="2 days late, time to ask" before="Sorry for the delay." after="Let me know if the size changes." delay={150}>We will deliver the revised drawings on 16 March.</Promised>
        </div>
        <p className="mt-16 max-w-150 text-sm text-[#a1a1a6]">Mail you send is checked by simple rules on your Aria server. It never goes to the AI, and only the sentence with the promise is kept.</p>
      </div>
    </section>
  );
}

const Promised = ({ title, who, note, before, after, children, delay }: { title: string; who: string; note: string; before: string; after: string; children: string; delay?: number }) => (
  <article data-reveal data-sweep style={delay ? ({ '--delay': `${delay}ms` } as React.CSSProperties) : undefined}>
    <h3 className="border-b border-[#ffffff2e] pb-3 text-base font-medium text-[#a1a1a6]">{title}</h3>
    <blockquote className="mt-6 text-[clamp(22px,2.4vw,28px)] leading-[1.45] tracking-[-0.01em] text-[#a1a1a6]">{before} <Highlight>{children}</Highlight> {after}</blockquote>
    <p className="mt-5 text-base">{who}<span className="text-[#a1a1a6]">, {note}</span></p>
  </article>
);

function Teach() {
  return (
    <section id="teach" className={cn(rails, 'scroll-mt-14')}>
      <div className={cn(wrap, 'grid items-center gap-x-20 gap-y-12 py-24 md:py-32 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]')}>
        <div>
          <Headline className="text-[clamp(34px,4vw,48px)] leading-[1.06] tracking-[-0.03em]" text="Correct it once." quiet="See what moves before it changes" />
          <Reveal as="p" delay={100} className="mt-6 max-w-110 text-lg text-foreground-2">Tell Aria an email should be higher or lower. It shows which others would move, then waits for you. Every correction is a plain sentence you can remove.</Reveal>
        </div>
        <Reveal delay={150} className="overflow-hidden rounded-2xl border bg-raised shadow-lg">
          <div aria-hidden className="flex items-center gap-1.5 border-b bg-sunken px-4 py-3"><i className="size-2.5 rounded-full bg-border-strong" /><i className="size-2.5 rounded-full bg-border-strong" /><i className="size-2.5 rounded-full bg-border-strong" /></div>
          <div className="p-6">
            <p className="text-sm text-foreground-3">Parking on Thursday</p>
            <p className="mt-1 text-md font-medium">What should be higher?</p>
            <ul aria-label="Sample choices" className="mt-3 grid gap-2 text-sm">
              {['Everything from facilities@northwind.example', 'Everyone at northwind.example', 'All info mail'].map((o, i) => (
                <li key={o} className="flex items-center gap-2.5"><i className={cn('grid size-4 place-items-center rounded-full border', i === 1 ? 'border-accent-text' : 'border-border-strong')}>{i === 1 && <i className="size-2 rounded-full bg-accent-text" />}</i>{o}</li>
              ))}
            </ul>
            <table className="mt-5 w-full text-sm">
              <caption className="sr-only">Sample preview of three emails moving up</caption>
              <thead className="text-left text-foreground-3"><tr><th scope="col" className="pb-2 font-normal">3 emails would move</th><th scope="col" className="w-14 pb-2 text-right font-normal">Now</th><th scope="col" className="w-16 pb-2 text-right font-normal">After</th></tr></thead>
              <tbody>
                {([['Site visit notes', 7, 4], ['Can you approve the new quote?', 5, 2], ['Parking for Thursday', 8, 5]] as const).map(([subject, from, to]) => (
                  <tr key={subject} className="border-t"><td className="py-2.5 pr-2">{subject}</td><td className="text-right text-foreground-3">{from}</td><td className="text-right"><Highlight className="px-1.5">{to}</Highlight></td></tr>
                ))}
              </tbody>
            </table>
            <div aria-hidden className="mt-5 flex justify-end gap-2"><span className="rounded-md px-3 py-1.5 text-sm text-foreground-2">Cancel</span><span className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-on-accent">Apply</span></div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

const PRIVACY: [typeof InboxIcon, string, string][] = [
  [InboxIcon, 'Email you receive', 'Stored on your Aria server. The text goes to Groq, the AI service, to be sorted and summarised'],
  [SendIcon, 'Email you send', 'Checked for promises by simple rules on your Aria server. It is never sent to the AI, and only the promise itself is kept'],
  [CalendarIcon, 'Your calendar', 'Read to find free time. Nothing is booked, and nobody is invited, until you confirm'],
  [KeyRoundIcon, 'Your Google access', 'Encrypted before it is stored. You can withdraw it in your Google account at any time'],
];

function Privacy() {
  return (
    <section id="privacy" className={cn(rails, 'scroll-mt-14 border-t')}>
      <div className={cn(wrap, 'py-24 md:py-32')}>
        <Headline className="max-w-180 text-[clamp(34px,4vw,48px)] leading-[1.06] tracking-[-0.03em]" text="What Aria reads," quiet="and where it goes" />
        <dl className="mt-14 grid border-t sm:grid-cols-2 lg:grid-cols-4">
          {PRIVACY.map(([Icon, what, where], i) => (
            <Reveal key={what} delay={i * 80} className="border-b py-6 sm:pr-8 lg:border-b-0 lg:border-r lg:px-6 lg:first:pl-0 lg:last:border-r-0">
              <Icon aria-hidden className="size-5 text-foreground-3" />
              <dt className="mt-4 text-md font-medium">{what}</dt>
              <dd className="mt-1.5 text-foreground-2">{where}</dd>
            </Reveal>
          ))}
        </dl>
      </div>
    </section>
  );
}
