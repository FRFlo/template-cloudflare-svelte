import { expect, it } from "vitest";
import { Effect } from "effect";
import {
	CloudflareEnvironment,
	getCloudflareEnvironment,
	resolveCloudflareEnvironment,
	runWithCloudflareEnv,
} from "./effect";
import type { CloudflareEnv } from "./effect";

function createEnvironment(url: string): CloudflareEnv {
	return {
		// These bindings are not used by the request-context test.
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion
		DATABASE: {} as D1Database,
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion
		ASSETS: {} as Fetcher,
		BETTER_AUTH_SECRET: "unit-test-secret",
		BETTER_AUTH_URL: url,
	};
}

it("fournit l’environnement Cloudflare pour la requête courante", async () => {
	const readUrl = Effect.gen(function* () {
		const environment = yield* CloudflareEnvironment;
		return environment.BETTER_AUTH_URL;
	});

	await expect(
		runWithCloudflareEnv(createEnvironment("https://alpha.example"), readUrl),
	).resolves.toBe("https://alpha.example");
	await expect(
		runWithCloudflareEnv(createEnvironment("https://beta.example"), readUrl),
	).resolves.toBe("https://beta.example");
});

it("signale une configuration Cloudflare incomplète", () => {
	const environment = createEnvironment("https://example.com");
	environment.BETTER_AUTH_SECRET = "";
	expect(() => getCloudflareEnvironment(environment)).toThrow("BETTER_AUTH_SECRET");
});

it("isole les environnements de requêtes simultanées", async () => {
	let release!: () => void;
	const gate = new Promise<void>((resolve) => {
		release = resolve;
	});
	let arrived = 0;
	let bothArrived!: () => void;
	const ready = new Promise<void>((resolve) => {
		bothArrived = resolve;
	});
	const readUrl = Effect.gen(function* () {
		const environment = yield* CloudflareEnvironment;
		arrived += 1;
		if (arrived === 2) {
			bothArrived();
		}
		yield* Effect.promise(() => gate);
		return environment.BETTER_AUTH_URL;
	});
	const results = Promise.all([
		runWithCloudflareEnv(createEnvironment("https://alpha.example"), readUrl),
		runWithCloudflareEnv(createEnvironment("https://beta.example"), readUrl),
	]);
	await ready;
	release();
	await expect(results).resolves.toEqual(["https://alpha.example", "https://beta.example"]);
});

it("signale le binding de base de données absent", () => {
	const environment = createEnvironment("https://example.com");
	Reflect.deleteProperty(environment, "DATABASE");
	expect(() => getCloudflareEnvironment(environment)).toThrow("DATABASE");
});

it("signale le secret absent", () => {
	const environment = createEnvironment("https://example.com");
	Reflect.deleteProperty(environment, "BETTER_AUTH_SECRET");
	expect(() => getCloudflareEnvironment(environment)).toThrow("BETTER_AUTH_SECRET");
});

it("rejette une URL de configuration vide", () => {
	expect(() => getCloudflareEnvironment(createEnvironment(" "))).toThrow("BETTER_AUTH_URL");
});

it("préserve les bindings de l'environnement Cloudflare fourni", () => {
	const environment = createEnvironment("https://example.com");
	Object.defineProperty(environment, "ASSETS", { enumerable: false });
	expect(getCloudflareEnvironment(environment)?.ASSETS).toBe(environment.ASSETS);
});

it("expose les erreurs de configuration dans le canal d'erreur Effect", async () => {
	const environment = createEnvironment("https://example.com");
	environment.BETTER_AUTH_SECRET = "";
	const error = await Effect.runPromise(Effect.flip(resolveCloudflareEnvironment(environment)));
	expect(error.message).toContain("BETTER_AUTH_SECRET");
});
