"use client";
import { Currency, useMoney, useCurrencyChoice } from "./Currency";
import { FlightDurationField, parseDuration } from "./FlightDuration";
import CRM from "./CRM";
import Network from "./Network";
import FinancialFields, { decimalValue } from "./FinancialFields";
import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  Plus,
  Download,
  Search,
  RefreshCw,
  X,
  ChevronRight,
  Plane,
  Table2,
  Pencil,
  Trash2,
} from "lucide-react";
type Row = Record<string, any>;
const canPartnerEdit = (row?: Row) =>
  row?.editable && ["Pendente", "Validada"].includes(row.status);
const isSale = (row: Row) => leadState(row.status) === "won";

// O perfil do influencer recebe apenas os valores da cotação.
function sheetAmounts(row: Row, admin: boolean) {
  const sold = isSale(row);
  const value = admin ? (sold ? row.gross : null) : row.quote;
  const cost = admin ? (sold ? row.cost : null) : row.quote_cost;
  const profit =
    sold && value != null && cost != null
      ? (Math.round(value * 100) - Math.round(cost * 100)) / 100
      : null;
  return { value, cost, profit };
}
const sheetCommission = (row: Row) =>
  isSale(row) ? row.commission : row.estimated_commission;

function netProfitCents(row: Row, gross = sheetAmounts(row, true).profit) {
  if (gross == null) return null;
  return Math.round(gross * 100) - Math.round((row.commission ?? 0) * 100);
}

function netProfitForCsv(row: Row) {
  const cents = netProfitCents(row);
  return cents == null ? "" : (cents / 100).toFixed(2);
}

function NetProfitCell({ row }: { row: Row }) {
  const { format: money } = useMoney();
  const cents = netProfitCents(row);
  return (
    <td title="Lucro bruto menos comissão">
      {cents == null ? "—" : money(cents / 100)}
    </td>
  );
}

function profitCards(rows: Row[], money: (n: number) => string) {
  let grossCents = 0;
  let netCents = 0;
  for (const row of rows) {
    const { profit } = sheetAmounts(row, true);
    if (profit == null) continue;
    grossCents += Math.round(profit * 100);
    netCents += netProfitCents(row, profit) ?? 0;
  }
  return [
    [
      "Lucro bruto total",
      money(grossCents / 100),
      "(sem descontar a comissão)",
    ],
    ["Lucro líquido total", money(netCents / 100)],
  ];
}

const sum = (list: Row[], key: string) =>
  list.reduce((a, r) => a + Math.round(r[key] * 100), 0) / 100;

const medals = [
  ["ouro", "#ffdc68", "#a96a06"],
  ["prata", "#e1e8ef", "#687985"],
  ["bronze", "#efa36e", "#94471b"],
];

function Medal({ place }: { place: number }) {
  const [name, fill, stroke] = medals[place - 1];
  return (
    <svg
      role="img"
      aria-label={place + "º lugar, " + name}
      width="26"
      height="30"
      viewBox="0 0 26 30"
    >
      <path d="M2 1h8l6 12H8z" fill="#287b84" />
      <path d="M24 1h-8l-6 12h8z" fill="#124c53" />
      <circle cx="13" cy="18" r="10.5" fill={fill} stroke={stroke} />
      <circle cx="13" cy="18" r="8" fill="none" stroke={stroke} opacity=".55" />
      <text
        x="13"
        y="22"
        textAnchor="middle"
        fontSize="11"
        fontWeight="700"
        fill="#21353a"
      >
        {place}
      </text>
    </svg>
  );
}

