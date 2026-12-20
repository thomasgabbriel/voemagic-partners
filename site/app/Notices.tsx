import { spain } from "./NoticeTime";
import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Bell, Send, Mail, X, RefreshCw } from "lucide-react";
import { Recipients, destinationLabel, type Destinations } from "./Recipients";
const labels = {
  waiting: "Na fila",
  retry: "Nova tentativa",
  sent: "Enviado",
  simulated: "Simulado",
  failed: "Falhou",
  sending: "Enviando",
  unknown: "Sem confirmação",
  expired: "Expirado",
};
const names = {
  checkin: "Check-in",
  followup: "Follow-up",
  return: "Volta cancelável",
};
type Settings = Destinations & {
  telegram: boolean;
  email: boolean;
  version: number;
  online: boolean;
  simulation: boolean;
  targets: string[];
  history: {
    updated: string;
    target: string;
    state: keyof typeof labels;
    test: boolean;
    customer?: string;
    kind?: keyof typeof names;
  }[];
};
export default function Notices({ db }: { db: SupabaseClient }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [data, set] = useState<Settings>(),
    [draft, edit] = useState<Settings>(),
    [busy, lock] = useState(false),
    [message, say] = useState(""),
    [error, fail] = useState("");
  const active = useRef(false);
  const destinationsChanged =
    JSON.stringify(draft?.addresses) !== JSON.stringify(data?.addresses) ||
    JSON.stringify(draft?.paused) !== JSON.stringify(data?.paused);
  const dirty =
    destinationsChanged ||
    (data &&
      (draft?.telegram !== data.telegram || draft?.email !== data.email));
  async function load(action = "read", only?: string) {
    if (active.current) return;
    if (action === "save" && draft?.addresses) {
      const seen = new Set<string>();
      for (const [id, value] of Object.entries(draft.addresses)) {
        const v = value.trim();
        if (
          !(
            id.startsWith("telegram")
              ? /^-[1-9]\d{0,18}$/
              : /^[^\s,;<>@]+@[^\s,;<>@]+\.[^\s,;<>@]+$/
          ).test(v)
        ) {
          fail("Confira o campo " + destinationLabel(id) + ".");
          return;
        }
        if (seen.has(v.toLowerCase())) {
          fail("Destinatário duplicado.");
          return;
        }
        seen.add(v.toLowerCase());
      }
      if (
        destinationsChanged &&
        !window.confirm(
          "Salvar os destinatários? Os ativos receberão dados de clientes nos próximos avisos. Confira se todos têm autorização.",
        )
      )
        return;
    }
    active.current = true;
    lock(true);
    fail("");
    try {
      const { data: result, error } = await db
        .rpc("crm_notices", {
          d: {
            action,
            only,
            ...(action === "save" && draft?.addresses
              ? {
                  addresses: Object.fromEntries(
                    Object.entries(draft.addresses).map(([id, v]) => [
                      id,
                      v.trim(),
                    ]),
                  ),
                  paused: draft.paused,
                }
              : {}),
            version: draft?.version,
            email: draft?.email,
            telegram: draft?.telegram,
          },
        })
        .abortSignal(AbortSignal.timeout(12000));
      if (error) {
        fail(
          error.code === "P0001"
            ? error.message
            : "Avisos indisponíveis. Confira a instalação e a conexão.",
        );
        return;
      }
      set(result);
      if (action !== "refresh" || !dirty) edit(result);
      if (action === "save") say("Preferências salvas.");
      if (action === "test")
        say("Teste na fila. Acompanhe o histórico abaixo.");
    } catch {
      fail("Não foi possível consultar os avisos.");
    } finally {
      active.current = false;
      lock(false);
    }
  }
  useEffect(() => {
    if (!data) return;
    const timer = setInterval(() => {
      if (dialog.current?.open && !document.hidden) void load("refresh");
    }, 6000);
    return () => clearInterval(timer);
  }, [data, draft]);
  const addresses = draft?.addresses;
  return (
    <>
      <button
        type="button"
        onClick={() => {
          say("");
          set(undefined);
          edit(undefined);
          dialog.current?.showModal();
          void load();
        }}
      >
        <Bell />
        Avisos
      </button>
      <dialog ref={dialog} className="noticeDialog" aria-label="Avisos do CRM">
        <div className="bar">
          <h2>Avisos do CRM</h2>
          <button
            aria-label="Fechar avisos"
            onClick={() => dialog.current?.close()}
          >
            <X />
          </button>
        </div>
        {!data && busy && <p>Consultando canais…</p>}
        {data && draft && (
          <>
            <p className="noticeInfo">
              {data.simulation
                ? "Simulação · Nenhuma mensagem real será enviada."
                : addresses
                  ? "Somente administradores podem alterar os destinos."
                  : "Aguardando importação dos destinatários do Apps Script."}{" "}
              {data.online
                ? "Serviço conectado."
                : "Serviço sem conexão recente."}
            </p>
            <p>
              Agende em Brasília. Madri mostra o mesmo instante, com ajuste de
              verão. Ao concluir ou excluir a tarefa, os próximos avisos são
              cancelados.
            </p>
            {(["telegram", "email"] as const).map((k) => {
              const Icon = k === "telegram" ? Send : Mail;
              const count = addresses
                ? Object.keys(addresses).filter(
                    (t) => t.startsWith(k) && !draft.paused.includes(t),
                  ).length
                : data.targets.filter((t) => t.startsWith(k)).length;
              return (
                <div key={k}>
                  <label className="noticeOption">
                    <Icon />
                    <span>
                      {k === "telegram" ? "Telegram" : "E-mail"}
                      <small>
                        {!count
                          ? "Nenhum destino ativo"
                          : k === "telegram"
                            ? count === 1
                              ? "Um grupo privado"
                              : count + " grupos privados"
                            : count > 1
                              ? count + " destinatários"
                              : "Um destinatário"}
                      </small>
                    </span>
                    <input
                      type="checkbox"
                      checked={draft[k]}
                      disabled={busy || (!count && !draft[k])}
                      onChange={(e) => {
                        edit({ ...draft, [k]: e.target.checked });
                        say("");
                      }}
                    />
                  </label>
                  <Recipients
                    channel={k}
                    settings={draft}
                    busy={busy}
                    canTest={!busy && !dirty && data.online && draft[k]}
                    test={(id) => load("test", id)}
                    change={(s) => {
                      edit({ ...draft, ...s });
                      say("");
                      fail("");
                    }}
                  />
                </div>
              );
            })}
            {addresses && (
              <small>
                Novos destinos começam pausados. Marque os que devem receber
                avisos e salve antes de testar. Intervalo entre testes de um
                minuto.
              </small>
            )}
            <div className="noticeActions">
              <button
                className="primary"
                disabled={!dirty || busy}
                onClick={() => load("save")}
              >
                Salvar alterações
              </button>
              <button
                disabled={
                  busy ||
                  dirty ||
                  !data.online ||
                  (!data.telegram && !data.email)
                }
                onClick={() => load("test")}
              >
                {data.simulation ? "Simular envio" : "Enviar teste"}
              </button>
            </div>
            {message && <p role="status">{message}</p>}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="bar">
          <h3>Histórico de avisos</h3>
          <button
            disabled={busy}
            aria-label="Atualizar avisos"
            onClick={() => {
              say("");
              if (!dirty || window.confirm("Descartar alterações não salvas?"))
                void load();
            }}
          >
            <RefreshCw />
          </button>
        </div>
        {data && !data.history.length && (
          <small>Nenhum aviso registrado.</small>
        )}
        {data?.history.map((h, i) => (
          <div className="noticeItem" key={i}>
            <span>
              {h.test
                ? "Teste"
                : h.kind
                  ? names[h.kind] + " · " + h.customer
                  : "Tarefa removida"}
              <small>
                {destinationLabel(h.target)} ·{" "}
                {new Date(h.updated).toLocaleString("pt-BR", {
                  timeZone: "America/Sao_Paulo",
                  dateStyle: "short",
                  timeStyle: "short",
                })}{" "}
                (Brasília)
                <span className="esTime">Madri · {spain(h.updated)}</span>
              </small>
            </span>
            <b>{labels[h.state]}</b>
          </div>
        ))}
      </dialog>
    </>
  );
}
