// A data e a hora de entrada continuam em Brasília. Madri é apenas uma leitura do mesmo instante.
const madrid = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "Europe/Madrid",
  dateStyle: "short",
  timeStyle: "short",
  hourCycle: "h23",
});
export function spain(instant: string | number) {
  const date = new Date(instant);
  return Number.isFinite(date.getTime())
    ? madrid.format(date).replace(",", " ·")
    : "—";
}
export const fromBrasilia = (date: string, time: string) =>
  Date.parse(date + "T" + time.slice(0, 5) + ":00-03:00");
