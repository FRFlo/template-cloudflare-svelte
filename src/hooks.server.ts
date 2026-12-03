import type { Handle } from "@sveltejs/kit/hooks";
import { sequence } from "@sveltejs/kit/hooks";
import { getTextDirection } from "#lib/paraglide/runtime";
import { paraglideMiddleware } from "#lib/paraglide/server";
import { getSession } from "#lib/server/auth";
import { resolveCloudflareEnvironment, runWithCloudflareEnv } from "#lib/server/effect";
import { Effect } from "effect";

const handleParaglide: Handle = ({ event, resolve }) =>
	paraglideMiddleware(event.request, ({ request, locale }) => {
		return resolve(
			{ ...event, request },
			{
				transformPageChunk: ({ html }) =>
					html
						.replace("%paraglide.lang%", locale)
						.replace("%paraglide.dir%", getTextDirection(locale)),
			},
		);
	});

export const handleAuth: Handle = async ({ event, resolve }) => {
	const cloudflareEnv = await Effect.runPromise(
		Effect.catch(resolveCloudflareEnvironment(event.platform?.env), (error) => {
			console.error("Cloudflare configuration error:", error);
			return Effect.succeed(null);
		}),
	);

	if (!cloudflareEnv) {
		return new Response("Authentication service unavailable", { status: 503 });
	}

	const sessionProgram = Effect.catch(
		Effect.map(getSession(event.request), (session) => ({ session })),
		(error) => {
			console.error("Session lookup error:", error);
			return Effect.succeed({ error: true as const });
		},
	);

	const sessionData = await runWithCloudflareEnv(cloudflareEnv, sessionProgram);
	if ("error" in sessionData) {
		return new Response("Authentication service unavailable", { status: 503 });
	}

	event.locals.session = sessionData.session?.session ?? null;
	event.locals.user = sessionData.session?.user ?? null;

	return resolve(event);
};

export const handle: Handle = sequence(handleParaglide, handleAuth);
