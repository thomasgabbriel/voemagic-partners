import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Pencil,
  Plane,
  CalendarDays,
} from "lucide-react";
import type { Task } from "./CRM";
import { shortName } from "./TaskKind";
import { spain } from "./NoticeTime";

type Slot = {
  at: number;
  day: string;
  hour: string;
  route: string;
};
type ReminderEntry = Slot & { task: Task; advance: string; status: string };
type Departure = Slot & {
  task: null;
  id: string;
  customer: string;
  airline?: string;
};
type Entry = ReminderEntry | Departure;
const titleOf = (e: Entry) => ("advance" in e ? shortName(e.task.kind) : "Embarque");
const clientOf = (e: Entry) => ("advance" in e ? e.task.customer : e.customer);
const keyOf = (e: Entry) => ("advance" in e ? e.task.id + e.at : "flight-" + e.id);
const weekdays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const monthLabel = new Intl.DateTimeFormat("pt-BR", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const dayLabel = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
const iso = (date: number) => new Date(date).toISOString().slice(0, 10);
const tone = (e: Entry) =>
  !("advance" in e)
    ? "departure"
    : e.task.done
      ? "done"
      : e.status === "Atrasada"
        ? "late"
        : e.task.progress
          ? "doing"
          : "todo";

export default function TaskCalendar({
  today,
  entries,
  departures,
  edit,
  create,
}: {
  today: string;
  entries: ReminderEntry[];
  departures: Departure[];
  edit: (task: Task) => void;
  create: (day: string) => void;
}) {
  const [selected, pick] = useState(today);
  const [year, month] = selected.split("-").map(Number);
  const first = Date.UTC(year, month - 1, 1);
  const start = new Date(first).getUTCDay();
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const grouped = new Map<string, Entry[]>();
  const ordered = [...entries, ...departures].sort((a, b) => a.at - b.at);
  for (const e of ordered) {
    const list = grouped.get(e.day) ?? [];
    list.push(e);
    grouped.set(e.day, list);
  }
  const scheduled = grouped.get(selected) ?? [];
  const next = ordered.find((e) => e.day > selected && !e.task?.done);
  function move(delta: number) {
    const target = iso(Date.UTC(year, month - 1 + delta, 1));
    pick(
      ordered.find((e) => e.day.startsWith(target.slice(0, 7)) && !e.task?.done)
        ?.day ?? target,
    );
  }
  return (
    <div className="taskCalendar">
      <div className="monthView">
        <div className="monthBar">
          <h2 aria-live="polite">{monthLabel.format(first)}</h2>
          <button onClick={() => pick(today)}>Hoje</button>
          <button aria-label="Mês anterior" onClick={() => move(-1)}>
            <ChevronLeft />
          </button>
          <button aria-label="Próximo mês" onClick={() => move(1)}>
            <ChevronRight />
          </button>
        </div>
        <div className="monthGrid">
          {weekdays.map((d) => (
            <strong key={d}>{d}</strong>
          ))}
          {Array.from({ length: Math.ceil((start + days) / 7) * 7 }, (_, i) => {
            const n = i - start + 1;
            const key = iso(Date.UTC(year, month - 1, n));
            const list = grouped.get(key) ?? [];
            const count = list.length;
            const flight = list.find((e) => !e.task);
            const preview = list.slice(0, 2);
            if (flight && !preview.includes(flight)) preview[1] = flight;
            return (
              <button
                key={key}
                className={"monthCell" + (n < 1 || n > days ? " adjacent" : "")}
                aria-current={key === today ? "date" : undefined}
                aria-pressed={selected === key}
                aria-label={
                  dayLabel.format(Date.parse(key)) +
                  " · " +
                  count +
                  (count === 1 ? " aviso" : " avisos") +
                  (flight ? " · Com embarque" : "")
                }
                onClick={() => pick(key)}
              >
                <span className="dayNum">{Number(key.slice(-2))}</span>
                {preview.map((e) => (
                  <span
                    className={"calChip " + tone(e)}
                    key={keyOf(e)}
                    title={e.hour + " · " + titleOf(e) + " · " + clientOf(e)}
                  >
                    <b>
                      {e.hour} · {titleOf(e)}
                    </b>
                    {clientOf(e)}
                  </span>
                ))}
                {count > 2 && <span className="calMore">+{count - 2}</span>}
                {count > 0 && (
                  <span className={flight ? "calCount hasFlight" : "calCount"}>
                    {flight && <Plane />}
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="calLegend">
          <span className="departure">Embarque</span>
          {["A fazer", "Em andamento", "Atrasada", "Concluída"].map(
            (name, i) => (
              <span key={name} className={["todo", "doing", "late", "done"][i]}>
                {name}
              </span>
            ),
          )}
        </div>
      </div>
      <aside className="dayView">
        <small>Horário de Brasília</small>
        <h2 aria-live="polite">{dayLabel.format(Date.parse(selected))}</h2>
        <button className="addOnDay" onClick={() => create(selected)}>
          <Plus />
          Nova tarefa neste dia
        </button>
        {scheduled.length === 0 && (
          <div className="dayBlank">
            <CalendarDays />
            <p>Nenhum aviso neste dia.</p>
          </div>
        )}
        {scheduled.map((e) =>
          !("advance" in e) ? (
            <div className="dayEntry departure" key={keyOf(e)}>
              <span className="entryTop">
                <b>{e.hour}</b>Embarque
                <Plane />
              </span>
              <b>{e.customer}</b>
              {e.route && <span>{e.route}</span>}
              {e.airline && <small>{e.airline}</small>}
              <small>Madri · {spain(e.at)}</small>
            </div>
          ) : (
            <button
              className={"dayEntry " + tone(e)}
              key={keyOf(e)}
              onClick={() => edit(e.task)}
            >
              <span className="entryTop">
                <b>{e.hour}</b>
                {e.task.progress && !e.task.done && e.status !== "Atrasada"
                  ? "Em andamento"
                  : e.status}
                <Pencil />
              </span>
              <b>{shortName(e.task.kind)}</b>
              <span>{e.task.customer}</span>
              {e.route && <small>{e.route}</small>}
              {e.advance && <small>{e.advance}</small>}
              <small>Madri · {spain(e.at)}</small>
            </button>
          ),
        )}
        {next && (
          <button className="jumpDay" onClick={() => pick(next.day)}>
            Próximo dia com avisos · {next.day.split("-").reverse().join("/")}
            <ChevronRight />
          </button>
        )}
      </aside>
    </div>
  );
}