function InfluencerCommissions({
  leads,
  partners,
}: {
  leads: Row[];
  partners: Row[];
}) {
  const { format: money } = useMoney();
  const [selected, select] = useState("");
  const [month, setMonth] = useState("");
  const sales = leads.filter(
    (r) => isSale(r) && (!month || r.created_at.startsWith(month)),
  );
  const groups = new Map<string, { name: string; sales: Row[] }>();
  for (const p of partners) groups.set(p.id, { name: p.name, sales: [] });
  for (const sale of sales) {
    if (!groups.has(sale.partner))
      groups.set(sale.partner, {
        name: "Influencer não identificado",
        sales: [],
      });
    groups.get(sale.partner)!.sales.push(sale);
  }
  const lines = Array.from(groups, ([id, group]) => ({
    id,
    name: group.name,
    count: group.sales.length,
    generated: sum(group.sales, "commission"),
    salesValue: sum(group.sales, "gross"),
  })).sort(
    (a, b) =>
      b.generated - a.generated || a.name.localeCompare(b.name, "pt-BR"),
  );
  const visible = lines
    .map((line, index) => ({ ...line, place: index + 1 }))
    .filter((line) => !selected || line.id === selected);
  return (
    <>
      <h1>Comissões por influencer</h1>
      <p>
        Ranking por comissão direta das vendas confirmadas. Os bônus de
        indicação ficam na aba Rede de influencers.
      </p>
      <div className="panel commissionReport">
        <div className="filters">
          <select
            aria-label="Influencer"
            value={selected}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">Todos os influencers</option>
            {partners.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <label>
            Mês de cadastro do lead
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
            />
          </label>
          {(selected || month) && (
            <button
              onClick={() => {
                select("");
                setMonth("");
              }}
            >
              Limpar filtros
            </button>
          )}
        </div>
        <div className="commissionTotal">
          Total em comissões<b>{money(sum(visible, "generated"))}</b>
        </div>
        {visible.length ? (
          <div className="commissionList">
            <div className="commissionHead">
              <span>Influencer</span>
              <span>Vendas</span>
              <span>Valor Total de Venda</span>
              <span>Total de Comissões Geradas</span>
            </div>
            {visible.map((line) => (
              <div key={line.id} className="commissionLine">
                <b className="rankName">
                  {line.generated > 0 && line.place <= medals.length && (
                    <Medal place={line.place} />
                  )}
                  {line.name}
                </b>
                <span>
                  <small>Vendas</small>
                  {line.count}
                </span>
                <span>
                  <small>Valor Total de Venda</small>
                  {money(line.salesValue)}
                </span>
                <b>
                  <small>Total de Comissões Geradas</small>
                  {money(line.generated)}
                </b>
              </div>
            ))}
          </div>
        ) : (
          <p>Nenhum influencer cadastrado.</p>
        )}
      </div>
    </>
  );
}

function AmountCells({ row, admin }: { row: Row; admin: boolean }) {
  const { format: money } = useMoney();
  const { value, cost, profit } = sheetAmounts(row, admin);
  return (
    <>
      <td>{value == null ? "—" : money(value)}</td>
      <td>{cost == null ? "—" : money(cost)}</td>
      <td
        title={
          admin
            ? "Valor da venda menos custo efetivo"
            : "Valor cotação menos valor custo"
        }
      >
        {profit == null ? "—" : money(profit)}
      </td>
    </>
  );
}
const date = (v: string) => v?.slice(0, 10).split("-").reverse().join("/");
const leadLabels = {
  pending: "Pendentes",
  quoted: "Cotação realizada",
  won: "Venda Confirmada",
  lost: "Venda Perdida",
};
function leadState(status: string): keyof typeof leadLabels {
  switch (status) {
    case "Em cotação":
      return "quoted";
    case "Vendida":
    case "Aprovada":
    case "Paga":
      return "won";
    case "Recusada":
      return "lost";
    default:
      return "pending";
  }
}
function StatusBadge({ status }: { status: string }) {
  const state = leadState(status);
  return <span className={"tag " + state}>{leadLabels[state]}</span>;
}
const statuses = {
  pending: "Pendente",
  quoted: "Em cotação",
  won: "Vendida",
  lost: "Recusada",
} as const;

const field = (
  label: string,
  name: string,
  type = "text",
  value?: any,
  required = true,
) => (
  <label>
    {label}
    <input
      required={required}
      name={name}
      onInput={
        name === "customer"
          ? (e) => e.currentTarget.setCustomValidity("")
          : undefined
      }
      type={type}
      defaultValue={value}
      min={type === "number" ? (name === "passengers" ? 1 : 0) : undefined}
      max={name === "rate" ? 100 : undefined}
      step={type === "number" && name !== "passengers" ? "0.01" : undefined}
    />
  </label>
);
// Limita também a espera pela sessão antes de o cliente iniciar o fetch.
async function withDeadline<T>(
  request: (signal: AbortSignal) => PromiseLike<T>,
) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    return await Promise.race([
      new Promise<never>((_, reject) =>
        controller.signal.addEventListener(
          "abort",
          () => reject(new Error("Tempo esgotado")),
          { once: true },
        ),
      ),
      request(controller.signal),
    ]);
  } finally {
    clearTimeout(timeout);
  }
}

