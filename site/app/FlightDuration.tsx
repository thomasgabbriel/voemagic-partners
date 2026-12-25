import { useState } from "react";

const limit = 23 * 60 + 49;

export function parseDuration(text: string) {
  if (!text) return null;
  const parts = /^(\d{2}|[1-9]\d{2})h([0-5]\d)min$/.exec(text);
  if (!parts) return NaN;
  return Number(parts[1]) * 60 + Number(parts[2]) || NaN;
}

function duration(minutes: number) {
  const hours = String(Math.floor(minutes / 60)).padStart(2, "0");
  return `${hours}h${String(minutes % 60).padStart(2, "0")}min`;
}

export function FlightDuration({ minutes }: { minutes?: number | null }) {
  if (!minutes) return null;
  return (
    <div
      className={
        minutes > limit ? "flightDuration longFlight" : "flightDuration"
      }
    >
      Tempo de voo · {duration(minutes)}
    </div>
  );
}

export function FlightDurationField({ minutes }: { minutes: number | null }) {
  const [value, setValue] = useState(minutes ? duration(minutes) : "");
  const total = parseDuration(value);
  return (
    <label>
      Tempo de voo
      <input
        name="flight_duration"
        placeholder="25h30min"
        autoCapitalize="none"
        spellCheck={false}
        value={value}
        className={total && total > limit ? "longFlight" : undefined}
        onChange={(e) => {
          const text = e.currentTarget.value;
          e.currentTarget.setCustomValidity(
            Number.isNaN(parseDuration(text))
              ? "Informe uma duração maior que zero em horas e minutos, como 25h30min."
              : "",
          );
          setValue(text);
        }}
      />
      <small>Opcional. Exemplo: 25h30min.</small>
    </label>
  );
}
