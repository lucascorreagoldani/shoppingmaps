import { FastifyAppBuilder } from "./app.js";
import { EnvConfig } from "./config/EnvConfig.js";

async function bootstrap(): Promise<void> {
  const env = new EnvConfig();
  const builder = new FastifyAppBuilder({ env });
  const { app, database, cache, initializeDatabase } = await builder.build();

  if (env.values.AUTO_MIGRATE) {
    const seeded = await initializeDatabase();
    app.log.info(
      { seededMalls: seeded },
      "PostgreSQL do ShoppingMaps inicializado e catalogo sincronizado."
    );
  }

  const shutdown = async (signal: string) => {
    app.log.info(`Recebido ${signal}, encerrando shoppingmaps-api...`);
    await app.close();
    await Promise.allSettled([database.close(), cache.close()]);
    process.exit(0);
  };

  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));

  await app.listen({
    host: env.values.HOST,
    port: env.values.PORT,
  });
}

bootstrap().catch((error) => {
  console.error("Falha fatal ao inicializar shoppingmaps-api:", error);
  process.exit(1);
});