export default function Dashboard({
  db,
  initial,
  logout,
  onBlocked,
}: {
  db: SupabaseClient;
  initial: Row;
  logout: () => void;
  onBlocked: () => void;
}) {
  const currency = useCurrencyChoice(initial.me.id);
  const { format: money, payment, csvAmount, inEuros } = currency.money;
  const [view, setView] = useState<"leads" | "commissions" | "network" | "crm">(
    "leads",
  );
  const noteDraft = useRef<string | undefined>(undefined);
  const [memo, setMemo] = useState<string>(),
    [noteError, setNoteError] = useState(false),
    [retryNote, retry] = useState(0);
  const [sheet, set] = useState<Row>(initial),
    [edit, open] = useState<Row>(),
    [stage, choose] = useState(""),
    [msg, say] = useState(""),
    [dirty, setDirty] = useState(false),
    [busy, lock] = useState(false);
  const canConfirmSale =
    edit &&
    (leadState(edit.status) === "won" ||
      (edit.quote > 0 && edit.quote_cost != null && edit.quote_cost >= 0));
  const mode =
    stage === "Aprovada" || stage === "Paga"
      ? "payment"
      : stage === "Vendida"
        ? "sale"
        : stage === "Em cotação"
          ? "quote"
          : "status";
  const [correcting, correct] = useState(false),
    [trip, setTrip] = useState("");
  useEffect(() => {
    if (!db || busy) return;
    let active = true;
    const update = async () => {
      const { data, error } = await db.rpc("sheet");
      if (active && (error?.code === "P0002" || error?.code === "PGRST301"))
        onBlocked();
      if (active && !error) {
        set(data);
        if (!data.me.admin && edit?.id) {
          const latest = data.rows.find((row: Row) => row.id === edit.id);
          // Keep the draft and its original revision unless access was revoked.
          if (!correcting || !canPartnerEdit(latest)) {
            correct(false);
            open(latest);
          }
        }
      }
    };
    const timer = setInterval(() => {
      if (!document.hidden) update();
    }, 12000);
    window.addEventListener("focus", update);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", update);
    };
  }, [db, busy, edit?.id, !!edit, correcting, sheet?.me.admin]);
  const [q, search] = useState(""),
    [status, filter] = useState(""),
    [partner, pick] = useState(""),
    [month, period] = useState("");
  async function refresh(client = db) {
    if (!client) return;
    const { data, error } = await withDeadline((signal) =>
      client.rpc("sheet").abortSignal(signal),
    ).catch(() => ({ data: null, error: { code: "timeout" } }));
    if (error) {
      if (error.code === "P0002") onBlocked();
      say("Falha ao carregar. Tente atualizar a página.");
      return;
    }
    set(data);
    return data.rows as Row[];
  }
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) open(undefined);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [busy]);
  const admin = sheet?.me.admin,
    partners: Row[] = sheet?.partners || [],
    all: Row[] = sheet?.rows || [];
  // A migração do CRM pode chegar depois da publicação do site.
  const [crmReady, setCrmReady] = useState(false);
  useEffect(() => {
    let active = true;
    async function check() {
      const { data } = await db.rpc("crm_ready");
      if (active && data === true) setCrmReady(true);
    }
    void check();
    return () => {
      active = false;
    };
  }, [db]);
  const saleEditor =
    crmReady && admin && edit?.id && !correcting && mode === "sale";
  const issuanceReady = saleEditor && "airline" in edit;
  const partnerNote =
    crmReady && !admin && edit?.id && leadState(edit.status) === "won";
  const showNote = Boolean(saleEditor || partnerNote);
  useEffect(() => {
    if (!showNote || !edit?.id || (admin && memo !== undefined)) return;
    let active = true;
    setNoteError(false);
    withDeadline((signal) =>
      db.rpc("financial_note", { lead_id: edit.id }).abortSignal(signal),
    )
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setNoteError(true);
        else setMemo(data ?? "");
      })
      .catch(() => {
        if (active) setNoteError(true);
      });
    return () => {
      active = false;
    };
  }, [
    showNote,
    admin,
    edit?.id,
    edit?.revision,
    retryNote,
    db,
    admin ? memo : undefined,
  ]);
  const owner = (id: string) => partners.find((p) => p.id === id)?.name;
  const rows = all.filter(
    (r) =>
      (!partner || r.partner === partner) &&
      (!status || status === leadState(r.status)) &&
      (!month || r.created_at.startsWith(month)) &&
      [r.customer, r.phone, r.origin, r.destination, owner(r.partner)]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  const sales = rows.filter(isSale);
  const columns = [
    "Cadastro",
    "Cliente",
    ...(admin ? ["WhatsApp", "Parceiro"] : []),
    "Origem",
    "Destino",
    "Ida",
    "Volta",
    "Pax",
    "Status",
    ...(admin ? ["Valor Venda", "Valor custo", "Lucro Bruto"] : []),
    "%",
    "Valor cotação",
    admin ? "Custo cotado" : "Valor custo",
    admin ? "Lucro Líquido" : "Lucro Bruto",
    "Comissão estimada",
    "Comissão",
    "Pagamento",
  ];
  function csv() {
    const headings = inEuros
      ? columns.map((c) =>
          /^(Valor |Custo |Lucro |Comissão)/.test(c) ? c + " (EUR)" : c,
        )
      : columns;
    const values = rows.map((r) => [
      date(r.created_at),
      r.customer,
      ...(admin ? [r.phone, owner(r.partner)] : []),
      r.origin,
      r.destination,
      date(r.departure),
      date(r.arrival),
      r.passengers,
      leadLabels[leadState(r.status)],
      ...(admin
        ? sales.includes(r)
          ? [
              csvAmount(r.gross),
              csvAmount(r.cost),
              csvAmount(sheetAmounts(r, true).profit?.toFixed(2)),
            ]
          : ["", "", ""]
        : []),
      r.rate,
      csvAmount(r.quote),
      csvAmount(r.quote_cost),
      admin
        ? csvAmount(netProfitForCsv(r))
        : csvAmount(sheetAmounts(r, false).profit?.toFixed(2)),
      csvAmount(r.estimated_commission),
      isSale(r) ? csvAmount(r.commission) : "",
      date(r.paid_on),
    ]);
    const safe = (v: any) => {
      let t = String(v ?? "");
      if (/^[\s]*[=@+\-]/.test(t)) t = "'" + t;
      return '"' + t.replaceAll('"', '""') + '"';
    };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(
        [
          "\ufeff" +
            [headings, ...values]
              .map((line) => line.map(safe).join(";"))
              .join("\r\n"),
        ],
        { type: "text/csv;charset=utf-8" },
      ),
    );
    a.download = inEuros ? "VoeMagic-EUR.csv" : "VoeMagic.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function deleteLead() {
    if (!db || !edit?.id || busy) return;
    const name = edit.full_name || edit.customer;
    if (
      !window.confirm(
        "Excluir a indicação de " +
          name +
          "? Ela sairá dos dois painéis e dos totais. O histórico será preservado.",
      )
    )
      return;
    lock(true);
    say("");
    try {
      const { error } = await db.rpc("delete_lead", {
        lead_id: edit.id,
        expected_revision: edit.revision,
      });
      if (error) {
        say(
          error.code === "P0001"
            ? error.message
            : "Não foi possível excluir a indicação.",
        );
        return;
      }
      open(undefined);
      correct(false);
      say("Indicação excluída.");
      await refresh();
    } finally {
      lock(false);
    }
  }
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!db || busy) return;
    const d: Row = Object.fromEntries(new FormData(e.currentTarget));
    if ("flight_duration" in d) {
      const minutes = parseDuration(d.flight_duration);
      if (Number.isNaN(minutes)) {
        say("Confira o tempo de voo.");
        return;
      }
      d.flight_minutes = minutes;
      delete d.flight_duration;
    }
    for (const key of ["quote", "quote_cost", "gross", "cost"]) {
      if (typeof d[key] === "string") d[key] = decimalValue(d[key]);
    }
    if (typeof d.customer === "string") {
      d.customer = d.customer.trim().replace(/\s+/gu, " ");
      if (
        d.customer.split(" ").filter((part: string) => /\p{L}/u.test(part))
          .length < 2
      ) {
        const input =
          e.currentTarget.querySelector<HTMLInputElement>('[name="customer"]');
        input?.setCustomValidity("Informe o nome e o sobrenome do cliente.");
        input?.reportValidity();
        return;
      }
    }
    if (edit?.id)
      Object.assign(d, {
        id: edit.id,
        revision: edit.revision,
        ...(admin
          ? correcting
            ? { mode: "lead" }
            : { status: stage, mode }
          : {}),
      });
    lock(true);
    say("");
    try {
      if (saleEditor && memo === undefined) return;
      const { error } = await withDeadline((signal) =>
        db
          .rpc(
            issuanceReady
              ? "save_sale_with_issuers"
              : saleEditor
                ? "save_sale_with_note"
                : "save_entry",
            { d },
          )
          .abortSignal(signal),
      ).catch(() => ({ error: { code: "", message: "" } }));
      if (error && !error.code) {
        say(
          "Sem confirmação do servidor. Seu texto continua aqui. Confira a venda antes de tentar novamente.",
        );
        return;
      }
      if (error) {
        say(
          error.code === "P0001"
            ? error.message
            : error.code === "23505"
              ? "Telefone já atribuído ou PIX já registrado."
              : "Confira os campos e tente novamente.",
        );
        return;
      }
      open(undefined);
      search("");
      period("");
      pick("");
      filter("");
      say(edit?.id ? "Alteração salva." : "Indicação cadastrada.");
      const updated = await refresh();
      if (
        admin &&
        edit?.id &&
        !correcting &&
        (stage === "Aprovada" ||
          (stage === "Vendida" && leadState(edit.status) !== "won"))
      ) {
        const saved = updated?.find((row) => row.id === edit.id);
        if (saved && !saved.paid_on) detail(saved);
      }
    } finally {
      lock(false);
    }
  }
  const detail = (r: Row, correction = false) => {
    if (edit?.id !== r.id || edit?.revision !== r.revision || !edit) {
      noteDraft.current = undefined;
      setMemo(undefined);
      setNoteError(false);
    }
    setDirty(false);
    correct(correction);
    setTrip(r.trip === "Múltiplos destinos" ? "" : r.trip || "");
    open(r);
    const state = leadState(r.status);
    choose(statuses[state]);
    say("");
  };
  return (
    <Currency.Provider value={currency.money}>
      <header>
        <div className="brand">
          VoeMagic <span>Partners</span>
        </div>
        {currency.selector}
        <span className="account">{sheet.me.name}</span>
        <button disabled={busy} onClick={logout}>
          Sair
        </button>
      </header>
      {currency.info}
      <main>
        {sheet && (
          <nav className={admin ? "views adminViews" : "views"}>
            <button
              aria-pressed={view === "leads"}
              onClick={() => setView("leads")}
            >
              Leads e vendas
            </button>
            {admin && (
              <button
                aria-pressed={view === "commissions"}
                onClick={() => setView("commissions")}
              >
                Comissões por influencer
              </button>
            )}
            <button
              aria-pressed={view === "network"}
              onClick={() => setView("network")}
            >
              Rede de influencers
            </button>
            {crmReady && admin && (
              <button
                aria-pressed={view === "crm"}
                onClick={() => setView("crm")}
              >
                CRM
              </button>
            )}
          </nav>
        )}
        {crmReady && admin && view === "crm" ? (
          <CRM
            db={db}
            onIssuersSaved={(updated) =>
              set((current) => ({
                ...current,
                rows: current.rows.map((row: Row) =>
                  row.id === updated.id && row.revision < updated.revision
                    ? { ...row, ...updated }
                    : row,
                ),
              }))
            }
            leads={all.map((l) => ({
              ...l,
              influencer: owner(l.partner),
              confirmed: leadState(l.status) === "won",
            }))}
          />
        ) : admin && view === "commissions" ? (
          <InfluencerCommissions leads={all} partners={partners} />
        ) : view === "network" && db && sheet ? (
          <Network
            key={sheet.me.id}
            db={db}
            admin={admin}
            partners={partners}
            onChange={() => refresh()}
          />
        ) : (
          <>
            <div className="bar">
              <div>
                <h1>{admin ? "Indicações" : "Minhas indicações"}</h1>
                <p>
                  {admin
                    ? "Acompanhe as viagens e as comissões dos parceiros."
                    : "Acompanhe suas viagens e comissões."}
                </p>
              </div>
              <button
                className="primary"
                disabled={!sheet || busy}
                onClick={() => detail({})}
              >
                <Plus />
                Nova indicação
              </button>
            </div>
            {!edit && msg && <p role="status">{msg}</p>}
            {sheet && (
              <>
                <section className={admin ? "adminTotals" : undefined}>
                  {[
                    ["Indicações", rows.length],
                    [
                      "Vendas",
                      admin ? money(sum(sales, "gross")) : sales.length,
                    ],
                    [
                      "Comissões em aberto",
                      money(
                        sum(
                          sales.filter((r) => !r.paid_on),
                          "commission",
                        ),
                      ),
                    ],
                    [
                      "Comissões pagas",
                      money(
                        sum(
                          sales.filter((r) => r.paid_on),
                          "paid_amount",
                        ),
                      ),
                    ],
                    ...(admin ? profitCards(sales, money) : []),
                  ].map(([label, v, note]) => (
                    <article key={label}>
                      {label}
                      {note && (
                        <>
                          {" "}
                          <em>{note}</em>
                        </>
                      )}
                      <strong>{v}</strong>
                    </article>
                  ))}
                </section>
                <div className="panel">
                  <div className="filters">
                    <div className="search">
                      <Search />
                      <input
                        placeholder="Buscar cliente ou destino"
                        value={q}
                        onChange={(e) => search(e.target.value)}
                      />
                    </div>
                    {admin && (
                      <select
                        aria-label="Parceiro"
                        value={partner}
                        onChange={(e) => pick(e.target.value)}
                      >
                        <option value="">Todos os parceiros</option>
                        {partners.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    )}
                    <select
                      aria-label="Status"
                      value={status}
                      onChange={(e) => filter(e.target.value)}
                    >
                      <option value="">Todos os status</option>
                      {Object.entries(leadLabels).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <input
                      title="Mês de cadastro"
                      type="month"
                      value={month}
                      onChange={(e) => period(e.target.value)}
                    />
                    <button
                      aria-label="Atualizar"
                      onClick={() => {
                        say("");
                        refresh();
                      }}
                    >
                      <RefreshCw />
                    </button>
                    <button onClick={csv}>
                      <Download />
                      CSV
                    </button>
                  </div>
                  <div className="scroll">
                    <table className={admin ? "adminSheet" : "partnerSheet"}>
                      <thead>
                        <tr>
                          {[
                            "Cliente",
                            ...(admin ? ["Parceiro"] : []),
                            "Viagem",
                            "Status",
                            admin ? "Valor Venda" : "Valor cotação",
                            "Valor custo",
                            "Lucro Bruto",
                            "Comissão",
                            ...(admin ? ["Lucro Líquido"] : []),
                            "Ida",
                            "Volta",
                            "Pessoas",
                            "Cadastro",
                            "Editar",
                          ].map((h) => (
                            <th
                              className={
                                h === "Editar" ? "editTitle" : undefined
                              }
                              key={h}
                            >
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r) => (
                          <tr key={r.id} onClick={() => detail(r)}>
                            <td>
                              <button>
                                {r.customer}
                                <ChevronRight />
                              </button>
                            </td>
                            {admin && <td>{owner(r.partner)}</td>}
                            <td className="route">
                              {r.origin} → {r.destination}
                            </td>
                            <td>
                              <StatusBadge status={r.status} />
                            </td>
                            <AmountCells row={r} admin={admin} />
                            <td>
                              <b>
                                {sheetCommission(r) == null
                                  ? "—"
                                  : money(sheetCommission(r))}
                              </b>
                              {!isSale(r) && r.estimated_commission != null && (
                                <small className="estimate">Estimada</small>
                              )}{" "}
                              {r.rate != null && <small>{r.rate}%</small>}
                              {sales.includes(r) && (
                                <small className="commissionState">
                                  {r.paid_on
                                    ? "Paga dia " + date(r.paid_on)
                                    : r.status === "Aprovada"
                                      ? "Aprovada"
                                      : "Em aberto"}
                                </small>
                              )}
                            </td>
                            {admin && <NetProfitCell row={r} />}
                            <td>{date(r.departure)}</td>
                            <td>{date(r.arrival) || "—"}</td>
                            <td>{r.passengers}</td>
                            <td>{date(r.created_at)}</td>
                            <td className="editCell">
                              {(admin || canPartnerEdit(r)) && (
                                <button
                                  title={
                                    admin
                                      ? "Atualizar status e valores"
                                      : "Editar indicação"
                                  }
                                  aria-label={
                                    "Editar indicação de " + r.customer
                                  }
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    detail(r, !admin);
                                  }}
                                >
                                  <Pencil />
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <footer>
                    <Table2 />
                    {rows.length} registro(s) ·{" "}
                    {rows.length
                      ? "Clique na linha para ver os detalhes."
                      : "Nenhuma indicação encontrada."}
                  </footer>
                </div>
              </>
            )}
          </>
        )}
      </main>
      {edit && (
        <div
          className="overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) open(undefined);
          }}
        >
          <form
            className={admin && edit.id ? "leadEditor" : undefined}
            onChange={() => setDirty(true)}
            role="dialog"
            aria-modal="true"
            onSubmit={save}
          >
            <div className="bar">
              <h2>
                {correcting
                  ? "Editar indicação"
                  : edit.id
                    ? edit.customer
                    : "Nova indicação"}
              </h2>
              <button
                type="button"
                disabled={busy}
                aria-label="Fechar"
                onClick={() => open(undefined)}
              >
                <X />
              </button>
            </div>
            {!edit.id || correcting ? (
              <>
                <div className="fields">
                  {admin && !edit.id && (
                    <label>
                      Parceiro
                      <select name="partner" required>
                        <option value="">Selecione</option>
                        {partners
                          .filter((p) => p.active)
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                      </select>
                    </label>
                  )}
                  {field(
                    "Nome e sobrenome do cliente",
                    "customer",
                    "text",
                    edit.full_name ?? edit.customer,
                  )}
                  {field(
                    "WhatsApp com DDD ou +DDI",
                    "phone",
                    "tel",
                    edit.phone,
                  )}
                  {field(
                    "E-mail (opcional)",
                    "email",
                    "email",
                    edit.email || "",
                    false,
                  )}
                  {field("Origem", "origin", "text", edit.origin)}
                  {field("Destino", "destination", "text", edit.destination)}
                  <label>
                    Tipo de viagem
                    <select
                      name="trip"
                      required
                      value={trip}
                      onChange={(e) => setTrip(e.target.value)}
                    >
                      <option value="">Selecione</option>
                      {["Ida e volta", "Somente ida", "Ainda não definido"].map(
                        (t) => (
                          <option key={t}>{t}</option>
                        ),
                      )}
                    </select>
                  </label>
                  {field("Ida", "departure", "date", edit.departure)}
                  <label>
                    Volta (opcional)
                    <input
                      key={trip === "Somente ida" ? "off" : "on"}
                      type="date"
                      name="arrival"
                      disabled={trip === "Somente ida"}
                      defaultValue={
                        trip === "Somente ida" ? "" : edit.arrival || ""
                      }
                    />
                  </label>
                  {field(
                    "Passageiros",
                    "passengers",
                    "number",
                    edit.passengers || 1,
                  )}
                  {field(
                    "Observações (opcional)",
                    "notes",
                    "text",
                    edit.notes || "",
                    false,
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="summary">
                  <b>
                    <Plane /> {edit.origin} → {edit.destination}
                  </b>
                  <p>
                    {date(edit.departure)}
                    {edit.arrival ? " a " + date(edit.arrival) : ""} ·{" "}
                    {edit.passengers} pessoa(s) · {edit.trip}
                  </p>
                  <p>
                    {owner(edit.partner)} · <StatusBadge status={edit.status} />{" "}
                    {edit.rate != null && <>· {edit.rate}% </>}·{" "}
                    {!isSale(edit) && edit.estimated_commission != null
                      ? "Estimada " + money(edit.estimated_commission)
                      : leadState(edit.status) === "won"
                        ? money(edit.commission)
                        : "—"}
                  </p>
                  {admin && (
                    <>
                      <a href={"https://wa.me/" + edit.phone.slice(1)}>
                        {edit.phone}
                      </a>{" "}
                      {edit.email}
                      <button
                        type="button"
                        className="editLead"
                        onClick={() => {
                          correct(true);
                          say("");
                        }}
                      >
                        <Pencil />
                        Editar dados do lead
                      </button>
                      <p>{edit.notes}</p>
                    </>
                  )}
                  <p>
                    Valor cotação {edit.quote == null ? "—" : money(edit.quote)}{" "}
                    · Custo cotado{" "}
                    {edit.quote_cost == null ? "—" : money(edit.quote_cost)}
                  </p>
                  {edit.paid_on && (
                    <p>
                      Comissão paga · PIX de {payment(edit.paid_amount)} em{" "}
                      {date(edit.paid_on)} {edit.reference}
                    </p>
                  )}
                </div>
                {admin && mode === "payment" && (
                  <div>
                    <button type="button" onClick={() => detail(edit)}>
                      Voltar à edição
                    </button>
                    {stage === "Paga" ? (
                      <>
                        <p>
                          Registre o PIX de {payment(edit.commission)} para{" "}
                          {owner(edit.partner)} somente após a transferência.
                        </p>
                        <div className="fields">
                          {field("Data do PIX", "paid_on", "date")}
                          {field(
                            "Referência do PIX (opcional)",
                            "reference",
                            "text",
                            "",
                            false,
                          )}
                        </div>
                      </>
                    ) : (
                      <p>
                        Aprovar comissão de {payment(edit.commission)} para{" "}
                        {owner(edit.partner)}?
                      </p>
                    )}
                  </div>
                )}
                {admin && mode !== "payment" && (
                  <>
                    {["Vendida", "Aprovada"].includes(edit.status) &&
                      !edit.paid_on && (
                        <div className="commissionBar">
                          <span>
                            Comissão{" "}
                            {edit.status === "Vendida"
                              ? "em aberto"
                              : "aprovada"}{" "}
                            · <b>{money(edit.commission)}</b>
                            {dirty && (
                              <small>Salve as alterações para continuar.</small>
                            )}
                          </span>
                          <button
                            type="button"
                            disabled={busy || dirty}
                            onClick={() => {
                              choose(
                                edit.status === "Vendida" ? "Aprovada" : "Paga",
                              );
                              say("");
                            }}
                          >
                            {edit.status === "Vendida"
                              ? "Aprovar comissão"
                              : "Registrar pagamento"}
                          </button>
                        </div>
                      )}
                    <label>
                      Atualizar status
                      <select
                        value={stage}
                        onChange={(e) => choose(e.target.value)}
                      >
                        {Object.entries(statuses).map(([key, value]) => (
                          <option
                            key={key}
                            value={value}
                            disabled={key === "won" && !canConfirmSale}
                          >
                            {leadLabels[key as keyof typeof leadLabels]}
                          </option>
                        ))}
                      </select>
                    </label>
                    {!canConfirmSale && (
                      <p className="hint">
                        Para confirmar a venda, selecione “Cotação realizada” e
                        salve o valor e o custo.
                      </p>
                    )}
                    {!edit.contact_at &&
                      (stage === "Em cotação" || stage === "Vendida") && (
                        <label className="check">
                          <input type="checkbox" name="confirmed" required />
                          Confirmo que o cliente entrou em contato com a
                          VoeMagic.
                        </label>
                      )}
                    {(mode === "quote" || mode === "sale") && (
                      <FinancialFields
                        key={mode}
                        lead={edit}
                        quote={mode === "quote"}
                      />
                    )}
                    {issuanceReady && (
                      <label>
                        Companhia Aérea
                        <input
                          name="airline"
                          maxLength={150}
                          defaultValue={edit.airline ?? ""}
                        />
                      </label>
                    )}
                    {saleEditor && (
                      <label>
                        Horário do voo de ida (Brasília) ·{" "}
                        {date(edit.departure)}
                        <input
                          type="time"
                          name="flight_time"
                          defaultValue={edit.flight_time?.slice(0, 5) || ""}
                        />
                        <small>
                          Opcional. Ao mudar o voo, os avisos vinculados no CRM
                          acompanham o novo horário.
                        </small>
                      </label>
                    )}
                    {issuanceReady && (
                      <>
                        {"flight_minutes" in edit && (
                          <FlightDurationField
                            key={edit.id}
                            minutes={edit.flight_minutes}
                          />
                        )}
                        {"booking_locator" in edit && (
                          <>
                            <label>
                              Localizador
                              <input
                                type="text"
                                name="booking_locator"
                                maxLength={40}
                                autoComplete="off"
                                spellCheck={false}
                                defaultValue={edit.booking_locator ?? ""}
                              />
                            </label>
                            <label>
                              Sobrenome Passageiro
                              <input
                                type="text"
                                name="passenger_surname"
                                maxLength={150}
                                autoComplete="off"
                                defaultValue={edit.passenger_surname ?? ""}
                              />
                            </label>
                          </>
                        )}
                        <label>
                          Emissor
                          <input
                            name="ticket_issuer"
                            maxLength={150}
                            defaultValue={edit.ticket_issuer ?? ""}
                          />
                        </label>
                        <label>
                          Emissor Volta Cancelada
                          <input
                            name="return_issuer"
                            maxLength={150}
                            defaultValue={edit.return_issuer ?? ""}
                          />
                        </label>
                      </>
                    )}
                    {edit.paid_on && (
                      <p className="hint">
                        O pagamento de {payment(edit.paid_amount)} permanece
                        registrado. Diferenças precisam de conferência.
                      </p>
                    )}
                  </>
                )}
              </>
            )}
            {showNote && (
              <div className="saleNote">
                <label>
                  Observações financeiras
                  {memo === undefined ? (
                    <small role="status">
                      {noteError
                        ? "Falha ao carregar as observações."
                        : "Carregando…"}
                    </small>
                  ) : (
                    <textarea
                      key={edit.id}
                      name="financial_note"
                      rows={4}
                      maxLength={12000}
                      readOnly={!admin || busy}
                      {...(admin
                        ? {
                            defaultValue: noteDraft.current ?? memo,
                            onChange: (
                              e: React.ChangeEvent<HTMLTextAreaElement>,
                            ) => {
                              noteDraft.current = e.target.value;
                            },
                            placeholder:
                              "Passagens, bagagens, taxas, descontos e outras despesas",
                          }
                        : {
                            value: memo,
                            placeholder: "Nenhuma observação registrada.",
                          })}
                    />
                  )}
                </label>
                {noteError && (
                  <button type="button" onClick={() => retry((n) => n + 1)}>
                    Tentar novamente
                  </button>
                )}
                <small>
                  {admin
                    ? "O influencer desta venda também poderá ler estas observações. O texto não altera os cálculos."
                    : "Somente o administrador pode editar estas observações."}
                </small>
              </div>
            )}
            {msg && <p role="alert">{msg}</p>}
            <div className="editorFooter">
              {(!edit.id || correcting || admin) && (
                <button
                  className="primary"
                  disabled={busy || (saleEditor && memo === undefined)}
                >
                  {busy
                    ? "Aguarde…"
                    : mode === "payment" && edit.id && !correcting
                      ? stage === "Paga"
                        ? "Confirmar pagamento"
                        : "Confirmar aprovação"
                      : edit.id
                        ? "Salvar alteração"
                        : "Cadastrar indicação"}
                </button>
              )}
              {edit.id &&
                mode !== "payment" &&
                (admin ||
                  (correcting &&
                    canPartnerEdit(edit) &&
                    all.some(
                      (row) =>
                        row.id === edit.id && row.revision === edit.revision,
                    ))) && (
                  <button
                    type="button"
                    className="deleteLead"
                    disabled={busy}
                    onClick={deleteLead}
                  >
                    <Trash2 />
                    Excluir lead
                  </button>
                )}
            </div>
          </form>
        </div>
      )}
    </Currency.Provider>
  );
}
