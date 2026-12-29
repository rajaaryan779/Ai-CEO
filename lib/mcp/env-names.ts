// Hosted, a server entry may only name MCP_ settings, so it can't send another secret
// out. A development copy keeps the names people already saved.
export const isMcpEnvName = (name: unknown): boolean =>
  typeof name === "string" &&
  (process.env.NODE_ENV === "development" ? /^[A-Z][A-Z0-9_]{0,63}$/ : /^MCP_[A-Z0-9_]{1,60}$/).test(name);
