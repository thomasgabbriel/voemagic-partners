import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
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
type Task = {
  id: string;
  revision: number;
  lead: string | null;
  customer: string;
  phone: string;
  kind: keyof typeof kinds;
  reminder: string;
  notes: string;
  done: boolean;
  sync: "ok" | "pending" | "error";
};
type Result = { tasks: Task[]; online: boolean; queue: number };
type Lead = Record<string, any>;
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

export default function CRM({
  db,
  leads,
}: {
  db: SupabaseClient;
  leads: Lead[];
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
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let active = true,
      fetching = false;
    async function load() {
      if (fetching) return;
      fetching = true;
      const { data, error } = await db.rpc("crm_tasks");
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
  function edit(t?: Task) {
    say("");
    fail("");
    setDraft(
      t
        ? { ...t, lead: leads.some((l) => l.id === t.lead) ? t.lead : "" }
        : { ...empty, kind: "checkin" },
    );
  }
  function close() {
    dialog.current?.close();
    setDraft(undefined);
    fail("");
  }
  async function change(
    action: string,
    t: Partial<Task>,
    fields?: Record<string, FormDataEntryValue>,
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
    const { error } = await db.rpc("crm_change", {
      d: { action, id: t.id, revision: t.revision, ...fields },
    });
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
    if (action === "create") {
      search("");
      select("");
      choose("");
    }
    say(
      action === "complete"
        ? "Tarefa concluída."
        : action === "delete"
          ? "Tarefa excluída."
          : "Tarefa salva.",
    );
  }
  const tasks = data?.tasks || [];
  const shown = tasks.filter(
    (t) =>
      (!kind || t.kind === kind) &&
      (!filter || statusOf(t, now) === filter) &&
      normalize(t.customer + " " + t.phone + " " + t.notes).includes(
        normalize(query.trim()),
      ),
  );
  const today = local(now).slice(0, 10);
  return (
    <div className="crm">
      <div className="bar">
        <div>
          <h1>CRM</h1>
          <p>Tarefas e lembretes · Horário de Brasília</p>
        </div>
        <button
          className="primary"
          onClick={() => edit()}
          disabled={!data || busy}
        >
          <Plus />
          Nova tarefa
        </button>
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
                (t) => !t.done && local(t.reminder).startsWith(today),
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
              placeholder="Cliente, WhatsApp ou observações"
            />
          </div>
          <select
            aria-label="Filtrar tipo"
            value={kind}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">Todos os tipos</option>
            {Object.entries(kinds).map(([v, k]) => (
              <option key={v} value={v}>
                {k.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filtrar status"
            value={filter}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">Todos os status</option>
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
        <div className="crmGrid crmHead">
          <span>Lembrete</span>
          <span>Cliente</span>
          <span>Tarefa</span>
          <span>Status</span>
          <span>Ações</span>
        </div>
        {!shown.length && (
          <p className="crmEmpty">
            {!data
              ? error
                ? "CRM indisponível"
                : "Carregando tarefas…"
              : tasks.length
                ? "Nenhuma tarefa corresponde aos filtros."
                : "Nenhuma tarefa cadastrada. Use Nova tarefa para começar."}
          </p>
        )}
        {shown.map((t) => {
          const [day, hour] = local(t.reminder).split("T"),
            state = statusOf(t, now),
            Icon = kinds[t.kind].icon;
          const lead = leads.find((l) => l.id === t.lead);
          return (
            <div key={t.id} className="crmRow">
              <div className="crmGrid">
                <div className="crmTime">
                  <b>
                    {day === today
                      ? "Hoje"
                      : day.split("-").reverse().join("/")}
                  </b>
                  <small>{hour}</small>
                </div>
                <div>
                  <b>{t.customer}</b>
                  <a
                    href={"https://wa.me/" + t.phone.slice(1)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {t.phone}
                  </a>
                </div>
                <div className="crmKind">
                  <Icon /> {kinds[t.kind].name}
                  <small>
                    {lead
                      ? lead.origin + " → " + lead.destination
                      : t.lead
                        ? "Lead indisponível"
                        : "Sem vínculo"}
                  </small>
                  {t.notes && (
                    <button
                      className="crmExpand"
                      aria-expanded={detail === t.id}
                      onClick={() => setDetail(detail === t.id ? "" : t.id)}
                    >
                      {detail === t.id
                        ? "Ocultar observações"
                        : "Ver observações"}
                    </button>
                  )}
                </div>
                <div>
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
        })}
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
          if (!busy) close();
        }}
      >
        {draft && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              change(
                draft.id ? "edit" : "create",
                draft,
                Object.fromEntries(new FormData(e.currentTarget)),
              );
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
            <label>
              Vincular a um lead (opcional)
              <select
                name="lead"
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
            <label>
              Tipo de tarefa
              <select name="kind" defaultValue={draft.kind}>
                {Object.entries(kinds).map(([v, k]) => (
                  <option key={v} value={v}>
                    {k.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Data e horário do lembrete (Brasília)
              <input
                name="local_time"
                required
                type="datetime-local"
                defaultValue={draft.reminder ? local(draft.reminder) : ""}
              />
            </label>
            <label>
              Observações
              <textarea
                maxLength={4000}
                name="notes"
                rows={3}
                defaultValue={draft.notes}
              />
            </label>
            <p className="hint">
              {draft.done
                ? "Tarefa concluída. O evento permanece removido."
                : "A agenda compartilhada recebe nome, tipo e horário. A sincronização pode levar alguns minutos."}
            </p>
            {error && <p role="alert">{error}</p>}
            <button disabled={busy} className="primary">
              {busy ? "Salvando…" : "Salvar tarefa"}
            </button>
          </form>
        )}
      </dialog>
    </div>
  );
}
