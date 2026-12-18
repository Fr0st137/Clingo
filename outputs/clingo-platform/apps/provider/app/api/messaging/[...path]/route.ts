import { messagingProxy } from "../../../../../../shared/messaging-proxy";
const handler = messagingProxy("clingo-provider-session",process.env.API_URL ?? "http://localhost:4000");
export { handler as GET, handler as POST, handler as PUT };
