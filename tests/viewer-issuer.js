import { localIssuer } from "../packages/pivotkit-server/test/auth/local-issuer.js";
import { restServer } from "../packages/pivotkit-server/test/helpers.js";

/** The spec can close the viewer and its issuer only once both have started and sign-in is ready. */
export async function withViewerIssuer(start, ready, issuer = localIssuer) {
    // The browser follows a redirect to this listener too (#1873). The issuer has no /healthz,
    // but even its 404 tells restServer that fetch accepts the port.
    const provider = await restServer({}, { listen: issuer });
    let server;
    async function close() {
        try {
            await server?.close();
        } finally {
            await provider.close();
        }
    }
    try {
        server = await start(provider);
        await ready(server);
        return { server, provider, close };
    } catch (error) {
        await close();
        throw error;
    }
}
