"use client";
import { useEffect, useState } from "react";
import {
  createClient,
  type SupabaseClient,
  type Session,
} from "@supabase/supabase-js";
import {
  Plane,
  ArrowRight,
  Eye,
  EyeOff,
  ShieldCheck,
  Mail,
  LockKeyhole,
} from "lucide-react";
import { url, key } from "./config";
import Dashboard from "./Dashboard";

type Screen = "login" | "recover" | "reset";
type Row = Record<string, any>;
const title = {
  login: "Boas-vindas",
  recover: "Recuperar senha",
  reset: "Defina sua senha",
};
const subtitle = {
  login: "Entre para acompanhar suas indicações e comissões.",
  recover: "Informe o e-mail da conta para receber o link de recuperação.",
  reset: "Digite e confirme sua nova senha.",
};
const submitLabel = {
  login: "Entrar",
  recover: "Enviar link",
  reset: "Salvar nova senha",
};
let client: SupabaseClient;
export default function Access() {
  const [ready, setReady] = useState(false),
    [session, setSession] = useState<Session | null>(null),
    [screen, change] = useState<Screen>("login"),
    [notice, say] = useState(""),
    [busy, lock] = useState(false),
    [visible, show] = useState(false),
    [connection, status] = useState(""),
    [profile, setProfile] = useState<Row>(),
    [denied, deny] = useState(false),
    [retry, reload] = useState(0);
  useEffect(() => {
    const initial = new URL(location.href);
    const hash = new URLSearchParams(initial.hash.slice(1));
    const failure = hash.has("error") || initial.searchParams.has("error");
    const recovery =
      !failure &&
      (["recovery", "invite"].includes(hash.get("type") || "") ||
        (initial.searchParams.has("definir") && hash.has("access_token")));
    if (recovery) change("reset");
    if (failure) say("Este link expirou ou é inválido. Solicite outro.");
    client ??= createClient(url, key, {
      auth: {
        flowType: "implicit",
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
    const { data } = client.auth.onAuthStateChange((event, next) => {
      if (event === "PASSWORD_RECOVERY") change("reset");
      if (event === "SIGNED_OUT") {
        change("login");
        setProfile(undefined);
        deny(false);
      }
      if (event === "INITIAL_SESSION") {
        setReady(true);
        if (initial.hash || initial.searchParams.has("definir") || failure)
          history.replaceState(null, "", location.pathname);
        if (!next && recovery) {
          change("recover");
          say("Solicite um novo link para definir sua senha.");
        }
      }
      setSession(next);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  const uid = session?.user.id;
  useEffect(() => {
    setProfile(undefined);
    deny(false);
    if (!uid || screen === "reset") return;
    let current = true;
    client.rpc("sheet").then(({ data, error }) => {
      if (!current) return;
      if (!error && data?.me?.id === uid) {
        setProfile(data);
        say("");
      } else {
        deny(true);
        say(
          error?.code === "P0002"
            ? "Seu perfil ainda não foi liberado ou está inativo. Entre em contato com a equipe da VoeMagic."
            : "Não foi possível carregar o painel. Confira a conexão e tente novamente.",
        );
      }
    });
    return () => {
      current = false;
    };
  }, [uid, screen, retry]);
  async function logout() {
    lock(true);
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error) {
      setProfile(undefined);
      deny(true);
      say("Falha ao encerrar a sessão. Tente sair novamente.");
    } else {
      say("");
      show(false);
    }
    lock(false);
  }
  function go(s: Screen) {
    change(s);
    say("");
    show(false);
    status("");
  }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") || "").trim(),
      password = String(data.get("password") || "");
    if (screen === "reset" && password !== data.get("confirm")) {
      say("As senhas precisam ser iguais.");
      return;
    }
    lock(true);
    say("");
    try {
      const home = location.origin + location.pathname;
      const { error } =
        screen === "recover"
          ? await client.auth.resetPasswordForEmail(email, {
              redirectTo: home + "?definir=1",
            })
          : screen === "reset"
            ? await client.auth.updateUser({ password })
            : await client.auth.signInWithPassword({ email, password });
      if (error) {
        const minimum = error.message.match(/at least (\d+) characters/i)?.[1];
        if (screen === "reset" && minimum) {
          say(`Use pelo menos ${minimum} caracteres na senha.`);
          return;
        }
        say(
          error.status === 429
            ? "Muitas tentativas. Aguarde alguns minutos."
            : error.code === "invalid_credentials"
              ? "E-mail ou senha incorretos."
              : error.code === "email_not_confirmed"
                ? "Confirme seu e-mail para entrar."
                : error.code === "signup_disabled"
                  ? "O cadastro está fechado. Procure a equipe da VoeMagic."
                  : error.code === "same_password"
                    ? "Escolha uma senha diferente da anterior."
                    : error.code === "weak_password"
                      ? "Use uma senha mais forte."
                      : "Não foi possível concluir. Verifique a conexão e tente novamente.",
        );
        return;
      }
      if (screen === "recover") {
        go("login");
        say(
          "Se o e-mail estiver cadastrado, você receberá o link de recuperação.",
        );
      }
      if (screen === "reset") {
        go("login");
        say("Senha atualizada.");
      }
    } catch {
      say("Não foi possível acessar o serviço de autenticação.");
    } finally {
      lock(false);
    }
  }
  async function check() {
    status("Verificando…");
    try {
      const r = await fetch(url + "/auth/v1/settings", {
        headers: { apikey: key },
        signal: AbortSignal.timeout(9000),
      });
      status(
        r.ok && typeof (await r.json()).external === "object"
          ? "Supabase Auth conectado."
          : r.status === 401
            ? "Chave pública recusada pelo Supabase."
            : "Não foi possível confirmar a conexão.",
      );
    } catch {
      status("Não foi possível alcançar o Supabase.");
    }
  }
  if (ready && uid && profile?.me?.id === uid && screen !== "reset")
    return (
      <Dashboard
        key={uid}
        db={client}
        initial={profile}
        logout={logout}
        onBlocked={() => {
          setProfile(undefined);
          deny(true);
          say("Acesso indisponível. Consulte o administrador.");
        }}
      />
    );
  const waiting = !ready || (uid && screen !== "reset" && !denied);
  return (
    <div className="access">
      <div className="entry">
        <div className="brand">
          <Plane /> VoeMagic <span>Partners</span>
        </div>
        <div className="loginCard">
          {waiting ? (
            <p aria-live="polite">Carregando…</p>
          ) : denied && uid && screen !== "reset" ? (
            <>
              <h1>Acesso ao painel</h1>
              <p role="alert">{notice}</p>
              <button className="primary" onClick={() => reload((v) => v + 1)}>
                Verificar acesso
              </button>
              <button className="link" onClick={logout}>
                Sair
              </button>
            </>
          ) : (
            <>
              <h1>{title[screen]}</h1>
              <p>{subtitle[screen]}</p>
              <form key={screen} onSubmit={submit}>
                {screen !== "reset" && (
                  <label>
                    E-mail
                    <span>
                      <Mail />
                      <input
                        name="email"
                        placeholder="voce@exemplo.com"
                        type="email"
                        autoComplete="email"
                        required
                      />
                    </span>
                  </label>
                )}
                {screen !== "recover" && (
                  <label>
                    {screen === "reset" ? "Nova senha" : "Senha"}
                    <span>
                      <LockKeyhole />
                      <input
                        type={visible ? "text" : "password"}
                        name="password"
                        placeholder={
                          screen === "login"
                            ? "Digite sua senha"
                            : "Digite a nova senha"
                        }
                        autoComplete={
                          screen === "login"
                            ? "current-password"
                            : "new-password"
                        }
                        required
                      />
                      <button
                        type="button"
                        className="reveal"
                        aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
                        onClick={() => show(!visible)}
                      >
                        {visible ? <EyeOff /> : <Eye />}
                      </button>
                    </span>
                  </label>
                )}
                {screen === "reset" && (
                  <label>
                    Confirme a senha
                    <span>
                      <LockKeyhole />
                      <input
                        type={visible ? "text" : "password"}
                        autoComplete="new-password"
                        name="confirm"
                        required
                      />
                    </span>
                  </label>
                )}
                {screen === "login" && (
                  <button
                    type="button"
                    className="link forgot"
                    onClick={() => go("recover")}
                  >
                    Esqueci minha senha
                  </button>
                )}
                {notice && <p role="alert">{notice}</p>}
                <button className="primary" disabled={busy}>
                  {busy ? "Aguarde…" : submitLabel[screen]}
                  <ArrowRight />
                </button>
              </form>
              {screen === "login" ? (
                <p className="hint">
                  O cadastro de parceiros é exclusivo por convite da VoeMagic.
                </p>
              ) : (
                <button
                  disabled={busy}
                  className="link"
                  onClick={() => (screen === "reset" ? logout() : go("login"))}
                >
                  Voltar para o login
                </button>
              )}
            </>
          )}
          <div className="checkConnection">
            <button onClick={check}>
              <ShieldCheck />
              Verificar conexão
            </button>
            <small aria-live="polite">{connection}</small>
          </div>
        </div>
      </div>
    </div>
  );
}
