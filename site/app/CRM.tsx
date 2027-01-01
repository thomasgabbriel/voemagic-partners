import TaskCalendar from "./TaskCalendar";
import { type TaskKind, isCustom, shortName } from "./TaskKind";
import { FlightDuration } from "./FlightDuration";
import { spain, fromBrasilia } from "./NoticeTime";
import Notices from "./Notices";
import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ClipboardList,
  Columns3,
  List,
  GripVertical,
  Check,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
  CalendarDays,
  Plane,
  MessagesSquare,
  Ticket,
  RefreshCw,
} from "lucide-react";
import "./crm.css";

const kinds = {
  checkin: { name: "Realizar check-in", icon: Plane },
  followup: { name: "Realizar follow-up com o cliente", icon: MessagesSquare },
  return: { name: "Comprar passagem de volta cancelável", icon: Ticket },
};
function taskName(kind: TaskKind) {
  return isCustom(kind) ? shortName(kind) : kinds[kind].name;
}

function TaskKindField({
  initial = "checkin",
  customReady,
}: {
  initial?: TaskKind;
  customReady: boolean;
}) {
  const [selected, select] = useState(isCustom(initial) ? "custom" : initial);
  const [title, setTitle] = useState(
    isCustom(initial) ? shortName(initial) : "",
  );
  return (
    <>
      <label>
        Tipo de tarefa
        <select
          name="kind"
          value={selected}
          onChange={(e) => select(e.target.value)}
        >
          {Object.entries(kinds).map(([v, k]) => (
            <option key={v} value={v}>
              {k.name}
            </option>
          ))}
          {customReady && <option value="custom">Outra tarefa</option>}
        </select>
      </label>
      {selected === "custom" && (
        <label>
          Nome da tarefa
          <input
            type="text"
            placeholder="Ex. Confirmar bagagem"
            required
            maxLength={100}
            value={title}
            onChange={(e) => {
              const text = e.currentTarget.value;
              e.currentTarget.setCustomValidity(
                text.trim() ? "" : "Informe o nome da tarefa.",
              );
              setTitle(text);
            }}
          />
        </label>
      )}
      <input
        type="hidden"
        name="task_kind"
        value={selected === "custom" ? "custom:" + title.trim() : selected}
      />
    </>
  );
}

export type Task = {
  id: string;
  revision: number;
  lead: string | null;
  batch_id?: string | null;
  customer: string;
  phone: string;
  kind: TaskKind;
  reminder: string;
  before_minutes?: number | null;
  alerts?: number[] | null;
  notes: string;
  progress: boolean;
  done: boolean;
  sync: "ok" | "pending" | "error";
};
type Result = {
  tasks: Task[];
  online: boolean;
  queue: number;
  positions?: Record<string, { stage: Stage; version: string }>;
};
type Lead = Record<string, any>;
const columns = [
  { id: "todo", label: "A fazer" },
  { id: "doing", label: "Em andamento" },
  { id: "complete", label: "Concluídas" },
] as const;
type Stage = (typeof columns)[number]["id"];
const stageOf = (t: Task): Stage =>
  t.done ? "complete" : t.progress ? "doing" : "todo";
type SaleCard = {
  id: string;
  lead: string;
  customer: string;
  phone: string;
  kind: null;
  stage: Stage;
  version?: string;
};
type Card = Task | SaleCard;
type Drag = { task: Card; x: number; y: number; over?: Stage };
const groupKey = (t: Card) =>
  "stage" in t ? t.lead : (t.lead ?? t.batch_id ?? t.id);
function groupStage(group: Task[]): Stage {
  if (group.every((t) => t.done)) return "complete";
  return group.some((t) => !t.done && t.progress) ? "doing" : "todo";
}
const formatter = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const local = (t: string | number) =>
  formatter.format(new Date(t)).replace(" ", "T");
const statusOf = (t: Task, now: number) =>
  t.done ? "Concluída" : Date.parse(t.reminder) < now ? "Atrasada" : "Pendente";
const colors = { Concluída: "won", Atrasada: "lost", Pendente: "pending" };
const empty = { customer: "", phone: "", lead: "", kind: "checkin", notes: "" };
const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

