import { useMoney } from "./Currency";
import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Pencil, UserPlus, X, Users, Wallet } from "lucide-react";

type Member = {
  id: string;
  name: string;
  sponsor: string | null;
  referrer: string | null;
  rate: number;
  bonus: number;
  version: number;
};
type Reward = {
  id: string;
  date: string;
  seller: string;
  customer?: string;
  referrer: string;
  base: number;
  profit: number;
  pct: number;
  amount: number;
  direct: string;
  paid?: string;
  approved?: string;
  review: boolean;
  version: number;
  reference?: string;
};
type Invite = {
  id: string;
  candidate: string;
  sponsor: string;
  referrer: string;
};
type Data = { members: Member[]; items: Reward[]; requests: Invite[] };
type Dialog =
  | { kind: "settings"; member: Member }
  | { kind: "add" | "invite"; request?: Invite }
  | { kind: "approve" | "pay"; item: Reward };
const date = (v: string) => v.split("-").reverse().join("/");
export default function Network({
  db,
  admin,
  partners,
  onChange,
}: {
  db: SupabaseClient;
  admin: boolean;
  partners: Record<string, any>[];
  onChange: () => void;
}) {
  const { format: money, payment } = useMoney();
  const sum = (items: Reward[], key: "base" | "amount") =>
    money(
      items.reduce((total, x) => total + Math.round(x[key] * 100), 0) / 100,
    );

  const [data, setData] = useState<Data>(),
    [message, say] = useState(""),
    [busy, lock] = useState(false),
    [dialog, open] = useState<Dialog>(),
    [filter, select] = useState(""),
    [status, pick] = useState("");
  useEffect(() => {
    if (busy) return;
    let active = true;
    const refresh = async () => {
      const result = await db.rpc("network_data");
      if (!active) return;
      if (result.error) say("Não foi possível atualizar as comissões.");
      else setData(result.data);
    };
    refresh();
    const interval = setInterval(() => {
      if (!document.hidden) refresh();
    }, 12000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [db, busy]);
  function show(d: Dialog) {
    say("");
    open(d);
  }
  async function submit(action: string, fields: Record<string, unknown>) {
    if (busy) return;
    lock(true);
    say("");
    try {
      if (action === "add") {
        const { data, error } = await db.functions.invoke("convidar-parceiro", {
          body: fields,
        });
        if (error || !data?.ok) {
          const detail = await error?.context?.json?.().catch(() => null);
          throw Error(
            detail?.message ||
              "Convite não confirmado. Confira a rede antes de tentar novamente.",
          );
        }
      } else if (action === "toggle") {
        const id = String(fields.uid);
        const { error } = await db.rpc("manage_influencer", {
          user_id: id,
          display_name: String(fields.name).trim(),
          enabled: fields.enabled === true,
        });
        if (error)
          throw Error(
            error.code === "23505"
              ? "Já existe um perfil com este nome."
              : error.code === "P0001"
                ? error.message
                : "Confira os dados da conta.",
          );
      } else {
        if (action === "accept") {
          const target = partners.find(
            (p) =>
              p.active &&
              p.name.toLowerCase() === String(fields.name).toLowerCase(),
          );
          if (!target)
            throw Error(
              "Cadastre ou ative o influencer com o mesmo nome antes de aceitar.",
            );
          if (
            !window.confirm(
              "Confirme o vínculo de " + target.name + " com o indicador?",
            )
          )
            return;
          fields.member_id = target.id;
        }
        const { error } = await db.rpc("network_action", {
          d: { action, ...fields },
        });
        if (error)
          throw Error(
            error.code === "23505"
              ? "Já existe uma solicitação ou referência igual."
              : error.message,
          );
      }
      onChange();
      open(undefined);
      say(
        action === "add"
          ? "Convite enviado para " +
              fields.email +
              ". O parceiro deve abrir o e-mail para definir a senha."
          : action === "invite"
            ? "Indicação enviada para aprovação."
            : action === "pay"
              ? "Pagamento registrado."
              : "Alteração salva.",
      );
    } catch (error) {
      say(error instanceof Error ? error.message : "Falha ao salvar.");
    } finally {
      lock(false);
    }
  }
  if (!data) return <p role="status">{message || "Carregando rede…"}</p>;
  const { members, items, requests } = data;
  const filtered = items.filter(
    (i) =>
      (!filter || i.seller === filter || i.referrer === filter) &&
      (!status || (status === "paid" ? i.paid : !i.paid)),
  );
  const names = Array.from(
    new Set(
      items.flatMap((i) => (admin ? [i.seller, i.referrer] : [i.seller])),
    ),
  ).sort();
  const involved = members.filter((m) => m.sponsor);
  return (
    <div className="network">
      <div className="bar">
        <div>
          <h1>{admin ? "Rede de influencers" : "Meus influencers"}</h1>
          <p>
            A comissão do indicado e o bônus de quem indicou são calculados
            separadamente sobre o lucro da venda.
          </p>
        </div>
        <button
          className="primary"
          onClick={() => show({ kind: admin ? "add" : "invite" })}
        >
          <UserPlus />
          {admin ? "Novo influencer" : "Indicar influencer"}
        </button>
      </div>
      {!dialog && message && <p role="status">{message}</p>}
      <section>
        <article>
          Indicados diretos<strong>{involved.length}</strong>
        </article>
        <article>
          Comissões dos indicados<strong>{sum(items, "base")}</strong>
        </article>
        <article>
          Bônus em aberto
          <strong>
            {sum(
              items.filter((i) => !i.paid),
              "amount",
            )}
          </strong>
        </article>
        <article>
          Bônus pagos
          <strong>
            {sum(
              items.filter((i) => i.paid),
              "amount",
            )}
          </strong>
        </article>
      </section>
      {requests.length > 0 && (
        <div className="panel requests">
          <h2>Indicações pendentes</h2>
          {requests.map((r) => (
            <div key={r.id} className="request">
              <b>{r.candidate}</b>
              <span>Indicação de {r.referrer}</span>
              {admin && (
                <>
                  <button
                    disabled={busy}
                    onClick={() =>
                      members.some(
                        (m) =>
                          m.name.toLowerCase() === r.candidate.toLowerCase(),
                      )
                        ? submit("accept", { id: r.id, name: r.candidate })
                        : show({ kind: "add", request: r })
                    }
                  >
                    Aceitar indicação
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => submit("reject", { id: r.id })}
                  >
                    Recusar
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      )}
      <div className="panel">
        <div className="filters">
          <h2>
            <Wallet /> Comissões por indicação
          </h2>
          <select
            aria-label="Filtrar influencer"
            value={filter}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">Todos os influencers</option>
            {names.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
          <select
            aria-label="Situação do bônus"
            value={status}
            onChange={(e) => pick(e.target.value)}
          >
            <option value="">Todos os bônus</option>
            <option value="open">Em aberto</option>
            <option value="paid">Pagos</option>
          </select>
        </div>
        {filtered.length > 0 ? (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Influencer que indicou</th>
                  {admin && (
                    <>
                      <th>Quem recebe</th>
                      <th>Cliente</th>
                    </>
                  )}
                  <th>Venda</th>
                  <th>Lucro da venda</th>
                  <th>Comissão do Influencer</th>
                  <th>Percentual</th>
                  <th>{admin ? "Bônus" : "Meu bônus"}</th>
                  <th>Situação</th>
                  {admin && <th>Ação</th>}
                </tr>
              </thead>
              <tbody>
                {filtered.map((i) => (
                  <tr key={i.id}>
                    <td>
                      <b>{i.seller}</b>
                    </td>
                    {admin && (
                      <>
                        <td>{i.referrer}</td>
                        <td>{i.customer}</td>
                      </>
                    )}
                    <td>{date(i.date)}</td>
                    <td>{money(i.profit)}</td>
                    <td>
                      {money(i.base)} <small>{i.direct}</small>
                    </td>
                    <td>{i.pct}%</td>
                    <td>
                      <b>{money(i.amount)}</b>
                    </td>
                    <td>
                      <span
                        className={
                          "tag " +
                          (i.paid ? "won" : i.approved ? "quoted" : "pending")
                        }
                      >
                        {i.paid
                          ? "Pago dia " + date(i.paid)
                          : i.approved
                            ? "Aprovado"
                            : "Em aberto"}
                      </span>
                      {i.review && <small> · Conferir ajuste</small>}
                    </td>
                    {admin && (
                      <td>
                        {i.paid ? (
                          i.reference || "—"
                        ) : (
                          <button
                            className="networkAction"
                            onClick={() =>
                              show({
                                kind: i.approved ? "pay" : "approve",
                                item: i,
                              })
                            }
                          >
                            {i.approved ? "Registrar PIX" : "Aprovar bônus"}
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <footer>
            {items.length
              ? "Nenhum bônus neste filtro."
              : "Os bônus aparecem aqui quando um indicado confirma uma venda com lucro."}
          </footer>
        )}
        {filtered.length > 0 && (
          <footer>
            {filtered.length} venda(s) · Total dos bônus exibidos{" "}
            {sum(filtered, "amount")}
          </footer>
        )}
      </div>
      <div className="panel">
        <div className="filters">
          <h2>
            <Users />
            {admin ? "Influencers e percentuais" : "Indicados diretos"}
          </h2>
        </div>
        {members.length ? (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Influencer</th>
                  {admin && (
                    <>
                      <th>Indicado por</th>
                      <th>Comissão base</th>
                    </>
                  )}
                  <th>Bônus por indicação</th>
                  <th>Vendas com bônus</th>
                  <th>
                    {admin
                      ? "Comissões nas vendas com bônus"
                      : "Comissões geradas"}
                  </th>
                  <th>Bônus gerados</th>
                  {admin && (
                    <>
                      <th>Acesso</th>
                      <th>Editar</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {members.map((m) => {
                  const account = partners.find((p) => p.id === m.id);
                  const list = items.filter((i) => i.seller === m.name);
                  return (
                    <tr key={m.id}>
                      <td>
                        <b>{m.name}</b>
                        {admin && account?.contact_email && (
                          <>
                            <br />
                            <small>{account.contact_email}</small>
                            <br />
                            <small>{account.whatsapp}</small>
                          </>
                        )}
                      </td>
                      {admin && (
                        <>
                          <td>{m.referrer || "—"}</td>
                          <td>{m.rate}%</td>
                        </>
                      )}
                      <td>{m.sponsor ? m.bonus + "%" : "—"}</td>
                      <td>{list.length}</td>
                      <td>{sum(list, "base")}</td>
                      <td>{sum(list, "amount")}</td>
                      {admin && (
                        <td>
                          <button
                            className="networkAction"
                            disabled={busy || !account}
                            onClick={() => {
                              if (
                                window.confirm(
                                  (account?.active ? "Desativar" : "Ativar") +
                                    " o acesso de " +
                                    m.name +
                                    "?",
                                )
                              )
                                submit("toggle", {
                                  uid: m.id,
                                  name: m.name,
                                  enabled: !account?.active,
                                });
                            }}
                          >
                            {account?.active ? "Desativar" : "Ativar"}
                          </button>
                        </td>
                      )}
                      {admin && (
                        <td>
                          <button
                            className="networkAction"
                            aria-label={"Editar " + m.name}
                            onClick={() =>
                              show({ kind: "settings", member: m })
                            }
                          >
                            <Pencil />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <footer>
            Indique um influencer para começar. O administrador confirmará o
            vínculo.
          </footer>
        )}
      </div>
      {dialog && (
        <div className="overlay">
          <form
            role="dialog"
            aria-modal="true"
            onSubmit={(e) => {
              e.preventDefault();
              const fields = Object.fromEntries(new FormData(e.currentTarget));
              const entity =
                "member" in dialog
                  ? dialog.member
                  : "item" in dialog
                    ? dialog.item
                    : undefined;
              submit(dialog.kind, {
                ...fields,
                request: "request" in dialog ? dialog.request?.id : undefined,
                id: entity?.id,
                version: entity?.version,
              });
            }}
          >
            <div className="bar">
              <h2>
                {dialog.kind === "settings"
                  ? dialog.member.name
                  : dialog.kind === "add"
                    ? "Novo influencer"
                    : dialog.kind === "invite"
                      ? "Indicar influencer"
                      : dialog.kind === "pay"
                        ? "Registrar pagamento"
                        : "Aprovar bônus"}
              </h2>
              <button
                type="button"
                aria-label="Fechar"
                disabled={busy}
                onClick={() => {
                  open(undefined);
                  say("");
                }}
              >
                <X />
              </button>
            </div>
            {"member" in dialog ? (
              <>
                <label>
                  Indicado por
                  <select
                    name="sponsor"
                    defaultValue={dialog.member.sponsor || ""}
                  >
                    <option value="">Sem indicação</option>
                    {members
                      .filter((m) => m.id !== dialog.member.id)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                  </select>
                </label>
                <div className="fields">
                  <label>
                    Comissão sobre o lucro (%)
                    <input
                      type="number"
                      step=".01"
                      min="0"
                      max="100"
                      required
                      name="rate"
                      defaultValue={dialog.member.rate}
                    />
                  </label>
                  <label>
                    Bônus sobre o lucro (%)
                    <input
                      type="number"
                      step=".01"
                      min="0"
                      max="100"
                      required
                      name="bonus"
                      defaultValue={dialog.member.bonus}
                    />
                  </label>
                </div>
                <p className="hint">
                  A comissão base vale para novos leads. O vínculo e o bônus
                  valem para novas vendas.
                </p>
              </>
            ) : "item" in dialog ? (
              <>
                <div className="summary">
                  <b>
                    {dialog.item.referrer} · {payment(dialog.item.amount)}
                  </b>
                  <p>
                    {dialog.item.pct}% sobre o lucro de{" "}
                    {money(dialog.item.profit)} na venda de {dialog.item.seller}
                    .
                  </p>
                </div>
                {dialog.kind === "pay" && (
                  <>
                    <p>Registre somente um PIX já realizado.</p>
                    <label>
                      Data do PIX
                      <input type="date" name="date" required />
                    </label>
                    <label>
                      Referência do PIX (opcional)
                      <input name="reference" />
                    </label>
                  </>
                )}
              </>
            ) : (
              <>
                <label>
                  {admin ? "Nome completo" : "Nome do influencer"}
                  <input
                    name="name"
                    minLength={2}
                    maxLength={70}
                    required
                    defaultValue={dialog.request?.candidate}
                  />
                </label>
                {admin && (
                  <>
                    <label>
                      E-mail
                      <input
                        type="email"
                        name="email"
                        autoComplete="off"
                        maxLength={254}
                        required
                      />
                    </label>
                    <div className="fields">
                      <label>
                        WhatsApp com DDI
                        <input
                          type="tel"
                          name="phone"
                          placeholder="+55 41 99999-9999"
                          maxLength={25}
                          required
                        />
                      </label>
                      <label>
                        Comissão sobre o lucro (%)
                        <input
                          type="number"
                          step=".01"
                          min="0"
                          max="100"
                          required
                          name="rate"
                          defaultValue={15}
                        />
                      </label>
                    </div>
                    {dialog.request ? (
                      <p>
                        Indicado por <b>{dialog.request.referrer}</b>
                        <input
                          type="hidden"
                          name="sponsor"
                          value={dialog.request.sponsor}
                        />
                      </p>
                    ) : (
                      <label>
                        Indicado por (opcional)
                        <select name="sponsor">
                          <option value="">Sem indicação</option>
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
                  </>
                )}
                <p className="hint">
                  {admin
                    ? "O parceiro receberá um link por e-mail para criar a senha."
                    : "O administrador verifica a indicação antes de liberar o vínculo."}
                </p>
              </>
            )}
            {message && <p role="alert">{message}</p>}
            <button className="primary" disabled={busy}>
              {dialog.kind === "approve"
                ? "Confirmar aprovação"
                : dialog.kind === "pay"
                  ? "Confirmar pagamento"
                  : dialog.kind === "invite"
                    ? "Enviar indicação"
                    : dialog.kind === "add"
                      ? "Enviar convite"
                      : "Salvar"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
