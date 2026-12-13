import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { CINEMA_VOICES } from "@shared/cinema";
import { CINEMA_SERIES, CINEMA_SERIES_INFO, type CinemaSeries } from "@shared/cinema-series";
import { CopyButton } from "@/components/fab/common";
import { CircleAlert, CircleCheck, Clapperboard, Download, RefreshCw, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

const STATUS: Record<string, string> = {
  queued: "في الطابور",
  writing: "المخرج يكتب",
  checking: "بوابة الحقائق",
  painting: "رسم الأماكن بالكود",
  reviewing: "الفحص الأخير وحزمة النشر",
  voicing: "الصوت",
  pictures: "الصور والبلدان",
  recording: "الرسم إطارًا إطارًا",
  mixing: "الموسيقى والمزج",
  done: "جاهز",
  failed: "توقف",
};

/**
 * Narrated cinema reel: one idea in, a finished video out — the director writes the narration and picks the shot
 * for every sentence (3D globe, real photos that shatter, maps that assemble, launches, flags), the voice and the
 * music follow the same beats.
 */
export function CinemaDialog({ open, onOpenChange, initialSeries }: { open: boolean; onOpenChange: (v: boolean) => void; initialSeries?: CinemaSeries }) {
  const [idea, setIdea] = useState("");
  const [seconds, setSeconds] = useState("30");
  const [format, setFormat] = useState<"9:16" | "16:9">("9:16");
  const [voice, setVoice] = useState<string>(CINEMA_VOICES[0].id);
  const [jobId, setJobId] = useState<string | null>(null);
  const [series, setSeries] = useState<CinemaSeries | "">("");
  const [batchMode, setBatchMode] = useState(false);
  const [facts, setFacts] = useState(true);
  const pickSeries = (v: CinemaSeries | "") => {
    setSeries(v);
    if (v) { setFormat("16:9"); setSeconds(String(CINEMA_SERIES_INFO[v].seconds)); setVoice(CINEMA_SERIES_INFO[v].voice); }
  };
  // Opened from a channel: its series is chosen already (format, length and voice follow).
  useEffect(() => { if (open && initialSeries) pickSeries(initialSeries); }, [open, initialSeries]); // eslint-disable-line react-hooks/exhaustive-deps
  const ideas = idea.split(/\n+/).map(x => x.trim()).filter(x => x.length >= 8);
  const list = trpc.cinema.list.useQuery(undefined, { enabled: open, refetchInterval: open ? 4000 : false });
  const job = trpc.cinema.get.useQuery({ id: jobId ?? "" }, { enabled: !!jobId && open, refetchInterval: q => (q.state.data && ["done", "failed"].includes(q.state.data.status) ? false : 2000) });
  const start = trpc.cinema.start.useMutation({
    onSuccess: r => { setJobId(r.id); toast.success("بدأ المخرج — الريل يُصنع على حاسوبك"); list.refetch(); },
    onError: e => toast.error(e.message),
  });
  const short = trpc.cinema.short.useMutation({
    onSuccess: r => { setJobId(r.id); toast.success("الـ Short العمودي في الطابور"); list.refetch(); },
    onError: e => toast.error(e.message),
  });
  const finish = trpc.cinema.finish.useMutation({
    onSuccess: () => { toast.success("يكمل الفحص الأخير وحزمة النشر"); job.refetch(); },
    onError: e => toast.error(e.message),
  });
  const batch = trpc.cinema.batch.useMutation({
    onSuccess: r => { setJobId(r.ids[0] ?? null); toast.success(`${r.ids.length} حلقات في الطابور — تُصنع واحدة بعد الأخرى`); list.refetch(); },
    onError: e => toast.error(e.message),
  });
  useEffect(() => {
    if (!jobId && list.data?.length) {
      const live = list.data.find(j => j.running);
      if (live) setJobId(live.id);
    }
  }, [list.data, jobId]);
  const j = job.data;
  const busy = !!j && !["done", "failed"].includes(j.status);
  // A job left half-way (the computer slept or the server restarted) is not running anywhere: offer to finish it.
  const stalled = !!j && busy && !list.data?.find(x => x.id === j.id)?.running && Date.now() - new Date(j.updatedAt).getTime() > 120_000;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92vh] w-[96vw] max-w-4xl flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        <DialogHeader className="border-b border-border p-4">
          <DialogTitle className="flex items-center gap-2"><Clapperboard className="size-5 text-tally" /> ريل سينمائي بصوت</DialogTitle>
          <DialogDescription>
            اكتب الفكرة وزاويتك فقط. المخرج يكتب التعليق ويختار لكل جملة أقوى لقطة: كرة أرضية ثلاثية الأبعاد تنزل إلى البلد، صورة الشخص الحقيقية تتشقق وتتحطم، خريطة تتجمع من شظايا ذهبية، إطلاق صاروخ، علم يرفرف — مع صوت وثائقي وموسيقى على نفس الإيقاع.
          </DialogDescription>
        </DialogHeader>
        <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto p-4 md:grid-cols-[minmax(0,1fr)_300px]">
          <div className="space-y-3">
            <Textarea value={idea} onChange={e => setIdea(e.target.value)} placeholder="مثال: إيران منذ 1979 محاصرة من العالم كله ومع ذلك لم تنكسر، صنعت صواريخها ووصلت للفضاء — أنا معها، هذه قناتي وهذا رأيي" className="min-h-[150px] text-sm leading-6" />
            <div className="space-y-1.5">
              <Label>السلسلة</Label>
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="السلسلة">
                {(["", ...CINEMA_SERIES] as const).map(v => (
                  <button key={v || "none"} type="button" role="radio" aria-checked={series === v} onClick={() => pickSeries(v)} title={v ? CINEMA_SERIES_INFO[v].hint : "فكرة حرة"}
                    className={cn("rounded-full border px-3 py-1 text-xs", series === v ? "border-tally bg-tally/15 text-foreground" : "border-border text-muted-foreground hover:border-tally/60")}>
                    {v ? CINEMA_SERIES_INFO[v].label : "حرّة"}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-4 text-xs">
              <label className="flex items-center gap-2"><input type="checkbox" checked={batchMode} onChange={e => setBatchMode(e.target.checked)} /> دفعة: كل سطر حلقة</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={facts} onChange={e => setFacts(e.target.checked)} /> بوابة الحقائق (ويكيبيديا)</label>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>المدة</Label>
                <Select value={seconds} onValueChange={setSeconds}>
                  <SelectTrigger aria-label="المدة"><SelectValue /></SelectTrigger>
                  <SelectContent>{["20", "30", "45", "60", "90", "180", "300", "480", "600", "1200", "1800", "2700", "3600"].map(s => <SelectItem key={s} value={s}>{Number(s) >= 180 ? `${Number(s) / 60} دقيقة — يوتيوب بفصول` : `${s} ثانية`}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>الشكل</Label>
                <Select value={format} onValueChange={v => setFormat(v as "9:16" | "16:9")}>
                  <SelectTrigger aria-label="الشكل"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="9:16">عمودي — ريل</SelectItem><SelectItem value="16:9">عريض — يوتيوب</SelectItem></SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>الصوت</Label>
                <Select value={voice} onValueChange={setVoice}>
                  <SelectTrigger aria-label="الصوت"><SelectValue /></SelectTrigger>
                  <SelectContent>{CINEMA_VOICES.map(v => <SelectItem key={v.id} value={v.id}>{v.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <Button className="w-full bg-tally font-bold text-black hover:bg-tally/90" disabled={(batchMode ? !ideas.length : idea.trim().length < 8) || start.isPending || batch.isPending}
              onClick={() => {
                const common = { seconds: Number(seconds), format, voice, series: series || undefined, facts };
                if (batchMode) batch.mutate({ ...common, ideas: ideas.slice(0, 20) });
                else start.mutate({ ...common, idea });
              }}>
              {start.isPending || batch.isPending ? <RefreshCw className="animate-spin" /> : <Clapperboard />} {batchMode ? `اصنع ${ideas.length || ""} حلقات` : busy ? "أضف للطابور" : "اصنع الفيديو"}
            </Button>
            {j && (
              <div className={cn("rounded-xl border p-3 text-xs", j.status === "failed" ? "border-stop/40 bg-stop/10" : "border-tally/30 bg-tally/5")}>
                <div className="flex items-center justify-between font-semibold"><span>{STATUS[j.status] ?? j.status}</span>{j.status === "recording" && <span className="num">{j.progress}%</span>}</div>
                {stalled && j.status === "reviewing" && <Button size="sm" variant="outline" className="mt-2" disabled={finish.isPending} onClick={() => finish.mutate({ id: j.id })}>توقف قبل النهاية — أكمل الفحص والنشر</Button>}
                {busy && <Progress className="mt-2 h-1.5" value={j.status === "recording" ? j.progress : ({ queued: 0, writing: 8, checking: 14, painting: 17, voicing: 20, pictures: 32, mixing: 90, reviewing: 96 } as Record<string, number>)[j.status] ?? 50} />}
                <div className="mt-2 max-h-40 space-y-0.5 overflow-y-auto font-mono text-[11px] text-muted-foreground">{j.log.slice(-10).map((l, i) => <div key={i}>{l}</div>)}</div>
                {j.video && (
                  <div className="mt-3">
                    <video key={j.video} src={j.video} poster={j.poster} controls playsInline className={cn("mx-auto rounded-lg bg-black", j.options.format === "9:16" ? "max-h-[60vh]" : "w-full")} />
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button asChild size="sm" variant="secondary"><a href={j.video} download={`${j.script?.title ?? "reel"}.mp4`}><Download /> تنزيل MP4</a></Button>
                      {j.options.format === "16:9" && <Button size="sm" variant="outline" disabled={short.isPending} onClick={() => short.mutate({ id: j.id })}>اصنع منه Short عموديًا</Button>}
                    </div>
                  </div>
                )}
                {j.qc && (
                  <div className="mt-3 rounded-lg border border-border p-2">
                    <div className="flex items-center gap-2 font-semibold">
                      {j.qc.verdict === "pass" ? <CircleCheck className="size-4 text-tally" /> : j.qc.verdict === "check" ? <TriangleAlert className="size-4 text-amber-400" /> : <CircleAlert className="size-4 text-stop" />}
                      الفحص: {j.qc.verdict === "pass" ? "سليم" : j.qc.verdict === "check" ? "شاهد هذه النقاط قبل النشر" : "يحتاج إصلاحًا"}
                      {"average" in j.qc.visual && <span className="num text-muted-foreground">· الناقد {j.qc.visual.average}/10</span>}
                      {"wer" in j.qc.voice && <span className="num text-muted-foreground">· مطابقة الصوت {Math.round((1 - j.qc.voice.wer) * 100)}%</span>}
                      {j.qc.file.lufs != null && <span className="num text-muted-foreground">· {j.qc.file.lufs} LUFS</span>}
                    </div>
                    {j.qc.notes.length > 0 && <ul className="mt-1 list-disc space-y-0.5 ps-5 text-[12px] leading-5">{j.qc.notes.slice(0, 12).map((n, i) => <li key={i}>{n}</li>)}</ul>}
                  </div>
                )}
                {j.facts && (
                  <details className="mt-2"><summary className="cursor-pointer text-muted-foreground">الحقائق: {j.facts.claims.filter(c => c.verdict === "supported").length}/{j.facts.claims.length} مدعومة{j.facts.fixed ? " — صُحّح السكربت" : ""}</summary>
                    <ul className="mt-1 space-y-1 text-[12px] leading-5">{j.facts.claims.map((c, i) => <li key={i}><span className={c.verdict === "supported" ? "text-tally" : c.verdict === "contradicted" ? "text-stop" : "text-amber-400"}>{c.verdict === "supported" ? "✓" : c.verdict === "contradicted" ? "✗" : "؟"}</span> {c.claim}{c.note && c.verdict !== "supported" ? ` — ${c.note}` : ""}</li>)}</ul>
                  </details>
                )}
                {j.package && (
                  <div className="mt-3 space-y-2 rounded-lg border border-border p-2">
                    <div className="font-semibold">حزمة النشر</div>
                    {j.package.thumbnail && <img src={`/api/output/cinema/${j.id}/${j.package.thumbnail}`} alt="الصورة المصغّرة" className="w-full max-w-sm rounded-md" />}
                    <div className="text-sm font-medium">{j.package.title}</div>
                    <div className="flex flex-wrap gap-2">
                      <CopyButton text={j.package.title} label="نسخ العنوان" variant="secondary" />
                      <CopyButton text={j.package.description} label="نسخ الوصف" variant="secondary" />
                      <CopyButton text={j.package.tags.join(", ")} label="نسخ الوسوم" variant="secondary" />
                      {j.package.thumbnail && <Button asChild size="sm" variant="secondary"><a href={`/api/output/cinema/${j.id}/${j.package.thumbnail}`} download><Download /> الصورة المصغّرة</a></Button>}
                    </div>
                    {j.package.hooks.length > 0 && <div className="text-[12px] leading-5 text-muted-foreground">بدايات للتجربة: {j.package.hooks.map(h => `«${h}»`).join(" · ")}</div>}
                  </div>
                )}
                {j.script && (
                  <details className="mt-2"><summary className="cursor-pointer text-muted-foreground">التعليق ({j.script.lines.length} جملة)</summary>
                    <ol className="mt-1 list-decimal space-y-1 ps-5 text-[12px] leading-6">{j.script.lines.map((l, i) => <li key={i}>{l.say} <span className="text-muted-foreground">— {l.shots.map(s => s.type).join(" ← ") || "—"}</span></li>)}</ol>
                  </details>
                )}
              </div>
            )}
          </div>
          <aside className="space-y-2">
            <h4 className="text-sm font-semibold">آخر الريلز</h4>
            {(list.data ?? []).map(r => (
              <button key={r.id} type="button" onClick={() => setJobId(r.id)} className={cn("flex w-full items-center gap-2 rounded-lg border p-2 text-start text-xs hover:border-tally", jobId === r.id ? "border-tally" : "border-border")}>
                {r.poster ? <img src={r.poster} alt="" className="h-14 w-9 rounded object-cover" /> : <div className="grid h-14 w-9 place-items-center rounded bg-muted text-[10px]">…</div>}
                <div className="min-w-0"><div className="truncate font-medium">{r.script?.title ?? r.idea.slice(0, 40)}</div><div className="text-muted-foreground">{STATUS[r.status] ?? r.status}{r.running && r.status === "recording" ? ` · ${r.progress}%` : ""}</div></div>
              </button>
            ))}
            {!list.data?.length && <p className="text-xs text-muted-foreground">لا ريلز بعد.</p>}
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  );
}
