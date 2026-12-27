// Second check on every API route, behind proxy.ts.
import { deniedResponse, gateRequest } from "./gate.ts";

export function guarded<A extends unknown[]>(handler: (request: Request, ...rest: A) => Response | Promise<Response>) {
  return async (request: Request, ...rest: A): Promise<Response> => {
    const result = gateRequest(request, process.env);
    if (result !== "allow") return deniedResponse(result, request.url);
    return handler(request, ...rest);
  };
}
