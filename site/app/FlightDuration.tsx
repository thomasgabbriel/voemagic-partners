import { useState } from "react";

const limit = 23 * 60 + 49;

export function parseDuration(text: string) {
  const clean = text.trim();
  if (!clean) return null;
  const parts =
    /^(\d{1,3})(?:\s*:\s*([0-5]\d)|\s*h(?:\s*([0-5]?\d)\s*(?:min)?)?)?$/i.exec(
      clean,
    );
  if (!parts) return NaN;
  return Number(parts[1]) * 60 + Number(parts[2] ?? parts[3] ?? 0) || NaN;
}

function duration(minutes: number, separator: string) {
  return (
    Math.floor(minutes / 60) + separator + String(minutes % 60).padStart(2, "0")
  );
}

export function FlightDuration({ minutes }: { minutes?: number | null }) {
  if (!minutes) return null;
  return (
    <div
      className={
        minutes > limit ? "flightDuration longFlight" : "flightDuration"
      }
    >
      Tempo de voo · {duration(minutes, "h")}min
    </div>
  );
}

export function FlightDurationField({ minutes }: { minutes: number | null }) {
  const [value, setValue] = useState(minutes ? duration(minutes, ":") : "");
  const total = parseDuration(value);
  return (
    <label>
      Tempo de voo
      <input
        name="flight_duration"
        placeholder="Ex. 25:30"
        value={value}
        className={total && total > limit ? "longFlight" : undefined}
        onChange={(e) => {
          const text = e.currentTarget.value;
          e.currentTarget.setCustomValidity(
            Number.isNaN(parseDuration(text))
              ? "Informe uma duração maior que zero em horas e minutos, como 25:30."
              : "",
          );
          setValue(text);
        }}
      />
      <small>
        Opcional. Use horas e minutos, por exemplo 25:30 para 25h30min.
      </small>
    </label>
  );
}
