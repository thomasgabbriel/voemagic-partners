import { Plus, Trash2, Send } from "lucide-react";
export type Destinations = {
  addresses?: Record<string, string> | null;
  paused: string[];
};
export const destinationLabel = (id: string) =>
  id.replace(
    /^(telegram|email)([2-9]?)$/,
    (_, type, num) => (type === "email" ? "E-mail " : "Grupo ") + (num || "1"),
  );
export function Recipients({
  channel,
  settings,
  change,
  test,
  canTest,
  busy,
}: {
  channel: "telegram" | "email";
  settings: Destinations;
  change: (s: Destinations) => void;
  test: (id: string) => void;
  canTest: boolean;
  busy: boolean;
}) {
  const addresses = settings.addresses;
  if (!addresses) return null;
  const paused = settings.paused;
  const group = channel === "telegram";
  const keys = Object.keys(addresses)
    .filter((k) => k.startsWith(channel))
    .sort();
  const free = Array.from({ length: 9 }, (_, i) =>
    i ? channel + (i + 1) : channel,
  ).find((k) => !(k in addresses));
  return (
    <div className="recipients">
      {keys.map((id) => {
        const label = destinationLabel(id),
          on = !paused.includes(id);
        return (
          <div key={id} className="recipient">
            <div className="recipientTop">
              <label>
                <input
                  disabled={busy}
                  type="checkbox"
                  checked={on}
                  aria-label={"Ativar " + label}
                  onChange={() =>
                    change({
                      addresses,
                      paused: on
                        ? [...paused, id]
                        : paused.filter((x) => x !== id),
                    })
                  }
                />
                {label} · {on ? "Ativo" : "Pausado"}
              </label>
              <button
                type="button"
                disabled={!canTest || !on}
                aria-label={"Testar " + label}
                onClick={() => test(id)}
              >
                <Send />
                Testar
              </button>
              <button
                type="button"
                disabled={busy}
                aria-label={"Remover " + label}
                onClick={() => {
                  const copy = { ...addresses };
                  delete copy[id];
                  change({
                    addresses: copy,
                    paused: paused.filter((x) => x !== id),
                  });
                }}
              >
                <Trash2 />
              </button>
            </div>
            <input
              aria-label={label}
              type={group ? "text" : "email"}
              autoComplete="off"
              disabled={busy}
              placeholder={group ? "ID negativo do grupo" : "nome@exemplo.com"}
              value={addresses[id]}
              onChange={(e) =>
                change({
                  addresses: { ...addresses, [id]: e.target.value },
                  paused,
                })
              }
            />
          </div>
        );
      })}
      {free && (
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            change({
              addresses: { ...addresses, [free]: "" },
              paused: [...paused, free],
            })
          }
        >
          <Plus />
          {group ? "Adicionar grupo" : "Adicionar e-mail"}
        </button>
      )}
      {group && (
        <small>
          Adicione o bot ao grupo privado e informe o ID com o sinal de menos. O
          token permanece no Apps Script.
        </small>
      )}
    </div>
  );
}
