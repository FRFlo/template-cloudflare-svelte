import { beforeEach, expect, it, vi } from "vitest";
import { Effect, Exit } from "effect";
import { getSession, handleAuthRequest } from "./auth";
import { CloudflareEnvironment } from "./effect";
import type { CloudflareEnv } from "./effect";

const mocks = vi.hoisted(() => ({
	create: vi.fn(),
	handler: vi.fn(),
	getSession: vi.fn(),
}));
vi.mock("better-auth", () => ({ betterAuth: mocks.create }));
vi.mock("better-auth-cloudflare", () => ({ withCloudflare: () => ({}) }));

const environment: CloudflareEnv = {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	DATABASE: {} as D1Database,
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	ASSETS: {} as Fetcher,
	BETTER_AUTH_SECRET: "test-secret",
	BETTER_AUTH_URL: "https://example.com",
};
const request = new Request("https://example.com");

beforeEach(() => {
	vi.resetAllMocks();
	mocks.create.mockReturnValue({ handler: mocks.handler, api: { getSession: mocks.getSession } });
});

it("place une erreur de création Better Auth dans le canal d'erreur Effect", async () => {
	const cause = new Error("configuration error");
	mocks.create.mockImplementation(() => {
		throw cause;
	});
	const result = await Effect.runPromiseExit(
		Effect.provideService(getSession(request), CloudflareEnvironment, environment),
	);
	expect(Exit.isFailure(result)).toBe(true);
	const error = await Effect.runPromise(
		Effect.flip(Effect.provideService(getSession(request), CloudflareEnvironment, environment)),
	);
	expect(error.message).toBe("Failed to retrieve Better Auth session");
	expect(error.cause).toBe(cause);
});

it("conserve la cause d'un rejet du gestionnaire Better Auth", async () => {
	const cause = new Error("handler failed");
	mocks.handler.mockRejectedValue(cause);
	const error = await Effect.runPromise(
		Effect.flip(
			Effect.provideService(handleAuthRequest(request), CloudflareEnvironment, environment),
		),
	);
	expect(error.message).toBe("Better Auth request failed");
	expect(error.cause).toBe(cause);
});

it("conserve la cause d'un rejet de lecture de session", async () => {
	const cause = new Error("database failed");
	mocks.getSession.mockRejectedValue(cause);
	const error = await Effect.runPromise(
		Effect.flip(Effect.provideService(getSession(request), CloudflareEnvironment, environment)),
	);
	expect(error.message).toBe("Failed to retrieve Better Auth session");
	expect(error.cause).toBe(cause);
});
