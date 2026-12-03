import { beforeEach, expect, it, vi } from "vitest";
import { Effect } from "effect";
import { handleAuth } from "./hooks.server";
import { getSession } from "#lib/server/auth";

vi.mock("#lib/server/auth", () => ({ getSession: vi.fn() }));
vi.mock("#lib/paraglide/server", () => ({
	paraglideMiddleware: (
		request: Request,
		next: (args: { request: Request; locale: string }) => Response,
	) => next({ request, locale: "fr-fr" }),
}));

beforeEach(() => vi.restoreAllMocks());

it("signale une panne de session au lieu de présenter une session anonyme", async () => {
	vi.mocked(getSession).mockReturnValue(Effect.fail(new Error("database unavailable")));
	vi.spyOn(console, "error").mockImplementation(() => {});
	const resolve = vi.fn(() => Promise.resolve(new Response("ok")));
	// The handler only reads the event fields supplied by this test.
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	const response = await handleAuth({
		event: {
			request: new Request("https://example.com"),
			platform: {
				env: {
					DATABASE: {},
					BETTER_AUTH_SECRET: "secret",
					BETTER_AUTH_URL: "https://example.com",
				},
			},
			locals: {},
		},
		resolve,
	} as never);
	expect(response.status).toBe(503);
	expect(resolve).not.toHaveBeenCalled();
});

it("continue normalement lorsqu'aucune session n'existe", async () => {
	vi.mocked(getSession).mockReturnValue(Effect.succeed(null));
	const locals = { session: null, user: null };
	const resolve = vi.fn(() => Promise.resolve(new Response("ok")));
	// The handler only reads the event fields supplied by this test.
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	const response = await handleAuth({
		event: {
			request: new Request("https://example.com"),
			platform: {
				env: {
					DATABASE: {},
					BETTER_AUTH_SECRET: "secret",
					BETTER_AUTH_URL: "https://example.com",
				},
			},
			locals,
		},
		resolve,
	} as never);
	expect(response.status).toBe(200);
	expect(locals).toEqual({ session: null, user: null });
});
