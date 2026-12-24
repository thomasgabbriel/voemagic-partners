import { createContext, useContext, useEffect, useState } from "react";

type Quote = { rate: number; date: string; manual: boolean };
const real = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});
const euro = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "EUR",
});
const dateLabel = (iso: string) => iso.split("-").reverse().join("/");
const validRate = (n: number) => Number.isFinite(n) && n >= 0.01 && n <= 1000;
const rateLabel = (n: number) =>
  n.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 6,
  });

export function moneyFor(quote?: Quote) {
  const convert = (n: number) => (quote ? n / quote.rate : n);
  const format = (n: number) =>
    quote ? euro.format(convert(n)) : real.format(n);
  return {
    format,
    inEuros: !!quote,
    payment: (n: number) =>
      quote ? real.format(n) + " (≈ " + format(n) + ")" : real.format(n),
    csvAmount: (n: number | string | null | undefined) =>
      quote && n != null && n !== "" ? convert(Number(n)).toFixed(2) : n,
  };
}
export const Currency = createContext(moneyFor());
export const useMoney = () => useContext(Currency);

export function useCurrencyChoice(uid: string) {
  const key = "voemagic:currency:" + uid;
  const [wanted, choose] = useState(false);
  const [quote, setQuote] = useState<Quote>();
  const [failed, fail] = useState(false);
  const [retry, refresh] = useState(0);
  const [input, edit] = useState("");
  const [manual, setManual] = useState(false);
  const rate = Number(input.trim().replace(",", "."));
  const valid = /^\d{1,4}([.,]\d{1,6})?$/.test(input.trim()) && validRate(rate);
  function save(value: string) {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* Preferência apenas nesta sessão. */
    }
  }
  useEffect(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved === "EUR") choose(true);
      else if (saved?.startsWith("manual:")) {
        const [, n, date] = saved.split(":");
        if (validRate(Number(n)) && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
          choose(true);
          setQuote({ rate: Number(n), date, manual: true });
        }
      }
    } catch {
      /* Armazenamento indisponível. */
    }
  }, [key]);
  useEffect(() => {
    if (!wanted || quote?.manual || manual) return;
    let active = true;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 7000);
    async function load() {
      const response = await fetch(
        "https://api.frankfurter.dev/v1/latest?base=EUR&symbols=BRL",
        {
          signal: ctrl.signal,
          credentials: "omit",
          referrerPolicy: "no-referrer",
          cache: "no-store",
        },
      );
      if (!response.ok) throw Error();
      const data = await response.json();
      const age = Date.now() - Date.parse(data.date);
      if (
        data.base !== "EUR" ||
        !validRate(data.rates?.BRL) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(data.date) ||
        !(age >= 0 && age < 8 * 86400000)
      )
        throw Error();
      if (active) {
        setQuote({ rate: data.rates.BRL, date: data.date, manual: false });
        fail(false);
      }
    }
    load()
      .catch(() => {
        if (active) fail(true);
      })
      .finally(() => clearTimeout(timer));
    return () => {
      active = false;
      ctrl.abort();
      clearTimeout(timer);
    };
  }, [wanted, retry, quote?.manual, manual]);
  function select(eur: boolean) {
    choose(eur);
    fail(false);
    setManual(false);
    setQuote(undefined);
    edit("");
    save(eur ? "EUR" : "BRL");
  }
  const selector = (
    <select
      className="currencySelect"
      aria-label="Moeda de exibição"
      value={wanted ? "EUR" : "BRL"}
      onChange={(e) => select(e.target.value === "EUR")}
    >
      <option value="BRL">R$ · Real</option>
      <option value="EUR">€ · Euro</option>
    </select>
  );
  const info = wanted && (
    <div className="currencyInfo">
      <span role="status">
        {quote ? (
          <>
            1 € = R$ <b>{rateLabel(quote.rate)}</b> ·{" "}
            {quote.manual ? "Manual" : "BCE via Frankfurter"} ·{" "}
            {dateLabel(quote.date)}
          </>
        ) : failed ? (
          "Cotação indisponível. Valores ainda em reais."
        ) : (
          "Buscando cotação… Valores ainda em reais."
        )}
      </span>
      {quote && !manual && (
        <button
          onClick={() => {
            edit(String(quote.rate).replace(".", ","));
            setManual(true);
          }}
        >
          Editar cotação
        </button>
      )}
      {(manual || failed) && (
        <>
          <label>
            1 € em reais{" "}
            <input
              inputMode="decimal"
              placeholder="Ex. 6,20"
              value={input}
              onChange={(e) => edit(e.target.value)}
            />
          </label>
          <button
            disabled={!valid}
            onClick={() => {
              const date = new Date().toLocaleDateString("sv-SE", {
                timeZone: "America/Sao_Paulo",
              });
              setQuote({ rate, date, manual: true });
              setManual(false);
              fail(false);
              save("manual:" + rate + ":" + date);
            }}
          >
            Aplicar
          </button>
          {manual && <button onClick={() => setManual(false)}>Cancelar</button>}
        </>
      )}
      {!manual && (failed || quote) && (
        <button
          onClick={() => {
            select(true);
            refresh((n) => n + 1);
          }}
        >
          {quote?.manual ? "Usar automática" : "Atualizar cotação"}
        </button>
      )}
    </div>
  );
  return { selector, info, money: moneyFor(quote) };
}
