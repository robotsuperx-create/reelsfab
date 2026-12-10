import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { CircleAlert, Code2, Download, Paintbrush, RefreshCw, Trash2, Wand2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { CopyButton, EmptyBlock, PageHeader } from "@/components/fab/common";

type Time = "day" | "dawn" | "dusk" | "night";
const TIMES: { id: Time; label: string }[] = [
  { id: "day", label: "نهار" },
  { id: "dawn", label: "فجر" },
  { id: "dusk", label: "غروب" },
  { id: "night", label: "ليل" },
];
const TIME_LABEL = Object.fromEntries(TIMES.map(t => [t.id, t.label])) as Record<Time, string>;
const EXAMPLES = [
  "A football stadium at night seen from the pitch: curved stands, floodlight towers, a big empty scoreboard frame",
  "An oil tanker passing through a narrow strait between rocky cliffs, a navy patrol boat nearby",
  "A parliament building exterior with a wide stair, columns and a dome, empty plaza in front",
  "An underground bunker corridor with concrete walls, pipes, a heavy steel door and caged lamps",
];

/** The paint room: places drawn in code, the way videos are made in code. */
export default function CodeImagePage() {
  const utils = trpc.useUtils();
  const [prompt, setPrompt] = useState("");
  const [time, setTime] = useState<Time>("day");
  const [selected, setSelected] = useState<string | null>(null);
  const list = trpc.cinema.paint.list.useQuery(undefined, { refetchInterval: q => (q.state.data?.tasks.some(t => t.status === "painting") ? 3000 : false) });
  const painting = trpc.cinema.paint.get.useQuery({ id: selected ?? "" }, { enabled: !!selected });
  const start = trpc.cinema.paint.start.useMutation({ onSuccess: () => { toast.success("بدأ الرسم بالكود — يأخذ دقيقة أو دقيقتين"); void utils.cinema.paint.list.invalidate(); }, onError: e => toast.error(e.message) });

  const tasks = list.data?.tasks ?? [];
  const paintings = list.data?.paintings ?? [];
  // A painting that just finished opens by itself.
  const lastDone = tasks.find(t => t.status === "done")?.id;
  useEffect(() => {
    if (lastDone) { setSelected(lastDone); void utils.cinema.paint.get.invalidate({ id: lastDone }); }
  }, [lastDone, utils]);
  useEffect(() => {
    if (!selected && paintings[0]) setSelected(paintings[0].id);
  }, [paintings, selected]);

  return (
    <div>
      <PageHeader
        title="كود ← صورة"
        subtitle="صف المكان بالكلمات فيرسمه الكاتب بالكود بنفس قلم الحلقات المرسومة: حبر وتظليل وألوان الوقت. يُرسم ويُصحَّح ويُراجَع بالنظر مرة، ثم يدخل المكتبة. حين تحتاج حلقة مكانًا لا يوجد في الأنواع الجاهزة، يُرسم هنا تلقائيًا قبل الصوت."
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        <div className="space-y-4">
          <div className="panel space-y-3 p-4">
            <div className="font-display text-sm font-semibold">المكان</div>
            <Textarea dir="auto" rows={5} value={prompt} onChange={e => setPrompt(e.target.value)} placeholder="صف المكان: ماذا يقف أين، المواد، الجو. بالإنجليزية أدق، والعربية تعمل." />
            <div className="flex flex-wrap gap-1.5">
              {TIMES.map(t => (
                <button key={t.id} type="button" onClick={() => setTime(t.id)} className={cn("rounded-full border px-3 py-1 text-xs transition-colors", time === t.id ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:text-foreground")} aria-pressed={time === t.id}>
                  {t.label}
                </button>
              ))}
            </div>
            <Button className="w-full" disabled={start.isPending || prompt.trim().length < 6} onClick={() => start.mutate({ prompt, time })}>
              <Paintbrush className="size-4" /> ارسم بالكود
            </Button>
            <div className="space-y-1 pt-1">
              <div className="text-xs text-muted-foreground">أمثلة</div>
              {EXAMPLES.map(x => (
                <button key={x} type="button" dir="ltr" onClick={() => setPrompt(x)} className="block w-full truncate rounded px-2 py-1 text-left text-xs text-muted-foreground hover:bg-muted hover:text-foreground">{x}</button>
              ))}
            </div>
          </div>
          {tasks.length > 0 && (
            <div className="panel space-y-2 p-4">
              <div className="font-display text-sm font-semibold">على المرسم</div>
              {tasks.map(t => (
                <div key={t.key} className="rounded-md border p-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate" dir="auto">{t.prompt}</span>
                    <span className={cn("shrink-0", t.status === "failed" ? "text-destructive" : t.status === "done" ? "text-emerald-600" : "text-amber-600")}>{t.status === "painting" ? "يرسم…" : t.status === "done" ? "جاهز" : "تعثّر"}</span>
                  </div>
                  {t.status === "painting" && t.log.length > 0 && <div className="mt-1 truncate text-muted-foreground">{t.log[t.log.length - 1]}</div>}
                  {t.error && <div className="mt-1 text-destructive">{t.error}</div>}
                  {t.status === "done" && t.id && <button type="button" className="mt-1 underline" onClick={() => setSelected(t.id!)}>افتح</button>}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="min-w-0 space-y-4">
          {painting.data ? <PaintingView key={painting.data.id + painting.data.updated} p={painting.data} onRemoved={() => setSelected(null)} /> : paintings.length === 0 && !tasks.length ? (
            <EmptyBlock title="المكتبة فارغة">صف أول مكان واضغط «ارسم بالكود». كل ما يُرسم هنا أو داخل حلقة يُحفظ ليُعاد استعماله.</EmptyBlock>
          ) : null}
          {paintings.length > 0 && (
            <div>
              <div className="mb-2 font-display text-sm font-semibold">المكتبة ({paintings.length})</div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                {paintings.map(p => (
                  <button key={p.id} type="button" onClick={() => setSelected(p.id)} className={cn("group overflow-hidden rounded-lg border text-right transition-shadow focus-visible:ring-2 focus-visible:ring-ring", selected === p.id ? "ring-2 ring-foreground" : "hover:shadow-md")}>
                    <img src={p.url} alt="" loading="lazy" className="aspect-video w-full bg-muted object-cover" />
                    <div className="flex items-center justify-between gap-2 px-2 py-1.5 text-[11px]">
                      <span className="truncate text-muted-foreground" dir="auto">{p.prompt}</span>
                      <span className="shrink-0">{TIME_LABEL[p.time as Time] ?? p.time}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function PaintingView({ p, onRemoved }: { p: { id: string; prompt: string; time: string; code: string; url: string }; onRemoved: () => void }) {
  const utils = trpc.useUtils();
  const [code, setCode] = useState(p.code);
  const [note, setNote] = useState("");
  const [showCode, setShowCode] = useState(false);
  const refresh = () => { void utils.cinema.paint.list.invalidate(); void utils.cinema.paint.get.invalidate({ id: p.id }); };
  const save = trpc.cinema.paint.save.useMutation({ onSuccess: () => { toast.success("رُسم من جديد"); refresh(); }, onError: e => toast.error(e.message) });
  const revise = trpc.cinema.paint.revise.useMutation({ onSuccess: () => { toast.success("التعديل على المرسم"); setNote(""); void utils.cinema.paint.list.invalidate(); }, onError: e => toast.error(e.message) });
  const remove = trpc.cinema.paint.remove.useMutation({ onSuccess: () => { refresh(); onRemoved(); }, onError: e => toast.error(e.message) });
  const backdrop = useMemo(() => JSON.stringify({ id: `place-${p.id.slice(0, 8)}`, draw: { kind: "custom", time: p.time, prompt: p.prompt, code: p.code } }), [p]);
  const edited = code !== p.code;

  return (
    <div className="panel overflow-hidden">
      <img src={p.url} alt={p.prompt} className="aspect-video w-full bg-muted object-cover" />
      <div className="space-y-3 p-4">
        <p className="text-sm" dir="auto">{p.prompt}</p>
        <div className="flex flex-wrap items-center gap-2">
          {TIMES.map(t => (
            <Button key={t.id} size="sm" variant={p.time === t.id ? "default" : "outline"} disabled={save.isPending || p.time === t.id} onClick={() => save.mutate({ id: p.id, time: t.id })}>{t.label}</Button>
          ))}
          <span className="mx-1 h-5 w-px bg-border" />
          <Button size="sm" variant="outline" asChild><a href={p.url} download={`place-${p.id}.jpg`}><Download className="size-4" /> تنزيل</a></Button>
          <CopyButton text={backdrop} label="انسخ كخلفية للسكربت" />
          <Button size="sm" variant="outline" onClick={() => setShowCode(v => !v)}><Code2 className="size-4" /> {showCode ? "أخفِ الكود" : "الكود"}</Button>
          <Button size="sm" variant="ghost" className="text-destructive" disabled={remove.isPending} onClick={() => remove.mutate({ id: p.id })}><Trash2 className="size-4" /> احذف</Button>
        </div>
        <div className="flex gap-2">
          <Textarea dir="auto" rows={2} value={note} onChange={e => setNote(e.target.value)} placeholder="اطلب تعديلًا بالكلمات: «أضف أعلامًا كثيرة»، «اجعل البرج أعلى»، «مطر خفيف»…" />
          <Button className="shrink-0 self-stretch" disabled={revise.isPending || note.trim().length < 3} onClick={() => revise.mutate({ id: p.id, note })}><Wand2 className="size-4" /> عدّل</Button>
        </div>
        {showCode && (
          <div className="space-y-2">
            <Textarea dir="ltr" spellCheck={false} rows={18} value={code} onChange={e => setCode(e.target.value)} className="font-mono text-xs leading-5" />
            <div className="flex items-center gap-2">
              <Button size="sm" disabled={!edited || save.isPending} onClick={() => save.mutate({ id: p.id, code })}><RefreshCw className={cn("size-4", save.isPending && "animate-spin")} /> ارسم الكود</Button>
              {edited && <Button size="sm" variant="ghost" onClick={() => setCode(p.code)}>تراجع</Button>}
              {save.error && <span className="flex items-center gap-1 text-xs text-destructive"><CircleAlert className="size-3.5" /> الصورة القديمة باقية</span>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
