import { messagingProxy } from "../../../../../../shared/messaging-proxy";
const handler = messagingProxy("clingo-session",process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000");
export { handler as GET, handler as POST, handler as PUT };
