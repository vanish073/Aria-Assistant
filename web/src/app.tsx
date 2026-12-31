import { useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIcon, CalendarIcon, ChartGanttIcon, ChevronsUpDownIcon, HandshakeIcon, InboxIcon, LogOutIcon, MenuIcon, MessageSquareIcon, MessageSquareTextIcon,
  MonitorIcon, MoonIcon, RefreshCwIcon, SlidersHorizontalIcon, SunIcon, type LucideIcon,
} from 'lucide-react';
import { HashRouter, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router';
import { Brand } from '@/components/brand';
import { Kbd } from '@/components/states';
import { Toaster } from '@/components/toaster';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Tooltip, TooltipProvider } from '@/components/ui/tooltip';
import { Activity } from '@/features/activity';
import { AskPage, AskPanel, AskProvider } from '@/features/ask';
import { BookingProvider } from '@/features/booking';
import { Calendar } from '@/features/calendar';
import { Inbox } from '@/features/inbox';
import { Promises } from '@/features/promises';
import { Rules } from '@/features/rules';
import { SyncProvider, useSync } from '@/features/sync';
import { Today } from '@/features/today';
import { api } from '@/lib/api';
import { plural, time } from '@/lib/format';
import { useMe, useOverview, usePromises } from '@/lib/queries';
import { setTheme, useTheme, type Theme } from '@/lib/theme';
import { slideLayer, useSlide } from '@/lib/hooks';
import { cn } from '@/lib/utils';

const PAGES: { path: string; title: string; icon: LucideIcon; page: ReactNode }[] = [
  { path: 'today', title: 'Today', icon: ChartGanttIcon, page: <Today /> },
  { path: 'ask', title: 'Ask Aria', icon: MessageSquareTextIcon, page: <AskPage /> },
  { path: 'inbox', title: 'Inbox', icon: InboxIcon, page: <Inbox /> },
  { path: 'promises', title: 'Promises', icon: HandshakeIcon, page: <Promises /> },
  { path: 'calendar', title: 'Calendar', icon: CalendarIcon, page: <Calendar /> },
  { path: 'rules', title: 'Rules', icon: SlidersHorizontalIcon, page: <Rules /> },
  { path: 'activity', title: 'Activity', icon: ActivityIcon, page: <Activity /> },
];

export const App = () => (
  <TooltipProvider delayDuration={400}>
    <HashRouter>
      <SyncProvider>
        <BookingProvider>
          <AskProvider><Shell /></AskProvider>
        </BookingProvider>
      </SyncProvider>
    </HashRouter>
    <Toaster />
  </TooltipProvider>
);

function Shell() {
  const { pathname } = useLocation();
  const current = PAGES.find((p) => pathname.startsWith(`/${p.path}`)) ?? PAGES[0]!;
  useEffect(() => { document.title = `${current.title} · Aria`; }, [current.title]);
  return (
    <div className="flex h-dvh flex-col lg:flex-row">
      <button type="button" onClick={() => document.getElementById('main')?.focus()} className="sr-only z-50 rounded-md bg-inverse px-3 py-2 text-on-inverse focus:not-sr-only focus:fixed focus:left-3 focus:top-3">Skip to content</button>
      <aside className="hidden w-58 shrink-0 flex-col border-r bg-sunken lg:flex"><Sidebar /></aside>
      <MobileBar title={current.title} />
      <main id="main" data-scroll tabIndex={-1} key={current.path} className="animate-in fade-in-0 duration-300 min-h-0 min-w-0 flex-1 overflow-y-auto outline-none">
        <Routes>
          {PAGES.map((p) => <Route key={p.path} path={p.path === 'inbox' ? 'inbox/:id?' : p.path} element={p.page} />)}
          <Route path="*" element={<Navigate to="/today" replace />} />
        </Routes>
      </main>
      <AskPanel />
    </div>
  );
}

