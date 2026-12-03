import { Context, Effect } from "effect";
import { env as cfWorkersEnv } from "cloudflare:workers";

export type CloudflareEnv = Env & {
	BETTER_AUTH_SECRET: string;
	BETTER_AUTH_URL: string;
};

export class CloudflareEnvironment extends Context.Service<CloudflareEnvironment, CloudflareEnv>()(
	"app/CloudflareEnvironment",
) {}

/**
 * Résout l'environnement Cloudflare :
 * 1. Depuis `platform.env` s'il est présent (SSR/Worker en production ou preview)
 * 2. Depuis le module `cloudflare:workers` (émulé par Wrangler/Miniflare via `getPlatformProxy` en mode dev Vite)
 */
export function getCloudflareEnvironment(platformEnv?: Env | null): CloudflareEnv | null {
	const source = platformEnv ?? cfWorkersEnv;
	if (!source || Object.keys(source).length === 0) {
		return null;
	}
	validateCloudflareEnvironment(source);
	return source;
}

export function resolveCloudflareEnvironment(platformEnv?: Env | null) {
	return Effect.flatMap(
		Effect.try({
			try: () => getCloudflareEnvironment(platformEnv),
			catch: (cause) =>
				cause instanceof Error ? cause : new Error("Cloudflare configuration error", { cause }),
		}),
		(env) =>
			env ? Effect.succeed(env) : Effect.fail(new Error("Cloudflare environment is unavailable")),
	);
}

function validateCloudflareEnvironment(source: Env): asserts source is CloudflareEnv {
	if (!source.DATABASE) {
		throw new Error("Missing Cloudflare binding: DATABASE");
	}
	if (
		!("BETTER_AUTH_SECRET" in source) ||
		typeof source.BETTER_AUTH_SECRET !== "string" ||
		!source.BETTER_AUTH_SECRET.trim()
	) {
		throw new Error("Missing Cloudflare secret: BETTER_AUTH_SECRET");
	}
	if (
		!("BETTER_AUTH_URL" in source) ||
		typeof source.BETTER_AUTH_URL !== "string" ||
		!source.BETTER_AUTH_URL.trim()
	) {
		throw new Error("Missing Cloudflare configuration: BETTER_AUTH_URL");
	}
}

export function runWithCloudflareEnv<A, E>(
	env: CloudflareEnv,
	program: Effect.Effect<A, E, CloudflareEnvironment>,
): Promise<A> {
	return Effect.runPromise(Effect.provideService(program, CloudflareEnvironment, env));
}
