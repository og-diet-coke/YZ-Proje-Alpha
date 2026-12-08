/** "sonra" parametresi yalnızca site içi bir yol olabilir (açık yönlendirme açığını önler). */
export function guvenliYol(ham: unknown, varsayilan = "/panel"): string {
  if (typeof ham !== "string") return varsayilan;
  if (!ham.startsWith("/") || ham.startsWith("//") || ham.startsWith("/\\")) return varsayilan;
  if (/[\r\n]/.test(ham)) return varsayilan;
  return ham;
}
