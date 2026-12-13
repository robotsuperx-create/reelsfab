import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { CINEMA_SERIES_INFO, CHANNEL_BRAND, type CinemaSeries } from "@shared/cinema-series";
import { CinemaDialog } from "@/components/fab/CinemaDialog";
import { CopyButton, EmptyBlock, PageHeader } from "@/components/fab/common";
import { CalendarClock, Clapperboard, ExternalLink } from "lucide-react";
import { useState } from "react";

const LOOK: Record<string, string> = {
  illustrated: "رسم مصوّر وخرائط وصور أرشيف",
  "boards-photos": "السبورتان والأستاذ، مع ملف صور مفصّل",
  boards: "السبورتان والأستاذ فقط",
};
const STATUS_LABEL: Record<string, string> = {
  done: "جاهزة",
  failed: "توقفت",
};

/** The studio's story channels: who they are, where they publish, when their shorts go out, and their episodes. */
export default function ChannelsPage() {
  const channels = trpc.cinema.channels.useQuery();
  const [making, setMaking] = useState<CinemaSeries | null>(null);
  return (
    <div>
      <PageHeader
        title="قنوات القصص"
        subtitle="كل قناة بسلسلتها وهويتها على السبورة وحساباتها ومواعيد نشر الشورتس. «حلقة جديدة» تفتح المخرج على سلسلة القناة مباشرة."
      />
      {channels.isLoading && <div className="text-sm text-muted-foreground">جارٍ التحميل…</div>}
      {channels.data && channels.data.length === 0 && <EmptyBlock title="لا قنوات بعد" />}
      <div className="grid gap-5 lg:grid-cols-2">
        {channels.data?.map(c => {
          const brand = CHANNEL_BRAND[c.series];
          const yt = c.platforms.youtube;
          return (
            <section key={c.slug} className="panel flex flex-col gap-4 p-5">
              <header className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-display text-xl font-semibold" dir="auto">{c.displayName}</h2>
                  <p className="mt-1 text-sm text-muted-foreground" dir="auto">{brand?.tagline}</p>
                </div>
                <span className={cn("shrink-0 rounded-full px-3 py-1 text-xs font-semibold", c.status === "live" ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-200")}>
                  {c.status === "live" ? "تنشر الآن" : "جاهزة، تنتظر إنشاء حساباتها"}
                </span>
              </header>

              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                <dt className="text-muted-foreground">السلسلة</dt>
                <dd>{CINEMA_SERIES_INFO[c.series].label}</dd>
                <dt className="text-muted-foreground">اللغة</dt>
                <dd>{c.language === "ar" ? (c.series === "codworld" ? "الدارجة المغربية" : "العربية") : "الإنجليزية"}</dd>
                <dt className="text-muted-foreground">الشكل</dt>
                <dd>{LOOK[c.look]}</dd>
                <dt className="text-muted-foreground">يوتيوب</dt>
                <dd>
                  {yt ? (
                    <a className="inline-flex items-center gap-1 underline-offset-4 hover:underline" href={yt.url} target="_blank" rel="noreferrer" dir="ltr">
                      {yt.handle} <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  ) : (
                    <span className="text-muted-foreground">لم تُنشأ بعد</span>
                  )}
                </dd>
                <dt className="text-muted-foreground">إنستغرام</dt>
                <dd>{c.platforms.instagram ? <span dir="ltr">{c.platforms.instagram.handle}</span> : <span className="text-muted-foreground">لم يُنشأ بعد</span>}</dd>
                <dt className="text-muted-foreground">تيك توك</dt>
                <dd>{c.platforms.tiktok ? <span dir="ltr">{c.platforms.tiktok.handle}</span> : <span className="text-muted-foreground">لم يُنشأ بعد</span>}</dd>
                <dt className="text-muted-foreground">الوسوم</dt>
                <dd dir="auto">{c.hashtags.join(" ")}</dd>
              </dl>

              <div className="rounded-lg bg-white/[0.03] p-3 text-sm">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="font-semibold">ذيل وصف كل شورت</span>
                  <CopyButton text={c.shortTail} />
                </div>
                <p className="leading-6 text-muted-foreground" dir="auto">{c.shortTail}</p>
              </div>

              <div className="flex items-start gap-2 text-sm">
                <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                <div>
                  <div>
                    شورت واحد في كل موعد: <span dir="ltr">{c.publishing.shortsAt.join(" · ")}</span> ({c.publishing.timezone === "Africa/Casablanca" ? "توقيت المغرب" : c.publishing.timezone})، وحلقة كاملة كل {c.publishing.episodeEveryDays} أيام.
                  </div>
                  <div className="mt-1 text-muted-foreground">
                    المواعيد التالية: <span dir="ltr">{c.nextShorts.map(s => s.replace("T", " ")).join("، ")}</span>
                  </div>
                </div>
              </div>

              <details className="text-sm">
                <summary className="cursor-pointer font-semibold">نبذة القناة</summary>
                <p className="mt-2 whitespace-pre-line leading-7 text-muted-foreground" dir="auto">{c.about}</p>
              </details>

              <div className="text-sm">
                <div className="mb-1 font-semibold">مواضيع للبدء</div>
                <ul className="list-disc space-y-1 ps-5 text-muted-foreground" dir="auto">
                  {c.topics.map(t => <li key={t}>{t}</li>)}
                </ul>
              </div>

              <div className="text-sm">
                <div className="mb-1 font-semibold">الحلقات ({c.made} جاهزة)</div>
                {c.episodes.length ? (
                  <ul className="space-y-1">
                    {c.episodes.map(e => (
                      <li key={e.id} className="flex items-center justify-between gap-3">
                        <span className="truncate" dir="auto">{e.title}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">{STATUS_LABEL[e.status] ?? "قيد الصنع"} · <span dir="ltr">{e.createdAt.slice(0, 10)}</span></span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted-foreground">لا حلقات بعد.</p>
                )}
              </div>

              <div className="mt-auto">
                <Button onClick={() => setMaking(c.series)} className="gap-2">
                  <Clapperboard className="h-4 w-4" /> حلقة جديدة
                </Button>
              </div>
            </section>
          );
        })}
      </div>
      <CinemaDialog open={making !== null} onOpenChange={v => !v && setMaking(null)} initialSeries={making ?? undefined} />
    </div>
  );
}
