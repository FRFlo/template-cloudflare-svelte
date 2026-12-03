import type { RequestHandler } from "./$types";
import { Effect } from "effect";
import { handleAuthRequest } from "#lib/server/auth";
import { resolveCloudflareEnvironment, runWithCloudflareEnv } from "#lib/server/effect";

const handle: RequestHandler = async ({ request, platform }) => {
	const cloudflareEnv = await Effect.runPromise(
		Effect.catch(resolveCloudflareEnvironment(platform?.env), (error) => {
			console.error("Cloudflare configuration error:", error);
			return Effect.succeed(null);
		}),
	);

	if (!cloudflareEnv) {
		return new Response("Authentication service unavailable", { status: 503 });
	}

	const program = Effect.catch(handleAuthRequest(request), (error) => {
		console.error(error);
		return Effect.succeed(new Response("Internal Server Error", { status: 500 }));
	});

	return runWithCloudflareEnv(cloudflareEnv, program);
};

export const GET = handle;
export const POST = handle;
