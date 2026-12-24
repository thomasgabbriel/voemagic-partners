import { useMoney } from "./Currency";
import { useState } from "react";

// Prévia em centavos e centésimos de percentual, com o mesmo arredondamento do banco.
function cents(value: string) {
  if (!/^\d{1,12}(\.\d{0,2})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole + fraction.padEnd(2, "0"));
}
function money(value: bigint) {
  return (Number(value) / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}
// Aceita digitação simples e valores colados no formato brasileiro.
export function decimalValue(text: string) {
  const value = text.trim().replace(/^R\$\s*/i, "");
  if (/^\d{1,3}(\.\d{3})+(,\d{0,2})?$/.test(value))
    return value.replaceAll(".", "").replace(",", ".");
  return value.replace(",", ".");
}

function MoneyInput({
  name,
  value,
  onChange,
  allowZero = false,
}: {
  name: string;
  value: string;
  onChange: (value: string) => void;
  allowZero?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const amount = cents(decimalValue(value));
  return (
    <input
      name={name}
      type="text"
      inputMode="decimal"
      placeholder="R$ 0,00"
      required
      value={editing || amount === null ? value : money(amount)}
      onFocus={(e) => {
        e.currentTarget.select();
      }}
      onChange={(e) => {
        setEditing(true);
        const text = e.target.value;
        const parsed = cents(decimalValue(text));
        e.target.setCustomValidity(
          !text
            ? ""
            : parsed === null
              ? "Informe um valor válido, como R$ 10.000,00."
              : !allowZero && parsed === 0n
                ? "Informe um valor maior que zero."
                : "",
        );
        onChange(text);
      }}
      onBlur={() => {
        if (amount !== null) onChange(decimalValue(value).replace(".", ","));
        setEditing(false);
      }}
    />
  );
}
export default function FinancialFields({
  lead,
  quote,
}: {
  lead: Record<string, any>;
  quote: boolean;
}) {
  const { format, inEuros } = useMoney();
  const [price, setPrice] = useState(
    String((quote ? lead.quote : lead.gross || lead.quote) ?? ""),
  );
  const [cost, setCost] = useState(
    String((!quote && lead.gross ? lead.cost : lead.quote_cost) ?? ""),
  );
  const [rate, setRate] = useState(
    String(quote ? (lead.quote_rate ?? lead.rate) : lead.rate),
  );
  const amount = cents(decimalValue(price)),
    expenses = cents(decimalValue(cost)),
    percent = cents(rate);
  const profit =
    amount !== null && expenses !== null ? amount - expenses : null;
  const reward =
    profit !== null && percent !== null && percent <= 10000n
      ? ((profit > 0n ? profit : 0n) * percent + 5000n) / 10000n
      : null;
  return (
    <>
      <div className="fields finance">
        <label>
          {quote ? "Valor da cotação" : "Valor da venda"} (R$)
          <MoneyInput
            name={quote ? "quote" : "gross"}
            value={price}
            onChange={setPrice}
          />
          {inEuros && amount !== null && (
            <small>≈ {format(Number(amount) / 100)}</small>
          )}
        </label>
        <label>
          Valor de custo (R$)
          <MoneyInput
            name={quote ? "quote_cost" : "cost"}
            value={cost}
            onChange={setCost}
            allowZero
          />
          {inEuros && expenses !== null && (
            <small>≈ {format(Number(expenses) / 100)}</small>
          )}
        </label>
        <label>
          Comissão sobre o lucro (%)
          <input
            type="number"
            name="rate"
            min="0"
            max="100"
            step="0.01"
            required
            value={rate}
            onChange={(e) => setRate(e.target.value)}
          />
        </label>
        <label>
          Valor da comissão{quote ? " estimada" : ""}
          <output aria-live="polite">
            {reward === null ? "—" : format(Number(reward) / 100)}
          </output>
        </label>
      </div>
      <p className="profit">
        Lucro antes da comissão ·{" "}
        {profit === null ? "—" : format(Number(profit) / 100)}
      </p>
    </>
  );
}
