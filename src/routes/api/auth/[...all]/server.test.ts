import { expect, it, vi } from "vitest";
import { Effect } from "effect";
import { GET } from "./+server";
import { handleAuthRequest } from "#lib/server/auth";

vi.mock("#lib/server/auth", () => ({ handleAuthRequest: vi.fn() }));

it("signale une configuration incomplète sans exposer de détails", async () => {
	vi.spyOn(console, "error").mockImplementation(() => {});
	// The handler only reads the event fields supplied by this test.
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	const response = await GET({
		request: new Request("https://example.com"),
		platform: {
			env: {
				DATABASE: {},
				BETTER_AUTH_SECRET: "",
				BETTER_AUTH_URL: "https://example.com",
			},
		},
	} as never);
	expect(response.status).toBe(503);
	expect(await response.text()).not.toContain("BETTER_AUTH_SECRET");
});

it("renvoie une erreur générique si Better Auth échoue", async () => {
	vi.mocked(handleAuthRequest).mockReturnValue(Effect.fail(new Error("private detail")));
	vi.spyOn(console, "error").mockImplementation(() => {});
	// The handler only reads the event fields supplied by this test.
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	const response = await GET({
		request: new Request("https://example.com"),
		platform: {
			env: {
				DATABASE: {},
				BETTER_AUTH_SECRET: "secret",
				BETTER_AUTH_URL: "https://example.com",
			},
		},
	} as never);
	expect(response.status).toBe(500);
	expect(await response.text()).not.toContain("private detail");
});

it("transmet la réponse de Better Auth", async () => {
	vi.mocked(handleAuthRequest).mockReturnValue(
		Effect.succeed(new Response("created", { status: 201 })),
	);
	// The handler only reads the event fields supplied by this test.
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	const response = await GET({
		request: new Request("https://example.com"),
		platform: {
			env: { DATABASE: {}, BETTER_AUTH_SECRET: "secret", BETTER_AUTH_URL: "https://example.com" },
		},
	} as never);
	expect(response.status).toBe(201);
	expect(await response.text()).toBe("created");
});