function offsetLabel(minutes: number) {
  return minutes === 0
    ? "No horário do voo"
    : minutes === 30
      ? "30 min antes do voo"
      : minutes / 60 + " h antes do voo";
}
function Flight({
  lead,
  showIssuers = false,
  children,
}: {
  lead?: Lead;
  showIssuers?: boolean;
  children?: React.ReactNode;
}) {
  if (!lead) return null;
  const issuers = showIssuers && (lead.ticket_issuer || lead.return_issuer);
  if (
    !lead.flight_time &&
    !lead.airline &&
    !lead.flight_minutes &&
    !lead.booking_locator &&
    !lead.passenger_surname &&
    !issuers &&
    !children
  )
    return null;
  return (
    <div className="flightLabel">
      {lead.flight_time && (
        <>
          <Plane /> Voo de ida · {lead.departure.split("-").reverse().join("/")}{" "}
          às {lead.flight_time.slice(0, 5)} (Brasília)
          <small className="esTime">
            Madri · {spain(fromBrasilia(lead.departure, lead.flight_time))}
          </small>
        </>
      )}
      {lead.airline && (
        <div className="flightAirline">Companhia aérea · {lead.airline}</div>
      )}
      <FlightDuration minutes={lead.flight_minutes} />
      {lead.booking_locator && (
        <div className="flightBooking">
          <b>Localizador</b> · {lead.booking_locator}
        </div>
      )}
      {lead.passenger_surname && (
        <div className="flightBooking">
          <b>Sobrenome Passageiro</b> · {lead.passenger_surname}
        </div>
      )}
      {issuers && (
        <div className="flightIssuers">
          {lead.ticket_issuer && (
            <div>
              <b>Emissor</b> · {lead.ticket_issuer}
            </div>
          )}
          {lead.return_issuer && (
            <div>
              <b>Emissor Volta Cancelada</b> · {lead.return_issuer}
            </div>
          )}
        </div>
      )}
      {children}
    </div>
  );
}
function alertOffsets(t: Partial<Task>) {
  return t.before_minutes == null
    ? []
    : t.alerts?.length
      ? t.alerts
      : [t.before_minutes];
}
// A tarefa vence no último aviso. Até lá o cartão mostra o próximo.
function nextAlert(t: Task, now: number) {
  if (t.done || t.before_minutes == null) return t.reminder;
  const flight = Date.parse(t.reminder) + t.before_minutes * 60000;
  const next = alertOffsets(t)
    .map((m) => flight - m * 60000)
    .find((date) => date >= now);
  return next == null ? t.reminder : new Date(next).toISOString();
}
function Reminder({
  lead,
  draft,
  onFixed,
}: {
  lead?: Lead;
  draft: Partial<Task>;
  onFixed: () => void;
}) {
  const [chosen, setChosen] = useState(() => alertOffsets(draft));
  const [fixed, setFixed] = useState(
    draft.reminder ? local(draft.reminder) : "",
  );
  const flight = lead?.flight_time
    ? fromBrasilia(lead.departure, lead.flight_time)
    : null;
  const active = flight == null ? [] : chosen;
  const last = active.at(-1);
  return (
    <>
      <input type="hidden" name="before_minutes" value={last ?? ""} />
      <input type="hidden" name="alerts" value={active.join(",")} />
      {flight !== null && (
        <fieldset className="alertChoices">
          <legend>Quando avisar</legend>
          <small>Marque até 5 avisos antes do voo.</small>
          <div className="alertTimes">
            {[4320, 2880, 1440, 720, 360, 180, 120, 60, 30, 0, 10080].map(
              (m) => {
                const selected = active.includes(m);
                return (
                  <label key={m}>
                    <input
                      type="checkbox"
                      checked={selected}
                      disabled={!selected && active.length >= 5}
                      onChange={() => {
                        setChosen(
                          selected
                            ? active.filter((v) => v !== m)
                            : [...active, m].sort((a, b) => b - a),
                        );
                      }}
                    />
                    <span>
                      {m === 0 ? "No voo" : m === 30 ? "30 min" : m / 60 + " h"}
                    </span>
                  </label>
                );
              },
            )}
          </div>
          {active.length > 0 && (
            <>
              <div className="alertSchedule">
                <b>Horários do mesmo aviso</b>
                {active.map((m) => {
                  const [day, hour] = local(flight - m * 60000).split("T");
                  return (
                    <div key={m}>
                      <span>
                        {m === 0
                          ? "No voo"
                          : m === 30
                            ? "30 min antes"
                            : m / 60 + " h antes"}
                      </span>
                      <time>
                        Brasília · {day.split("-").reverse().join("/")} · {hour}
                        <small className="esTime">
                          Madri · {spain(flight - m * 60000)}
                        </small>
                      </time>
                    </div>
                  );
                })}
              </div>
              <small>Os avisos acompanham as mudanças do voo.</small>
              <button
                type="button"
                onClick={() => {
                  setChosen([]);
                  setFixed(local(flight - (last ?? 0) * 60000));
                  onFixed();
                }}
              >
                Usar data e hora fixas
              </button>
            </>
          )}
        </fieldset>
      )}
      {last != null ? (
        <input type="hidden" name="local_time" value="" />
      ) : (
        <label>
          Data e horário do lembrete (Brasília)
          <input
            name="local_time"
            type="datetime-local"
            required
            value={fixed}
            onChange={(e) => setFixed(e.target.value)}
          />
          {fixed && (
            <small className="esTime" aria-live="polite">
              Em Madri · {spain(Date.parse(fixed + "-03:00"))}
            </small>
          )}
        </label>
      )}
    </>
  );
}
export default function CRM({
  db,
  onIssuersSaved,
  leads,
}: {
  db: SupabaseClient;
  leads: Lead[];
  onIssuersSaved: (updated: Lead) => void;
}) {
  const [data, setData] = useState<Result>(),
    [error, fail] = useState(""),
    [message, say] = useState(""),
    [now, tick] = useState(Date.now),
    [query, search] = useState(""),
    [filter, select] = useState(""),
    [kind, choose] = useState(""),
    [busy, lock] = useState(false),
    [reload, refresh] = useState(0),
    [draft, setDraft] = useState<Partial<Task>>(),
    [detail, setDetail] = useState("");
  const [view, setView] = useState<"board" | "list" | "calendar">("board");
  const board = view === "board";
  const [drag, setDrag] = useState<Drag>();
  const start = useRef<{
    task: Card;
    pointer: number;
    x: number;
    y: number;
    moving: boolean;
  } | null>(null);
  function target(x: number, y: number) {
    return document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-stage]")
      ?.dataset.stage as Stage | undefined;
  }
  function cancel() {
    start.current = null;
    setDrag(undefined);
  }
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") cancel();
    };
    window.addEventListener("keydown", escape);
    window.addEventListener("blur", cancel);
    return () => {
      window.removeEventListener("keydown", escape);
      window.removeEventListener("blur", cancel);
    };
  }, []);
  function move(t: Card, stage?: Stage) {
    if ("stage" in t) {
      if (stage && stage !== t.stage)
        void change(
          stage,
          { id: t.id, customer: t.customer },
          { version: t.version },
          "crm_move_sale",
        );
      return;
    }
    const group = groups.get(groupKey(t));
    if (!stage || !group || stage === groupStage(group)) return;
    if (group.length === 1) {
      void change(stage, t);
      return;
    }
    const open = group.filter((item) => !item.done);
    const moving = open.length ? open : group;
    if (
      stage === "complete" &&
      moving.length > 1 &&
      !window.confirm(
        "Concluir todas as " +
          moving.length +
          " tarefas em aberto deste cartão?",
      )
    )
      return;
    void change(stage, t, {
      members: moving.map(({ id, revision }) => ({ id, revision })),
    });
  }
  function grab(e: React.PointerEvent<HTMLDivElement>, task: Card) {
    const node = e.target as HTMLElement;
    if (
      ("stage" in task && !data?.positions) ||
      !board ||
      busy ||
      e.button !== 0 ||
      !e.isPrimary ||
      node.closest("button, a, select, .crmNotes")
    )
      return;
    if (e.pointerType !== "mouse" && !node.closest(".grip")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = {
      task,
      pointer: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      moving: false,
    };
  }
  function slide(e: React.PointerEvent) {
    const s = start.current;
    if (!s || s.pointer !== e.pointerId) return;
    const { clientX: x, clientY: y } = e;
    if (!s.moving && Math.hypot(s.x - x, s.y - y) < 5) return;
    s.moving = true;
    setDrag({ task: s.task, x, y, over: target(x, y) });
  }
  function drop(e: React.PointerEvent) {
    const s = start.current;
    if (!s || s.pointer !== e.pointerId) return;
    if (s.moving) move(s.task, target(e.clientX, e.clientY));
    cancel();
  }
  const reveal = useRef<string | null>(null);
  useEffect(() => {
    if (!board || !data || !reveal.current) return;
    const card = document.getElementById("crm-" + reveal.current);
    if (card) card.scrollIntoView({ block: "nearest", inline: "center" });
    reveal.current = null;
  }, [data, board]);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let active = true,
      fetching = false;
    async function load() {
      if (fetching) return;
      fetching = true;
      let { data, error } = await db.rpc("crm_board");
      if (error?.code === "PGRST202")
        ({ data, error } = await db.rpc("crm_tasks"));
      fetching = false;
      if (!active) return;
      if (error) {
        fail(
          error.code === "P0001"
            ? error.message
            : "Não foi possível carregar o CRM. Tente atualizar.",
        );
        setData(undefined);
      } else {
        if (!dialog.current?.open) fail("");
        setData(data);
        tick(Date.now());
      }
    }
    load();
    const timer = setInterval(() => {
      if (!document.hidden) load();
    }, 20000);
    window.addEventListener("focus", load);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", load);
    };
  }, [db, reload]);
  useEffect(() => {
    if (draft && !dialog.current?.open) dialog.current?.showModal();
  }, [draft]);
  const [rows, setRows] = useState([0]);
  const nextRow = useRef(1);
  const [changed, setChanged] = useState(false);
  function edit(t?: Task, lead?: Lead, day?: string) {
    setChanged(false);
    setRows([0]);
    say("");
    fail("");
    setDraft(
      t
        ? { ...t, lead: leads.some((l) => l.id === t.lead) ? t.lead : "" }
        : {
            ...empty,
            ...(day
              ? { reminder: new Date(fromBrasilia(day, "09:00")).toISOString() }
              : {}),
            kind: "checkin",
            ...(lead
              ? { lead: lead.id, customer: lead.customer, phone: lead.phone }
              : {}),
          },
    );
  }
  const [issuers, setIssuers] = useState<{
    id: string;
    revision: number;
    ticket_issuer: string;
    return_issuer: string;
  }>();
  const [issuerError, setIssuerError] = useState("");
  function cancelIssuers() {
    setIssuers(undefined);
    setIssuerError("");
  }
  async function saveIssuers() {
    if (!issuers || busy) return;
    lock(true);
    setIssuerError("");
    try {
      const { data, error } = await db
        .rpc("crm_update_issuers", { d: issuers })
        .abortSignal(AbortSignal.timeout(15000));
      if (error || !data) {
        setIssuerError(
          error?.code === "P0001"
            ? error.message
            : "Não foi possível confirmar a alteração. Confira os emissores antes de tentar novamente.",
        );
        return;
      }
      onIssuersSaved(data);
      cancelIssuers();
    } catch {
      setIssuerError(
        "Sem confirmação do servidor. Confira a venda antes de tentar novamente.",
      );
    } finally {
      lock(false);
    }
  }
  function close() {
    cancelIssuers();
    dialog.current?.close();
    setDraft(undefined);
    fail("");
  }
  async function change(
    action: string,
    t: Partial<Task>,
    fields?: Record<string, unknown>,
    rpc = "crm_change",
  ) {
    if (busy) return;
    if (
      action === "delete" &&
      !window.confirm(
        "Excluir a tarefa de " +
          t.customer +
          " e remover seu evento da agenda? O lead será preservado.",
      )
    )
      return;
    lock(true);
    fail("");
    say("");
    const { data: id, error } = await db
      .rpc(rpc, {
        d: { action, id: t.id, revision: t.revision, ...fields },
      })
      .abortSignal(AbortSignal.timeout(15000))
      .then(
        (result) => result,
        () => ({ data: null, error: { code: "", message: "" } }),
      );
    lock(false);
    if (error) {
      fail(
        error.code === "P0001"
          ? error.message
          : "Não foi possível salvar. Verifique a conexão e os campos.",
      );
      refresh((v) => v + 1);
      return;
    }
    close();
    setDetail("");
    refresh((v) => v + 1);
    const destination = columns.find((c) => c.id === action);
    if (board && (destination || action === "create" || action === "batch"))
      reveal.current = id;
    if (destination) {
      select("");
      say(t.customer + " · " + destination.label);
      return;
    }
    if (action === "create" || action === "batch") {
      search("");
      select("");
      choose("");
    }
    say(
      action === "batch"
        ? rows.length + " tarefas salvas."
        : action === "delete"
          ? "Tarefa excluída."
          : "Tarefa salva.",
    );
  }
  const selectedLead = leads.find((l) => l.id === draft?.lead);
  const tasks = [...(data?.tasks || [])].sort(
    (a, b) =>
      Number(a.done) - Number(b.done) ||
      Date.parse(nextAlert(a, now)) - Date.parse(nextAlert(b, now)),
  );
  // A migração instala a duração e os tipos personalizados na mesma transação.
  const customReady =
    leads.some((lead) => "flight_minutes" in lead) ||
    tasks.some((task) => isCustom(task.kind));
  const byLead = new Map(leads.map((l) => [l.id, l]));
  const term = normalize(query.trim());
  function matchLead(l?: Lead) {
    return (
      !!l &&
      normalize(
        [
          l.customer,
          l.phone,
          l.influencer,
          l.origin,
          l.destination,
          l.booking_locator,
          l.passenger_surname,
        ].join(" "),
      ).includes(term)
    );
  }
  const shown = tasks.filter(
    (t) =>
      (!kind || (kind === "custom" ? isCustom(t.kind) : t.kind === kind)) &&
      (!filter || statusOf(t, now) === filter) &&
      (normalize(
        t.customer + " " + t.phone + " " + taskName(t.kind) + " " + t.notes,
      ).includes(term) ||
        matchLead(byLead.get(t.lead))),
  );
  const groups = new Map<string, Task[]>();
  for (const task of tasks) {
    const key = groupKey(task);
    const group = groups.get(key);
    if (group) group.push(task);
    else groups.set(key, [task]);
  }
  const matches = new Set(shown.map(groupKey));
  const visibleGroups = Array.from(groups.values()).filter((group) =>
    matches.has(groupKey(group[0])),
  );
  const sales: SaleCard[] =
    data && !kind && (!filter || filter === "Sem tarefas")
      ? leads
          .filter(
            (l) =>
              l.confirmed && !l.deleted_at && !groups.has(l.id) && matchLead(l),
          )
          .map((l) => ({
            id: l.id,
            lead: l.id,
            customer: l.customer,
            phone: l.phone,
            kind: null,
            stage: data.positions?.[l.id]?.stage ?? "todo",
            version: data.positions?.[l.id]?.version,
          }))
      : [];
  const today = local(now).slice(0, 10);
  function renderGroup(t: Card) {
    const group = groups.get(groupKey(t)) ?? [];

    const lead = byLead.get(t.lead);
    const target = group.find((item) => !item.done) ?? group.at(-1);
    const done = group.filter((item) => item.done).length;
    return (
      <div
        key={groupKey(t)}
        id={"stage" in t ? "crm-" + t.id : undefined}
        className={
          "crmRow groupCard" + (drag?.task.id === t.id ? " moving" : "")
        }
        onPointerDown={(e) => grab(e, t)}
        onPointerMove={slide}
        onPointerUp={drop}
        onLostPointerCapture={cancel}
        onPointerCancel={cancel}
      >
        <div className="cardTop">
          <span className="grip" title="Arrastar cartão">
            <GripVertical />
          </span>
          <span className="groupName">{lead?.customer || t.customer}</span>
          {group.length > 1 && (
            <span className="groupCount" title="Tarefas concluídas">
              {done}/{group.length} concluídas
            </span>
          )}
          <button
            type="button"
            className="cardEditLead"
            title={target ? "Editar tarefa" : "Adicionar tarefa"}
            aria-label={
              (target ? "Editar cartão de " : "Adicionar tarefa para ") +
              (lead?.customer || t.customer)
            }
            disabled={busy}
            onClick={() => edit(target, lead)}
          >
            <Pencil />
          </button>
        </div>
        {lead && (
          <div className="groupContact ownerLine">
            <span>
              Influencer · <b>{lead.influencer || "Não identificado"}</b>
            </span>
            {lead.confirmed && <span>Venda Confirmada</span>}
          </div>
        )}
        <div className="groupContact">
          <a
            href={"https://wa.me/" + t.phone.slice(1)}
            target="_blank"
            rel="noreferrer"
          >
            {t.phone}
          </a>
          {lead && (
            <span>
              {lead.origin} → {lead.destination}
            </span>
          )}
        </div>
        <Flight lead={lead} />
        {group.length > 1 && (
          <progress
            aria-label="Tarefas concluídas"
            max={group.length}
            value={done}
          />
        )}
        {group.map((item) => {
          const next = nextAlert(item, now);
          const [date, hour] = local(next).split("T");
          const day = date.split("-").reverse().join("/");
          const state = statusOf(item, now);
          const title =
            taskName(item.kind) +
            " · " +
            day +
            " às " +
            hour +
            " (Brasília) · Madri · " +
            spain(next) +
            " · " +
            state;
          return (
            <button
              type="button"
              key={item.id}
              id={"crm-" + item.id}
              className={"compactTask " + colors[state]}
              disabled={busy}
              aria-label={"Editar tarefa de " + item.customer + " · " + title}
              title={title}
              onClick={() => edit(item)}
            >
              <span className="taskTitle">
                {item.done ? <Check /> : <i />}
                {shortName(item.kind)}
              </span>
              <time dateTime={next}>
                BR · {day} · {hour}
                <span className="esTime">ES · {spain(next)}</span>
              </time>
              <Pencil />
            </button>
          );
        })}
        {lead && (
          <div className="addLinked">
            {!group.length && <span>Sem tarefas</span>}
            <button
              type="button"
              disabled={busy}
              onClick={() => edit(undefined, lead)}
            >
              <Plus />
              Adicionar tarefa
            </button>
          </div>
        )}
        <label className="groupStage">
          Mover cartão
          <select
            disabled={busy || ("stage" in t && !data?.positions)}
            value={"stage" in t ? t.stage : groupStage(group)}
            onChange={(e) => move(t, e.target.value as Stage)}
          >
            {columns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    );
  }
  function renderRow(t: Task) {
    const [day, hour] = local(nextAlert(t, now)).split("T"),
      state = statusOf(t, now),
      Icon = isCustom(t.kind) ? ClipboardList : kinds[t.kind].icon;
    const lead = byLead.get(t.lead);
    return (
      <div key={t.id} id={"crm-" + t.id} className="crmRow">
        <div className="crmGrid">
          <div className="crmTime">
            <b>{day === today ? "Hoje" : day.split("-").reverse().join("/")}</b>
            <small>Brasília · {hour}</small>
            <small className="esTime">Madri · {spain(nextAlert(t, now))}</small>
          </div>
          <div>
            <b>{t.customer}</b>
            {lead && (
              <small>
                Influencer · {lead.influencer || "Não identificado"}
              </small>
            )}
            <a
              href={"https://wa.me/" + t.phone.slice(1)}
              target="_blank"
              rel="noreferrer"
            >
              {t.phone}
            </a>
          </div>
          <div className="crmKind">
            <Icon /> {taskName(t.kind)}
            <small>
              {lead
                ? lead.origin + " → " + lead.destination
                : t.lead
                  ? "Lead indisponível"
                  : "Sem vínculo"}
            </small>
            <Flight lead={lead} />
            {t.before_minutes != null && !t.done && (
              <small>{alertOffsets(t).map(offsetLabel).join(" · ")}</small>
            )}
            {t.notes && (
              <button
                className="crmExpand"
                aria-expanded={detail === t.id}
                onClick={() => setDetail(detail === t.id ? "" : t.id)}
              >
                {detail === t.id ? "Ocultar observações" : "Ver observações"}
              </button>
            )}
          </div>
          <div className="sync">
            <span className={"tag " + colors[state]}>{state}</span>
            <small>
              {t.sync === "ok"
                ? t.done
                  ? "Evento removido"
                  : "Sincronizada"
                : t.sync === "error"
                  ? "Falha na agenda · nova tentativa automática"
                  : "Agenda pendente"}
            </small>
          </div>
          <div className="crmActions">
            {!t.done && (
              <button
                disabled={busy}
                aria-label={"Concluir tarefa de " + t.customer}
                title="Concluir tarefa"
                onClick={() => change("complete", t)}
              >
                <Check />
              </button>
            )}
            <button
              disabled={busy}
              aria-label={"Editar tarefa de " + t.customer}
              title="Editar tarefa"
              onClick={() => edit(t)}
            >
              <Pencil />
            </button>
            <button
              disabled={busy}
              aria-label={"Excluir tarefa de " + t.customer}
              title="Excluir tarefa"
              onClick={() => change("delete", t)}
            >
              <Trash2 />
            </button>
          </div>
        </div>
        {detail === t.id && <p className="crmNotes">{t.notes}</p>}
      </div>
    );
  }

  return (
    <div className="crm">
      <div className="bar">
        <div>
          <h1>CRM</h1>
          <p>
            Agende em Brasília (BR) · Veja também Madri (ES)
            <small className="zoneNow">
              Agora · Brasília {local(now).slice(11)} · Madri{" "}
              {spain(now).slice(-5)}
            </small>
          </p>
        </div>
        <div className="noticeActions">
          <Notices db={db} />
          <button
            className="primary"
            onClick={() => edit()}
            disabled={!data || busy}
          >
            <Plus />
            Nova tarefa
          </button>
        </div>
      </div>
      <section>
        {["Pendente", "Atrasada", "Concluída"].map((s, i) => (
          <article key={s}>
            {["Pendentes", "Atrasadas", "Concluídas"][i]}
            <strong>
              {tasks.filter((t) => statusOf(t, now) === s).length}
            </strong>
          </article>
        ))}
        <article>
          Para hoje
          <strong>
            {
              tasks.filter(
                (t) => !t.done && local(nextAlert(t, now)).startsWith(today),
              ).length
            }
          </strong>
        </article>
      </section>
      {message && <p role="status">{message}</p>}
      {error && !draft && <p role="alert">{error}</p>}
      <div className="panel">
        <div className="filters">
          <div className="search">
            <Search />
            <input
              aria-label="Pesquisar tarefas"
              value={query}
              onChange={(e) => search(e.target.value)}
              placeholder="Cliente, localizador, sobrenome, tarefa, influencer, WhatsApp ou observações"
            />
          </div>
          <select
            aria-label="Filtrar tipo"
            value={kind}
            onChange={(e) => {
              choose(e.target.value);
              if (e.target.value === "departure") select("");
            }}
          >
            <option value="">Todos os tipos</option>
            {view === "calendar" && (
              <option value="departure">Embarques</option>
            )}
            {Object.entries(kinds).map(([v, k]) => (
              <option key={v} value={v}>
                {k.name}
              </option>
            ))}
            {customReady && (
              <option value="custom">Tarefas personalizadas</option>
            )}
          </select>
          <select
            aria-label="Filtrar status"
            disabled={kind === "departure"}
            value={filter}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">Todos os status</option>
            {view !== "calendar" && <option>Sem tarefas</option>}
            {Object.keys(colors).map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <button
            aria-label="Atualizar tarefas"
            onClick={() => refresh((v) => v + 1)}
          >
            <RefreshCw />
          </button>
        </div>
        <div className="boardTools">
          <div>
            <button
              aria-pressed={board}
              onClick={() => {
                if (kind === "departure") choose("");
                setView("board");
              }}
            >
              <Columns3 />
              Quadro
            </button>
            <button
              aria-pressed={view === "list"}
              onClick={() => {
                if (kind === "departure") choose("");
                setView("list");
              }}
            >
              <List />
              Lista
            </button>
            <button
              aria-pressed={view === "calendar"}
              onClick={() => {
                setView("calendar");
                if (filter === "Sem tarefas") select("");
              }}
            >
              <CalendarDays /> Calendário
            </button>
          </div>
          {board && (
            <small>Arraste pela alça ou escolha a etapa no cartão.</small>
          )}
        </div>
        {view === "list" && (
          <div className="crmGrid crmHead">
            <span>Lembrete</span>
            <span>Cliente</span>
            <span>Tarefa</span>
            <span>Status</span>
            <span>Ações</span>
          </div>
        )}
        {view !== "calendar" && !shown.length && !sales.length && (
          <p className="crmEmpty">
            {!data
              ? error
                ? "CRM indisponível"
                : "Carregando tarefas…"
              : tasks.length || term || filter || kind
                ? "Nenhum resultado para os filtros."
                : "Nenhuma tarefa cadastrada. Use Nova tarefa para começar."}
          </p>
        )}
        {view === "calendar" ? (
          data && (
            <TaskCalendar
              today={today}
              edit={edit}
              create={(day) => edit(undefined, undefined, day)}
              departures={
                !filter && (!kind || kind === "departure")
                  ? leads
                      .filter(
                        (l) =>
                          l.confirmed &&
                          !l.deleted_at &&
                          l.departure &&
                          l.flight_time &&
                          matchLead(l),
                      )
                      .map((l) => ({
                        task: null,
                        id: l.id,
                        customer: l.customer,
                        day: l.departure,
                        hour: l.flight_time.slice(0, 5),
                        at: fromBrasilia(l.departure, l.flight_time),
                        route:
                          l.origin && l.destination
                            ? l.origin + " → " + l.destination
                            : "",
                        airline: l.airline,
                      }))
                  : []
              }
              entries={shown.flatMap((task) => {
                const offsets = alertOffsets(task);
                const lead = byLead.get(task.lead);
                return (offsets.length ? offsets : [null]).map((offset) => {
                  const at =
                    Date.parse(task.reminder) +
                    ((task.before_minutes ?? 0) - (offset ?? 0)) * 60000;
                  const [day, hour] = local(at).split("T");
                  return {
                    task,
                    at,
                    day,
                    hour,
                    advance: offset === null ? "" : offsetLabel(offset),
                    route:
                      lead?.origin && lead.destination
                        ? lead.origin + " → " + lead.destination
                        : "",
                    status: statusOf(task, now),
                  };
                });
              })}
            />
          )
        ) : board ? (
          <div className="kanban">
            {columns.map((c) => {
              const unassigned = sales.filter((t) => t.stage === c.id);
              const cards = visibleGroups.filter(
                (group) => groupStage(group) === c.id,
              );
              return (
                <div
                  key={c.id}
                  data-stage={c.id}
                  className={"lane" + (drag?.over === c.id ? " over" : "")}
                >
                  <div className="laneTitle">
                    {c.label}
                    <span>{cards.length + unassigned.length}</span>
                  </div>
                  {cards.map((g) => renderGroup(g[0]))}
                  {unassigned.map(renderGroup)}
                  {!cards.length && !unassigned.length && (
                    <div className="dropHint">Solte um cartão aqui</div>
                  )}
                </div>
              );
            })}
            {drag && (
              <>
                <div className="dropBar">
                  {columns.map((c) => (
                    <div
                      key={c.id}
                      data-stage={c.id}
                      className={drag.over === c.id ? "over" : ""}
                    >
                      {c.label}
                    </div>
                  ))}
                </div>
                <div
                  className="floatingCard"
                  style={{
                    left: Math.max(
                      4,
                      Math.min(window.innerWidth - 218, drag.x - 50),
                    ),
                    top: drag.y > 90 ? drag.y - 76 : drag.y + 16,
                  }}
                >
                  {drag.task.customer}
                  <small>
                    {"stage" in drag.task
                      ? "Venda Confirmada"
                      : (groups.get(groupKey(drag.task))?.length ?? 0) > 1
                        ? "Mover cartão do cliente"
                        : taskName(drag.task.kind)}
                  </small>
                </div>
              </>
            )}
          </div>
        ) : (
          <>
            {shown.map(renderRow)}
            {sales.map((t) => {
              const lead = byLead.get(t.lead)!;
              return (
                <div key={t.id} className="crmRow">
                  <div className="crmGrid">
                    <div className="crmTime">Sem aviso</div>
                    <div>
                      <b>{t.customer}</b>
                      <small>
                        Influencer · {lead.influencer || "Não identificado"}
                      </small>
                      <a
                        href={"https://wa.me/" + t.phone.slice(1)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {t.phone}
                      </a>
                    </div>
                    <div className="crmKind">
                      Sem tarefas
                      <small>
                        {lead.origin} → {lead.destination}
                      </small>
                      <Flight lead={lead} />
                    </div>
                    <span>{columns.find((c) => c.id === t.stage)?.label}</span>
                    <button
                      disabled={busy}
                      onClick={() => edit(undefined, lead)}
                    >
                      Adicionar tarefa
                    </button>
                  </div>
                </div>
              );
            })}
          </>
        )}
        {data && (
          <footer>
            <CalendarDays />
            <span>
              Google Agenda · {data.online ? "Conectada" : "Aguardando conexão"}
              {data.queue > 0
                ? " · Alterações a sincronizar: " + data.queue
                : ""}
            </span>
          </footer>
        )}
      </div>
      <dialog
        ref={dialog}
        aria-labelledby="crmTitle"
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) issuers ? cancelIssuers() : close();
        }}
      >
        {draft && (
          <form
            onChange={() => setChanged(true)}
            onSubmit={(e) => {
              e.preventDefault();
              if (issuers || busy) return;
              const form = new FormData(e.currentTarget);
              const taskKinds = form.getAll("task_kind");
              form.delete("task_kind");
              if (rows.length === 1) {
                form.set("kind", taskKinds[0]);
                change(
                  draft.id ? "edit" : "create",
                  draft,
                  Object.fromEntries(form),
                );
                return;
              }
              const items = rows.map((_, i) => ({
                kind: taskKinds[i],
                local_time: form.getAll("local_time")[i],
                before_minutes: form.getAll("before_minutes")[i],
                alerts: form.getAll("alerts")[i],
                notes: form.getAll("notes")[i],
              }));
              change("batch", draft, {
                lead: form.get("lead"),
                customer: form.get("customer"),
                phone: form.get("phone"),
                items,
              });
            }}
          >
            <div className="bar">
              <h2 id="crmTitle">
                {draft.id ? "Editar tarefa" : "Nova tarefa"}
              </h2>
              <button
                disabled={busy}
                type="button"
                aria-label="Fechar"
                onClick={close}
              >
                <X />
              </button>
            </div>
            {draft.id && (
              <div className="taskOptions">
                <span className={"tag " + colors[statusOf(draft as Task, now)]}>
                  {statusOf(draft as Task, now)}
                </span>
                <small>
                  {draft.sync === "ok"
                    ? draft.done
                      ? "Evento removido"
                      : "Agenda sincronizada"
                    : draft.sync === "error"
                      ? "Falha na agenda · nova tentativa automática"
                      : "Agenda pendente"}
                </small>
                <div>
                  {columns
                    .filter((c) => c.id !== stageOf(draft as Task))
                    .map((c) => (
                      <button
                        type="button"
                        key={c.id}
                        disabled={busy || changed || !!issuers}
                        onClick={() => change(c.id, draft)}
                      >
                        {c.id === "complete"
                          ? "Concluir tarefa"
                          : c.id === "todo"
                            ? "Voltar a fazer"
                            : "Em andamento"}
                      </button>
                    ))}
                  <button
                    type="button"
                    disabled={busy || !!issuers}
                    onClick={() => change("delete", draft)}
                  >
                    <Trash2 />
                    Excluir tarefa
                  </button>
                </div>
                {changed && (
                  <small>Salve as alterações antes de mudar a etapa.</small>
                )}
              </div>
            )}
            <label>
              Vincular a um lead (opcional)
              <select
                name="lead"
                disabled={!!issuers}
                value={draft.lead || ""}
                onChange={(e) => {
                  const lead = leads.find((l) => l.id === e.target.value);
                  setDraft({
                    ...draft,
                    lead: e.target.value,
                    ...(lead
                      ? { customer: lead.customer, phone: lead.phone }
                      : {}),
                  });
                }}
              >
                <option value="">Sem vínculo</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.customer} · {l.phone} · {l.origin} → {l.destination} ·{" "}
                    {l.departure?.split("-").reverse().join("/")}
                  </option>
                ))}
              </select>
            </label>
            <Flight lead={selectedLead} showIssuers={!issuers}>
              {selectedLead?.confirmed &&
                "ticket_issuer" in selectedLead &&
                (issuers ? (
                  <div
                    className="issuerEdit"
                    onChange={(e) => e.stopPropagation()}
                    onKeyDown={(e) => {
                      if (
                        e.key === "Enter" &&
                        e.target instanceof HTMLInputElement
                      ) {
                        e.preventDefault();
                        void saveIssuers();
                      }
                    }}
                  >
                    <label>
                      Emissor
                      <input
                        disabled={busy}
                        maxLength={150}
                        value={issuers.ticket_issuer}
                        onChange={(e) =>
                          setIssuers({
                            ...issuers,
                            ticket_issuer: e.target.value,
                          })
                        }
                      />
                    </label>
                    <label>
                      Emissor Volta Cancelada
                      <input
                        disabled={busy}
                        maxLength={150}
                        value={issuers.return_issuer}
                        onChange={(e) =>
                          setIssuers({
                            ...issuers,
                            return_issuer: e.target.value,
                          })
                        }
                      />
                    </label>
                    {issuerError && <p role="alert">{issuerError}</p>}
                    <div className="issuerActions">
                      <button
                        type="button"
                        className="primary"
                        disabled={busy}
                        onClick={saveIssuers}
                      >
                        {busy ? "Salvando…" : "Salvar emissores"}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={cancelIssuers}
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="editIssuers"
                    disabled={busy}
                    onClick={() =>
                      setIssuers({
                        id: selectedLead.id,
                        revision: selectedLead.revision,
                        ticket_issuer: selectedLead.ticket_issuer ?? "",
                        return_issuer: selectedLead.return_issuer ?? "",
                      })
                    }
                  >
                    <Pencil />
                    Editar emissores
                  </button>
                ))}
            </Flight>
            <div className="fields">
              <label>
                Nome do cliente
                <input
                  name="customer"
                  required
                  maxLength={150}
                  placeholder="Nome e sobrenome"
                  value={draft.customer}
                  onChange={(e) =>
                    setDraft({ ...draft, customer: e.target.value })
                  }
                />
              </label>
              <label>
                WhatsApp
                <input
                  type="tel"
                  name="phone"
                  required
                  maxLength={25}
                  placeholder="DDD ou +DDI"
                  value={draft.phone}
                  onChange={(e) =>
                    setDraft({ ...draft, phone: e.target.value })
                  }
                />
              </label>
            </div>
            {rows.map((key, i) => (
              <fieldset className="taskBlock" key={key}>
                {rows.length > 1 && <legend>Tarefa {i + 1}</legend>}
                {rows.length > 1 && (
                  <button
                    type="button"
                    className="removeTask"
                    disabled={busy}
                    onClick={() => setRows(rows.filter((r) => r !== key))}
                  >
                    Remover tarefa {i + 1}
                  </button>
                )}
                <TaskKindField
                  customReady={customReady}
                  initial={key === 0 ? draft.kind : "followup"}
                />
                <Reminder
                  lead={selectedLead}
                  draft={draft}
                  onFixed={() => setChanged(true)}
                />
                <label>
                  Observações
                  <textarea
                    maxLength={4000}
                    name="notes"
                    rows={3}
                    defaultValue={draft.notes}
                  />
                </label>
              </fieldset>
            ))}
            {!draft.id && (
              <button
                className="addTask"
                type="button"
                disabled={busy}
                onClick={(e) => {
                  const form = e.currentTarget.form!;
                  const key = nextRow.current++;
                  setRows([...rows, key]);
                  requestAnimationFrame(() =>
                    form
                      .querySelectorAll<HTMLSelectElement>(
                        'select[name="kind"]',
                      )
                      [rows.length]?.focus(),
                  );
                }}
              >
                <Plus />
                Adicionar outra tarefa
              </button>
            )}
            <p className="hint">
              {draft.done
                ? "Tarefa concluída. O evento permanece removido."
                : "A agenda compartilhada recebe nome, tipo e horário. A sincronização pode levar alguns minutos."}
            </p>
            {error && <p role="alert">{error}</p>}
            <button disabled={busy || !!issuers} className="primary">
              {busy
                ? "Salvando…"
                : rows.length > 1
                  ? "Salvar " + rows.length + " tarefas"
                  : "Salvar tarefa"}
            </button>
          </form>
        )}
      </dialog>
    </div>
  );
}
