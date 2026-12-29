export const isMcpEnvName = (name: unknown): boolean => typeof name === "string" && /^MCP_[A-Z0-9_]{1,60}$/.test(name);
