import {
  type Attributes,
  type Context,
  context,
  createContextKey,
  type Span,
  SpanStatusCode,
  trace,
} from "@opentelemetry/api";
import { errorFields } from "../utils/error.utils";

type Scope = {
  span: Span;
  parent: Scope | undefined;
  tagged: Set<string>;
  seen: Set<string>;
};

const SCOPE = createContextKey("telemetry.scope");
const FIELDS = createContextKey("log.fields");

export const logFields = (ctx = context.active()) => (ctx.getValue(FIELDS) ?? {}) as Record<string, unknown>;

export function withLogFields<T>(fields: Record<string, unknown>, work: () => T): T {
  return context.with(context.active().setValue(FIELDS, { ...logFields(), ...fields }), work);
}
const scopeOf = (ctx: Context) => ctx.getValue(SCOPE) as Scope | undefined;
const asAttribute = (ids: Set<string>) => (ids.size > 1 ? [...ids] : [...ids][0]);

export function inheritedConversation(ctx: Context) {
  for (let scope = scopeOf(ctx); scope; scope = scope.parent) {
    if (scope.tagged.size > 0) return asAttribute(scope.tagged);
  }
  return undefined;
}

export function conversationOf(ctx: Context) {
  const scope = scopeOf(ctx);
  return inheritedConversation(ctx) ?? (scope && asAttribute(scope.seen));
}

export function tagConversation(id: string) {
  const current = scopeOf(context.active());
  current?.tagged.add(id);
  for (let scope = current; scope; scope = scope.parent) {
    scope.seen.add(id);
    scope.span.setAttribute("conversationId", asAttribute(scope.seen)!);
  }
}

export function inSpan<T>(name: string, work: () => Promise<T>, attributes?: Attributes): Promise<T> {
  const parent = scopeOf(context.active());
  return trace.getTracer("app").startActiveSpan(name, { attributes }, async (span) => {
    const scope: Scope = { span, parent, tagged: new Set(), seen: new Set() };
    try {
      return await context.with(context.active().setValue(SCOPE, scope), work);
    } catch (error) {
      span.setStatus({ code: SpanStatusCode.ERROR, message: errorFields(error).errorMessage });
      throw error;
    } finally {
      span.end();
    }
  });
}

// A query outside a span belongs to no request or job, for example the claim that the worker runs every second.
export function traceRepository<T extends object>(repository: T): T {
  return new Proxy(repository, {
    get(target, property) {
      const member = Reflect.get(target, property);
      if (typeof member !== "function") return member;
      const operation = `${target.constructor.name}.${String(property)}`;

      return (...args: unknown[]) => {
        const query = async () => await member.apply(target, args);
        if (!trace.getActiveSpan()) return query();
        return inSpan(`db ${operation}`, query, { "db.system": "postgresql", "db.operation.name": operation });
      };
    },
  });
}