function MobileBar({ title }: { title: string }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  return (
    <header className="flex h-13 shrink-0 items-center gap-2 border-b px-2 lg:hidden">
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild><Button variant="ghost" size="icon-sm" aria-label="Menu"><MenuIcon /></Button></SheetTrigger>
        <SheetContent side="left" className="bg-sunken" onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>('[aria-current="page"]')?.focus(); }}>
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <SheetDescription className="sr-only">Pages, sync and account</SheetDescription>
          <Sidebar onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
      <p className="flex-1 font-medium">{title}</p>
      {title !== 'Ask Aria' && <Button variant="ghost" onClick={() => navigate('/ask')}><MessageSquareIcon />Ask Aria</Button>}
    </header>
  );
}

const navRow = 'flex h-8 w-full items-center gap-2.5 rounded-md px-2 text-foreground-2 transition-colors hover:bg-muted hover:text-foreground pointer-coarse:h-11 [&_svg]:size-4 [&_svg]:shrink-0';

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { data: overview } = useOverview();
  const { data: promises } = usePromises();
  const counts: Record<string, number | undefined> = { inbox: Number(overview?.emails.total), promises: promises?.length };
  const { pathname } = useLocation();
  const { box, thumb } = useSlide<HTMLElement>(pathname, '[aria-current="page"]');
  return (
    <>
      <div className="flex h-14 shrink-0 items-center px-4"><Brand /></div>
      <nav ref={box} aria-label="Main" className="relative grid gap-0.5 px-2">
        {/* The current page's background slides from the last one */}
        <span ref={thumb} aria-hidden className={cn(slideLayer, 'rounded-md bg-raised shadow-sm dark:bg-muted')} />
        {PAGES.map(({ path, title, icon: Icon }) => (
          <NavLink key={path} to={`/${path}`} onClick={onNavigate} className={({ isActive }) => cn(navRow, 'relative', isActive && 'bg-raised font-medium text-foreground shadow-sm hover:bg-raised dark:bg-muted')}>
            <Icon aria-hidden />{title}
            {counts[path] ? <span className="ml-auto text-sm font-normal text-foreground-3">{counts[path]}</span> : null}
            {path === 'ask' && <Kbd className="ml-auto max-lg:hidden">{/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K'}</Kbd>}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto grid gap-0.5 p-2"><SyncRow /><Account /></div>
    </>
  );
}

function SyncRow() {
  const { syncing, syncedAt, sync } = useSync();
  const { data, error } = useOverview();
  const pending = Number(data?.emails.pending ?? 0);
  const text = syncing ? 'Fetching mail and calendar' : error ? 'Can’t reach the server' : pending ? `AI is sorting ${plural(pending, 'email')}` : syncedAt ? `Synced at ${time(syncedAt)}` : 'Syncs every 5 minutes';
  return (
    <div className="flex items-center justify-between gap-2 pl-2 text-sm text-foreground-3">
      <p role="status" className={cn('truncate', error && !syncing && 'text-danger')}>{text}</p>
      <Tooltip label="Sync now" side="right">
        <Button variant="ghost" size="icon-sm" aria-label="Sync now" disabled={syncing} onClick={() => void sync()}><RefreshCwIcon className={syncing ? 'animate-spin' : undefined} /></Button>
      </Tooltip>
    </div>
  );
}

const THEMES: [Theme, string, LucideIcon][] = [['system', 'Same as device', MonitorIcon], ['light', 'Light', SunIcon], ['dark', 'Dark', MoonIcon]];

function Account() {
  const { data: me } = useMe();
  const theme = useTheme();
  const signOut = async () => { await api('/auth/logout', { method: 'POST' }).catch(() => {}); location.href = '/'; };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(navRow, 'data-[state=open]:bg-muted')}>
        <span className="min-w-0 truncate">{me?.name || me?.email || 'Account'}<span className="sr-only">, account and theme</span></span><ChevronsUpDownIcon aria-hidden className="ml-auto" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" className="w-54">
        {me && <><DropdownMenuLabel>{me.email}</DropdownMenuLabel><DropdownMenuSeparator /></>}
        <DropdownMenuRadioGroup value={theme} onValueChange={(v) => setTheme(v as Theme)}>
          {THEMES.map(([value, label, Icon]) => <DropdownMenuRadioItem key={value} value={value} onSelect={(e) => e.preventDefault()}><Icon aria-hidden />{label}</DropdownMenuRadioItem>)}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void signOut()}><LogOutIcon aria-hidden />Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
