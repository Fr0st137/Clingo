import "reflect-metadata";
import { MessageSockets } from "./messaging/message-sockets";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  const { json } = require("express");
  app.use("/dashboard/reviews", json({ limit: "9mb" }));
  app.use("/dashboard/orders", json({ limit: "3mb" }));
  app.use(/^\/provider\/projects\/manual\/[a-f0-9-]{36}\/notes$/, json({ limit: "3mb" }));
  app.use("/provider/projects", json({ limit: "512kb" }));
  app.use("/provider/multi-orders", json({ limit: "3mb" }));
  app.use(/^\/provider\/services\/[a-f0-9-]{36}$/, json({ limit: "3mb" }));
  app.use(json({ limit: "16kb" }));
  app.use((_request: unknown, response: { setHeader: (key: string, value: string) => void }, next: () => void) => {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    next();
  });
  const webOrigins = (process.env.WEB_ORIGIN ?? "http://localhost:3000").split(",").map(origin => origin.trim()).filter(Boolean);
  // The local launcher can put the preview beside an existing development tab.
  // Deployed environments continue to use only their explicitly configured origins.
  if (process.env.NODE_ENV !== "production" && webOrigins.includes("http://localhost:3000")) {
    webOrigins.push("http://localhost:3001", "http://localhost:3002");
  }
  app.enableCors({
    origin: webOrigins,
    credentials: true
  });
  app.get(MessageSockets).attach(app.getHttpServer(), webOrigins);
  app.enableShutdownHooks();
  await app.listen(process.env.PORT ? Number(process.env.PORT) : 4000);
}

void bootstrap();
