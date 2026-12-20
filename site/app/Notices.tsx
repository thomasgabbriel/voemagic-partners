import { spain } from "./NoticeTime";
import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Bell, Send, Mail, X, RefreshCw } from "lucide-react";
const targets = {
  telegram: "Telegram",
  email: "E-mail 1",
  email2: "E-mail 2",
  email3: "E-mail 3",
  email4: "E-mail 4",
};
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
type Settings = {
  telegram: boolean;
  email: boolean;
  version: number;
  online: boolean;
  simulation: boolean;
  targets: (keyof typeof targets)[];
  history: {
    updated: string;
    target: keyof typeof targets;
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
  const dirty =
    data && (draft?.telegram !== data.telegram || draft?.email !== data.email);
  async function load(action = "read") {
    if (active.current) return;
    active.current = true;
    lock(true);
    fail("");
    try {
      const { data: result, error } = await db
        .rpc("crm_notices", {
          d: {
            action,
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
      if (action !== "refresh") edit(result);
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
                : "Destinatários definidos no serviço privado de avisos."}{" "}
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
              const count = data.targets.filter((t) => t.startsWith(k)).length;
              return (
                <label key={k} className="noticeOption">
                  <Icon />
                  <span>
                    {k === "telegram" ? "Telegram" : "E-mail"}
                    <small>
                      {!count
                        ? "Aguardando configuração"
                        : k === "telegram"
                          ? "Grupo privado"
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
              );
            })}
            <div className="noticeActions">
              <button
                className="primary"
                disabled={!dirty || busy}
                onClick={() => load("save")}
              >
                Salvar canais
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
                {targets[h.target]} ·{" "}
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
