"use strict";
require("dotenv").config({ quiet: true });
const fs = require("node:fs");
const path = require("node:path");
const { WhatsAppClient } = require("./core/whatsapp-client");
const { Store } = require("./database/store");
const { applyRestore, queueRestore } = require("./database/recovery");
const { runMigrations, checkIntegrity } = require("./database/migrations");
const { acquire: acquireLock } = require("./core/instance-lock");
const { buildRegistry } = require("./core/build-registry");
const { createRouter, phoneId } = require("./core/router");
const { createConversation } = require("./core/conversation");
const { createModeration } = require("./core/moderation");
const { createConnection } = require("./core/connection");
const { drain } = require("./core/drain");
const { createInFlight } = require("./core/in-flight");
const { createLogger } = require("./core/logger");
const { createGroupNotifications } = require("./core/group-notifications");
const { asset } = require("./systems/media");
const { startDelivery } = require("./systems/reminders");
const groupMessages = require("./systems/group-messages");
const { startSettlement } = require("./systems/market");

async function main() {
  process.umask(0o077);
  const root = path.resolve(process.env.DATA_DIR || "./data");
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  // Uma só instância por pasta de dados: duas sobre a mesma sessão do WhatsApp
  // ou o mesmo banco podem corromper ambos.
  const lock = acquireLock(root);
  process.on("exit", () => lock.release());
  const auth = path.join(root, "whatsapp-session"),
    database = path.join(root, "quanxi.sqlite");
  fs.mkdirSync(auth, { recursive: true, mode: 0o700 });
  const backupDir = path.join(root, "backups"),
    logger = createLogger(root);
  if (await applyRestore(root, database)) logger.info("⚔️ Backup restaurado.");
  const store = new Store(database);
  // Nada é apagado: se o arquivo estiver danificado, o bot não sobe e aponta
  // os backups. As migrações fazem backup antes de alterar o banco.
  const integrity = checkIntegrity(store);
  if (!integrity.ok)
    throw new Error(
      `Banco de dados com problemas (${integrity.detail}). Nada foi apagado; restaure um backup de ${backupDir}.`,
    );
  await runMigrations(store, { backupDir, logger });
  const registry = buildRegistry();
  const ownerDigits = (process.env.OWNER_NUMBER || "13433371658").replace(
    /\D/g,
    "",
  );
  const botDigits = (process.env.BOT_NUMBER || "").replace(/\D/g, "");
  if (!/^[1-9]\d{7,14}$/.test(ownerDigits))
    throw new Error("OWNER_NUMBER inválido.");
  if (
    botDigits &&
    (!/^[1-9]\d{7,14}$/.test(botDigits) ||
      (botDigits.startsWith("1") && botDigits.length !== 11))
  )
    throw new Error("BOT_NUMBER inválido; para Canadá, use 1 + 10 dígitos.");
  const ownerId = `${ownerDigits}@c.us`;
  let stopDelivery,
    stopPromise,
    deliveryShutdown = Promise.resolve();
  const processing = createInFlight();
  const connection = createConnection({
    // Espera entre reconexões: 10 s na primeira falha, dobrando até 5 min.
    maxDelay: 300000,
    makeClient(signal) {
      return new WhatsAppClient({ authPath: auth, phone: botDigits, signal });
    },
    onError(error) {
      logger.error(
        "⚠️ Conexão: " +
          (error instanceof Error ? error.message : String(error)),
      );
    },
    configure(client, active) {
      let installed = false;
      const clearDelivery = () => {
        if (stopDelivery?.client !== client) return deliveryShutdown;
        const { stop } = stopDelivery;
        stopDelivery = undefined;
        deliveryShutdown = deliveryShutdown.then(() => stop());
        return deliveryShutdown;
      };
      client.on("disconnected", () => clearDelivery()?.catch(() => {}));
      client.on("fatal", (reason) => {
        if (!active()) return;
        logger.error(reason);
        setImmediate(() => {
          if (active()) void stop(1);
        });
      });
      client.on("pairing", (code) => {
        if (active()) console.log("⚔️ Código de pareamento: " + code);
      });
      client.on("ready", async () => {
        if (installed || !active()) return;
        installed = true;
        try {
          const raw = client.info?.wid?._serialized;
          const botId = await phoneId(client, raw, {
            timeoutMs: 10000,
            isActive: active,
          });
          if (!botId)
            throw new Error(
              "Não foi possível verificar a identidade da conta.",
            );
          if (!active()) return;
          if (botDigits && botId !== botDigits + "@c.us")
            throw new Error("A sessão não corresponde a BOT_NUMBER.");
          store.protect(botId);
          store.protect(raw);
          if (client.info?.lid) store.protect(client.info.lid);
          await clearDelivery();
          if (!active()) return;
          const stopReminders = startDelivery(store, client, logger, {
            ownerId,
            isActive: active,
            onStall: () => connection.restart(),
          });
          const stopGroupMessages = groupMessages.start(store, client, logger, {
            isActive: active,
            onStall: () => connection.restart(),
          });
          stopDelivery = {
            client,
            stop: async () => {
              await Promise.all([stopReminders(), stopGroupMessages()]);
            },
          };
          const route = createRouter({
            client,
            store,
            registry,
            ownerId,
            botId,
            botRawId: raw,
            backupDir,
            lifecycle,
            logger,
            isActive: active,
          });
          const talk = createConversation({
            client,
            store,
            registry,
            ownerId,
            botId,
            botRawId: raw,
            logger,
            isActive: active,
          });
          const moderate = createModeration({
            client,
            store,
            ownerId,
            botId,
            isActive: active,
          });
          client.on("message", (m) =>
            processing
              .run(async () => {
                if (!active() || (await moderate(m))) return;
                // Comandos sem prefixo e conversa com a Quanxi passam antes do roteador.
                if (!(await talk(m))) await route(m);
              })
              .catch((e) =>
                logger.error("Falha ao processar mensagem: " + e.name),
              ),
          );
          logger.info("⚔️ QUANXI BOT conectado.");
          if (!require("./systems/gemini").available())
            logger.info(
              "💬 GEMINI_API_KEY ausente no .env: a Quanxi não responderá quando chamada pelo nome.",
            );
          if (!require("./research/search").configured())
            logger.info(
              "🔎 Pesquisa na web desligada: defina SEARCH_PROVIDER (brave, tavily ou searxng) e a chave correspondente no .env.",
            );
        } catch (e) {
          console.error("⚠️ Identidade:", e.message);
          void stop(1);
        }
      });
      const notifyGroup = createGroupNotifications({
        client,
        store,
        asset,
        isActive: active,
      });
      for (const event of ["group_join", "group_leave"])
        client.on(event, (notification) => {
          void notifyGroup(event, notification).catch((e) =>
            logger.error("Aviso de grupo: " + e.name),
          );
        });
    },
  });
  const lifecycle = {
    restart: () => connection.restart(),
    shutdown: () => setTimeout(() => void stop(0), 2000),
    async restore(file) {
      queueRestore(root, file);
      this.shutdown();
    },
  };
  const stopMarket = startSettlement(store, logger);
  const backupTimer = setInterval(
    () =>
      store
        .backup(
          path.join(
            backupDir,
            `quanxi-${new Date().toISOString().slice(0, 10)}.sqlite`,
          ),
        )
        .catch((e) => logger.error("Backup: " + e.name)),
    86400000,
  );
  backupTimer.unref();
  function stop(code) {
    return (stopPromise ??= (async () => {
      clearInterval(backupTimer);
      stopMarket();
      const messages = processing.stop();
      const delivery = stopDelivery?.stop();
      await connection.stop();
      await delivery;
      await deliveryShutdown;
      const backups = store.stopBackups();
      const pendingStoreUsers = Promise.all([messages, backups]);
      const result = await drain(pendingStoreUsers, 5000);
      if (!result.settled) {
        logger.error("Operações ainda ativas; fechamento do banco foi adiado.");
        void pendingStoreUsers
          .then(() => store.close())
          .catch((e) => logger.error("Fechamento do banco: " + e.name));
      } else store.close();
      lock.release();
      process.exitCode = result.settled ? code : 1;
    })());
  }
  for (const signal of ["SIGINT", "SIGTERM"])
    process.once(signal, () => void stop(0));
  process.on("unhandledRejection", (e) =>
    console.error("Erro assíncrono:", e?.name || typeof e),
  );
  process.on("uncaughtException", (e) => {
    console.error("Erro fatal:", e.name);
    void stop(1);
  });
  connection.start();
}
main().catch((error) => {
  console.error("⚠️ Falha ao iniciar:", error.message);
  process.exitCode = 1;
});
