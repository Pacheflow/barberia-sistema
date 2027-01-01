import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  date,
  numeric,
  foreignKey,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

/**
 * Tiempo: todas las columnas son `timestamp without time zone` y el marco es
 * UTC. Drizzle lo respeta en ambas direcciones; `now()` de los `defaultNow()`
 * solo lo respeta porque la conexión fija `TimeZone: "UTC"`
 * (ver src/lib/db/index.ts). No cambies una columna a `timestamptz` de forma
 * aislada: al leerla Drizzle seguiría añadiéndole "+0000" salvo que también
 * lleve `{ withTimezone: true }`.
 */

/* ============================================================
 * Auth (Better Auth + plugin organization)
 * ============================================================ */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  activeOrganizationId: text("active_organization_id"),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const organization = pgTable("organization", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").unique(),
  logo: text("logo"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  metadata: text("metadata"),
});

export const member = pgTable("member", {
  id: text("id").primaryKey(),
  organizationId: text("organization_id")
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" }),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  /**
   * Parte 3 — owner | admin | recepcion | profesional (ver
   * `src/lib/auth/permisos.ts`). «member» queda solo como valor heredado:
   * la migración 0032 lo pasó a «recepcion» y el código lo lee igual.
   */
  role: text("role").notNull().default("recepcion"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  /** Parte 3 — contraseña temporal: hay que cambiarla antes de usar el sistema. */
  mustChangePassword: boolean("must_change_password").notNull().default(false),
  /** Parte 3 — «Quitar acceso»: la cuenta queda, pero no entra. */
  disabledAt: timestamp("disabled_at"),
});

export const invitation = pgTable("invitation", {
  id: text("id").primaryKey(),
  organizationId: text("organization_id")
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  role: text("role"),
  status: text("status").notNull().default("pending"),
  expiresAt: timestamp("expires_at").notNull(),
  inviterId: text("inviter_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

/* ============================================================
 * Dominio (toda tabla lleva organization_id NOT NULL + índice org-first)
 * ============================================================ */

export const contact = pgTable(
  "contact",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /**
     * Llave de resolución WhatsApp (003): teléfono normalizado (521→52) o
     * `bsuid:<id>` cuando Meta no manda wa_id. Estable de por vida.
     */
    /**
     * 014: canal por el que vive este contacto. Aditivo y con default: toda
     * fila existente sigue significando exactamente lo mismo.
     */
    channel: text("channel", { enum: ["whatsapp", "instagram", "messenger", "tiktok"] })
      .notNull()
      .default("whatsapp"),
    /**
     * Llave de resolucion. WhatsApp: telefono normalizado (521 a 52) o
     * `bsuid:<id>`. Instagram (014): `ig:<IGSID>`. Estable de por vida.
     * El nombre `wa_identity` se conserva porque es contrato publicado:
     * `/api/bot/context?waIdentity=...` lo recibe y lo devuelve, y hay
     * cerebros externos que dependen de el.
     */
    waIdentity: text("wa_identity").notNull(),
    /** Teléfono como ATRIBUTO opcional (003): falta en contactos BSUID. */
    phone: text("phone"),
    /** Business-Scoped User ID si se conoce (003). */
    waUserId: text("wa_user_id"),
    name: text("name").notNull(),
    /**
     * Quién puso este nombre.
     *
     * `perfil` = lo trajo WhatsApp y puede seguir actualizandose solo;
     * `manual` = lo escribio una persona en el CRM y NADIE lo pisa.
     *
     * Existe porque las dos cosas se necesitan a la vez: un contacto que
     * cambia su nombre de WhatsApp tiene que reflejarse (#51), y el operador
     * que renombro a alguien como "Juan - obra Polanco" no puede perder ese
     * trabajo con el siguiente mensaje.
     */
    nameSource: text("name_source", { enum: ["perfil", "manual"] })
      .notNull()
      .default("perfil"),
    notes: text("notes"),
    /**
     * Ficha de calificación que levanta un cerebro externo por
     * `PUT /api/bot/ficha`. Es un objeto libre a propósito: los datos que
     * importan de un lead los define cada negocio (una clínica querrá
     * "tratamiento", una constructora "metros"), y cablearlos como columnas
     * obligaría a migrar el CRM cada vez que alguien cambia su cuestionario.
     * Merge campo a campo; `null` explícito borra la clave.
     */
    ficha: jsonb("ficha").$type<Record<string, unknown>>(),
    /**
     * De dónde salió el prospecto. NULL = nadie la capturó, y entonces la API
     * la deduce. Así no hace falta backfill ni marcar en falso los contactos
     * que ya existían.
     */
    source: text("source", {
      enum: ["anuncio", "organico", "referido", "conocido", "otro"],
    }),
    /**
     * 027 — El agente no le responde a esta persona: clientes, miembros,
     * proveedores — gente a la que el dueño quiere atender él mismo.
     *
     * Vive en el CONTACTO y no solo en la conversación porque un contacto
     * importado todavía no tiene conversación (no se crean hilos vacíos), y
     * porque al eliminar una conversación (026) la siguiente nacería con el
     * agente encendido. La conversación lo hereda al crearse
     * (`getOrCreateConversation`); después manda el interruptor de la Bandeja.
     */
    aiPaused: boolean("ai_paused").notNull().default(false),
    archivedAt: timestamp("archived_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    // 014: el canal entra en la llave. Sin el, un IGSID que coincidiera con
    // un telefono normalizado mezclaria dos personas en silencio.
    uniqueIndex("contact_org_id_uq").on(t.organizationId,t.id),
    uniqueIndex("contact_org_channel_identity_uq").on(
      t.organizationId,
      t.channel,
      t.waIdentity
    ),
    index("contact_org_wa_user_id_idx").on(t.organizationId, t.waUserId),
    index("contact_org_name_idx").on(t.organizationId, t.name),
  ]
);

export const pipelineStage = pgTable(
  "pipeline_stage",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    position: integer("position").notNull(),
    /** open = etapa normal · won / lost = anclas no borrables */
    kind: text("kind", { enum: ["open", "won", "lost"] })
      .notNull()
      .default("open"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("stage_org_pos_idx").on(t.organizationId, t.position)]
);

export const lead = pgTable(
  "lead",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    contactId: text("contact_id")
      .notNull()
      .references(() => contact.id, { onDelete: "cascade" }),
    stageId: text("stage_id")
      .notNull()
      .references(() => pipelineStage.id),
    position: integer("position").notNull().default(0),
    /**
     * Monto de la negociación en CENTAVOS ENTEROS. NULL = nadie lo capturó, que
     * no es lo mismo que cero: un trato sin monto no vale $0, simplemente no se
     * sabe, y el tablero lo dice con palabras en vez de sumar un cero.
     */
    amountCents: integer("amount_cents"),
    /** Moneda del monto; la del negocio al capturarlo (Ajustes → Marca). */
    currency: text("currency"),
    /**
     * Prioridad de cierre. NULL = nadie la ha decidido, que NO es lo mismo que
     * "media": nada la escribe automáticamente, así que el dueño puede confiar
     * en que lo que ve es lo que él puso.
     */
    priority: text("priority", { enum: ["alta", "media", "baja"] }),
    priorityUpdatedAt: timestamp("priority_updated_at"),
    lastActivityAt: timestamp("last_activity_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("lead_contact_uq").on(t.contactId),
    index("lead_org_stage_idx").on(t.organizationId, t.stageId, t.position),
  ]
);

/**
 * Bitácora de movimientos de etapa: append-only. Nada se actualiza ni se borra;
 * corregir un dato es agregar un movimiento nuevo.
 *
 * Es el cimiento de todo lo histórico: sin ella el CRM solo sabe dónde está
 * cada lead HOY, y "¿cuánto cerré en julio?" no tiene respuesta.
 *
 * Regla dura: la ÚNICA puerta que escribe aquí —y que escribe `lead.stage_id`—
 * es `src/server/leads/stage-history.ts`. Un unit test de vigilancia falla si
 * aparece otra escritura, porque un camino que mueva el lead sin registrar el
 * evento no truena: solo hace que las gráficas mientan meses después.
 */
export const leadStageEvent = pgTable(
  "lead_stage_event",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    leadId: text("lead_id")
      .notNull()
      .references(() => lead.id, { onDelete: "cascade" }),
    /** Denormalizado a propósito: casi toda agregación cruza con el contacto,
     *  y el join extra se pagaría en cada consulta. */
    contactId: text("contact_id")
      .notNull()
      .references(() => contact.id, { onDelete: "cascade" }),
    /** NULL = el lead nació en `toStage` (evento de creación). */
    fromStageId: text("from_stage_id").references(() => pipelineStage.id, {
      onDelete: "set null",
    }),
    fromStageName: text("from_stage_name"),
    toStageId: text("to_stage_id").references(() => pipelineStage.id, {
      onDelete: "set null",
    }),
    /** Snapshots: sobreviven al renombre y al borrado de la etapa, para que
     *  reorganizar el tablero de hoy no reescriba el embudo del pasado. */
    toStageName: text("to_stage_name").notNull(),
    toStageKind: text("to_stage_kind", { enum: ["open", "won", "lost"] })
      .notNull()
      .default("open"),
    /** Cuándo PASÓ (no cuándo se registró). */
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
    /** NULL = no lo movió una persona (bot, sistema, migración). */
    actorUserId: text("actor_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    source: text("source", {
      enum: ["dueno", "bot", "sistema", "migracion"],
    })
      .notNull()
      .default("dueno"),
    /** true = fecha SEMBRADA en la migración, no observada. Cuenta para los
     *  totales pero jamás para promedios de tiempo. */
    approximate: boolean("approximate").notNull().default(false),
    lossReason: text("loss_reason", {
      enum: [
        "precio",
        "no_es_perfil",
        "sin_presupuesto",
        "eligio_otro",
        "nunca_contesto",
        "otro",
      ],
    }),
    lossNote: text("loss_note"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("lse_org_occurred_idx").on(t.organizationId, t.occurredAt),
    index("lse_lead_occurred_idx").on(t.leadId, t.occurredAt),
    index("lse_org_kind_occurred_idx").on(
      t.organizationId,
      t.toStageKind,
      t.occurredAt
    ),
    // Perder un trato sin motivo es imposible a nivel de BASE, no por
    // disciplina de cada ruta. La excepción es la siembra de la migración: no
    // puede inventar un motivo que nadie capturó.
    check(
      "lse_loss_reason_ck",
      sql`${t.toStageKind} <> 'lost' OR ${t.approximate} = true OR ${t.lossReason} IS NOT NULL`
    ),
  ]
);

export const conversation = pgTable(
  "conversation",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    contactId: text("contact_id")
      .notNull()
      .references(() => contact.id, { onDelete: "cascade" }),
    /** Conversación del Laboratorio: jamás toca la API de WhatsApp. */
    isTest: boolean("is_test").notNull().default(false),
    /**
     * 014: canal de la conversacion. Denormalizado del contacto a proposito:
     * el ruteo de salida y el filtro de la bandeja lo leen en cada mensaje.
     */
    channel: text("channel", { enum: ["whatsapp", "instagram", "messenger", "tiktok"] })
      .notNull()
      .default("whatsapp"),
    /**
     * 014: identificador del hilo en la plataforma de origen. Zernio entrega
     * un conversationId opaco ("no asumas su formato") que hace falta para
     * responder; WhatsApp no lo necesita y queda null.
     */
    channelThreadRef: text("channel_thread_ref"),
    aiEnabled: boolean("ai_enabled").notNull().default(true),
    handoffAt: timestamp("handoff_at"),
    handoffReason: text("handoff_reason", {
      // 008: manual_reply = el dueño respondió desde la app del teléfono.
      // hostilidad = el lead se puso agresivo y el agente se retiró.
      enum: [
        "cliente",
        "modelo",
        "error",
        "ventana",
        "hostilidad",
        "manual_reply",
        // 6B: alguien del equipo respondió desde el panel.
        "panel_reply",
      ],
    }),
    lastInboundAt: timestamp("last_inbound_at"),
    lastMessageAt: timestamp("last_message_at"),
    unreadCount: integer("unread_count").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("conversation_org_id_uq").on(t.organizationId,t.id),
    // Una conversación real por contacto; las de prueba no compiten.
    uniqueIndex("conversation_org_contact_real_uq")
      .on(t.organizationId, t.contactId)
      .where(sql`${t.isTest} = false`),
    index("conversation_org_last_idx").on(t.organizationId, t.lastMessageAt),
  ]
);

export const message = pgTable(
  "message",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversation.id, { onDelete: "cascade" }),
    /** ID de WhatsApp — UNIQUE (idempotencia). Nullable en salientes de prueba. */
    waMessageId: text("wa_message_id").unique(),
    direction: text("direction", { enum: ["in", "out"] }).notNull(),
    type: text("type").notNull().default("text"),
    text: text("text"),
    status: text("status", {
      enum: ["pending", "sent", "delivered", "read", "failed"],
    })
      .notNull()
      .default("pending"),
    error: text("error"),
    aiGenerated: boolean("ai_generated").notNull().default(false),
    /**
     * 008 — Origen del saliente: IA (bot), operador del CRM, manual desde la
     * app de WhatsApp Business del teléfono (echo), o plantilla. En entrantes
     * queda el default y la UI lo ignora.
     */
    origin: text("origin", {
      enum: ["ai", "operator", "manual", "template"],
    })
      .notNull()
      .default("operator"),
    /** 008 — Adjunto del mensaje (imagen, doc, ubicación…), si lo hay. */
    mediaAssetId: text("media_asset_id").references(() => mediaAsset.id, {
      onDelete: "set null",
    }),
    /**
     * 039 — `wamid` del mensaje al que responde (cita). Sin FK: el citado
     * puede no estar en el CRM; se resuelve al leer (`inbox/quotes.ts`).
     */
    interactivePayload: jsonb("interactive_payload"),
    replyToWaMessageId: text("reply_to_wa_message_id"),
    waTimestamp: timestamp("wa_timestamp"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("message_org_id_uq").on(t.organizationId,t.id),
    index("message_org_conv_idx").on(
      t.organizationId,
      t.conversationId,
      t.createdAt
    ),
  ]
);

/**
 * 008 — Adjuntos: archivo (imagen/video/audio/documento/sticker) copiado al
 * volumen local (`MEDIA_DIR`) o contenido estructurado (location/contacts) en
 * `payload`. Meta expira sus archivos (~30 días): el disco propio es la
 * fuente durable (constitución II: sin S3/R2).
 */
export const mediaAsset = pgTable(
  "media_asset",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    kind: text("kind", {
      enum: [
        "image",
        "video",
        "audio",
        "document",
        "sticker",
        "location",
        "contacts",
      ],
    }).notNull(),
    /** media id de Graph (entrantes/salientes subidos); NULL en location/contacts. */
    waMediaId: text("wa_media_id"),
    mimeType: text("mime_type"),
    fileName: text("file_name"),
    fileSize: integer("file_size"),
    caption: text("caption"),
    /** location {latitude, longitude, name?, address?} o contacts (subset). */
    payload: jsonb("payload"),
    /** Ruta relativa dentro de MEDIA_DIR; NULL si aún no descargado o no aplica. */
    storagePath: text("storage_path"),
    fetchStatus: text("fetch_status", {
      enum: ["available", "pending", "failed"],
    })
      .notNull()
      .default("pending"),
    fetchError: text("fetch_error"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("media_asset_org_idx").on(t.organizationId, t.createdAt),
    index("media_asset_wa_media_idx").on(t.waMediaId),
  ]
);

export const metaCredentials = pgTable(
  "meta_credentials",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    wabaId: text("waba_id").notNull(),
    phoneNumberId: text("phone_number_id").notNull(),
    displayPhoneNumber: text("display_phone_number"),
    verifiedName: text("verified_name"),
    tokenCipher: text("token_cipher").notNull(),
    tokenIv: text("token_iv").notNull(),
    tokenTag: text("token_tag").notNull(),
    status: text("status", { enum: ["connected", "reconnect_required"] })
      .notNull()
      .default("connected"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("meta_credentials_org_uq").on(t.organizationId),
    // El webhook enruta por phone_number_id: debe ser único en la instancia.
    uniqueIndex("meta_credentials_phone_uq").on(t.phoneNumberId),
  ]
);

/**
 * 014 - Credenciales del canal de Instagram. Tabla explicita (no un jsonb
 * generico) porque unas credenciales tienen forma fija y conocida: asi
 * conservan tipado e indices. El token se cifra con los mismos helpers que el
 * de WhatsApp; un segundo mecanismo de cifrado seria un segundo mecanismo que
 * auditar.
 */
export const instagramCredentials = pgTable(
  "instagram_credentials",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /** De donde vienen los mensajes: API unificada o app propia de Meta. */
    source: text("source", { enum: ["zernio", "meta"] }).notNull(),
    /** IG_ID del perfil profesional: por el enruta el webhook. */
    igUserId: text("ig_user_id").notNull(),
    /** Zernio: accountId de la cuenta conectada. Meta directo: null. */
    accountRef: text("account_ref"),
    username: text("username"),
    tokenCipher: text("token_cipher").notNull(),
    tokenIv: text("token_iv").notNull(),
    tokenTag: text("token_tag").notNull(),
    /**
     * 030 — Obsoleta: el secreto iba en claro. Nada la escribe; el arranque
     * la cifra en las columnas de abajo y la deja en nulo. Se quita en una
     * versión mayor (spec 030, D6).
     */
    webhookSecret: text("webhook_secret"),
    /** 030 — Secreto HMAC de las entregas de Zernio, cifrado como el token. */
    webhookSecretCipher: text("webhook_secret_cipher"),
    webhookSecretIv: text("webhook_secret_iv"),
    webhookSecretTag: text("webhook_secret_tag"),
    status: text("status", { enum: ["connected", "reconnect_required"] })
      .notNull()
      .default("connected"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("instagram_credentials_org_uq").on(t.organizationId),
    uniqueIndex("instagram_credentials_ig_user_uq").on(t.igUserId),
    index("instagram_credentials_account_ref_idx").on(t.accountRef),
  ]
);

/**
 * 017 — Credenciales del canal de Messenger: la página de Facebook y su token
 * de acceso, cifrado con el mismo AES-256-GCM que los demás. Tabla propia y
 * explícita, como la de Instagram: unas credenciales tienen forma fija y
 * conocida, y esconderlas en un jsonb perdería el tipado y los índices.
 */
export const messengerCredentials = pgTable(
  "messenger_credentials",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /** De donde vienen los mensajes: API unificada o app propia de Meta. */
    source: text("source", { enum: ["zernio", "meta"] })
      .notNull()
      .default("meta"),
    /**
     * ID de la página de Facebook: por él enruta el webhook de Meta
     * (`entry[].id`). En modo Zernio puede no conocerse — ahí enruta
     * `account_ref` — así que es opcional.
     */
    pageId: text("page_id"),
    pageName: text("page_name"),
    /** Zernio: accountId de la cuenta conectada. Meta directo: null. */
    accountRef: text("account_ref"),
    tokenCipher: text("token_cipher").notNull(),
    tokenIv: text("token_iv").notNull(),
    tokenTag: text("token_tag").notNull(),
    /**
     * 030 — Obsoleta: el secreto iba en claro. Nada la escribe; el arranque
     * la cifra en las columnas de abajo y la deja en nulo. Se quita en una
     * versión mayor (spec 030, D6).
     */
    webhookSecret: text("webhook_secret"),
    /** 030 — Secreto HMAC de las entregas de Zernio, cifrado como el token. */
    webhookSecretCipher: text("webhook_secret_cipher"),
    webhookSecretIv: text("webhook_secret_iv"),
    webhookSecretTag: text("webhook_secret_tag"),
    status: text("status", { enum: ["connected", "reconnect_required"] })
      .notNull()
      .default("connected"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("messenger_credentials_org_uq").on(t.organizationId),
    uniqueIndex("messenger_credentials_page_uq").on(t.pageId),
    index("messenger_credentials_account_ref_idx").on(t.accountRef),
  ]
);

/**
 * 022 — Credenciales del canal de TikTok.
 *
 * TikTok no abre su API de mensajes a una app propia como hace Meta: llega por
 * la API unificada de Zernio. `source` existe, con un solo valor, para que una
 * fuente futura no pida otra migración (mismo patrón que
 * `messenger_credentials`).
 */
export const tiktokCredentials = pgTable(
  "tiktok_credentials",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    source: text("source", { enum: ["zernio"] }).notNull().default("zernio"),
    /** `accountId` de la cuenta en Zernio: por él enruta el webhook. */
    accountRef: text("account_ref").notNull(),
    /** Usuario de TikTok, solo para enseñarlo en Ajustes. */
    username: text("username"),
    tokenCipher: text("token_cipher").notNull(),
    tokenIv: text("token_iv").notNull(),
    tokenTag: text("token_tag").notNull(),
    /**
     * 030 — Obsoleta: el secreto iba en claro. Nada la escribe; el arranque
     * la cifra en las columnas de abajo y la deja en nulo. Se quita en una
     * versión mayor (spec 030, D6).
     */
    webhookSecret: text("webhook_secret"),
    /** 030 — Secreto HMAC de las entregas de Zernio, cifrado como el token. */
    webhookSecretCipher: text("webhook_secret_cipher"),
    webhookSecretIv: text("webhook_secret_iv"),
    webhookSecretTag: text("webhook_secret_tag"),
    status: text("status", { enum: ["connected", "reconnect_required"] })
      .notNull()
      .default("connected"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("tiktok_credentials_org_uq").on(t.organizationId),
    uniqueIndex("tiktok_credentials_account_ref_uq").on(t.accountRef),
  ]
);

export const agentProfile = pgTable(
  "agent_profile",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    enabled: boolean("enabled").notNull().default(false),
    name: text("name").notNull().default("Asistente"),
    tone: text("tone"),
    instructions: text("instructions"),
    escalationRules: text("escalation_rules"),
    greeting: text("greeting"),
    /** 034 — El rol del agente (`src/lib/agent-roles.ts`). */
    role: text("role").notNull().default("calificador"),
    /**
     * 034 — Las herramientas encendidas, por clave del catálogo. `null` =
     * todas: lo que tiene una instalación que actualiza.
     */
    tools: jsonb("tools").$type<string[]>(),
    /**
     * 6B — Minutos sin que nadie del equipo escriba para que la IA vuelva
     * sola a una conversación que se pausó sola. 0 = no vuelve (a mano).
     */
    resumeAfterMinutes: integer("resume_after_minutes").notNull().default(120),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("agent_profile_org_uq").on(t.organizationId),
    check("agent_profile_resume_ck", sql`${t.resumeAfterMinutes} between 0 and 10080`),
  ]
);

export const kbEntry = pgTable(
  "kb_entry",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["qa", "block"] }).notNull(),
    question: text("question"),
    answer: text("answer"),
    content: text("content"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("kb_org_idx").on(t.organizationId)]
);

export const template = pgTable(
  "template",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    language: text("language").notNull(),
    category: text("category").notNull(),
    body: text("body").notNull(),
    status: text("status", {
      enum: ["draft", "pending", "approved", "rejected"],
    })
      .notNull()
      .default("draft"),
    rejectionReason: text("rejection_reason"),
    waTemplateId: text("wa_template_id"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("template_org_name_lang_uq").on(
      t.organizationId,
      t.name,
      t.language
    ),
  ]
);

export const agentTestRun = pgTable(
  "agent_test_run",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    status: text("status", { enum: ["running", "done", "failed"] })
      .notNull()
      .default("running"),
    score: integer("score"),
    error: text("error"),
    startedAt: timestamp("started_at").notNull().defaultNow(),
    finishedAt: timestamp("finished_at"),
  },
  (t) => [
    // Lock de concurrencia en BD: máximo 1 corrida activa por organización.
    uniqueIndex("test_run_org_running_uq")
      .on(t.organizationId)
      .where(sql`${t.status} = 'running'`),
    index("test_run_org_idx").on(t.organizationId, t.startedAt),
  ]
);

/* ============================================================
 * 015 — Motor de agenda (detrás de la bandera AGENDA)
 *
 * Las tablas se crean SIEMPRE, encendida o apagada la bandera: una tabla
 * vacía es inerte, y a cambio todas las instancias del mundo comparten la
 * misma estructura y la misma cadena de migraciones (ADR-001).
 * ============================================================ */

/** Configuración de la agenda del negocio: una fila por organización. */
export const calendarSettings = pgTable(
  "calendar_settings",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /** `{"mon":[{"start":"09:00","end":"18:00"}]}` — hora de PARED, no UTC. */
    weeklyHours: jsonb("weekly_hours").notNull(),
    slotMinutes: integer("slot_minutes").notNull().default(30),
    bufferMinutes: integer("buffer_minutes").notNull().default(0),
    minNoticeHours: integer("min_notice_hours").notNull().default(2),
    maxDaysAhead: integer("max_days_ahead").notNull().default(7),
    timezone: text("timezone").notNull().default("America/Mexico_City"),
    /**
     * Cómo se entrega la reunión. `enlace-fijo` no habla con nadie: es el
     * default y la razón de que encender la agenda no exija terceros.
     * Un fork agrega el suyo al catálogo del código sin tocar esta columna.
     */
    connector: text("connector").notNull().default("enlace-fijo"),
    /** Sala fija del conector `enlace-fijo`; null ⇒ citas sin link. */
    meetingLink: text("meeting_link"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("calendar_settings_org_uq").on(t.organizationId)]
);

/**
 * La cita. Una sola tabla para sesiones y bloqueos manuales: un bloqueo es
 * una cita sin contacto que ocupa agenda igual.
 */
export const booking = pgTable(
  "booking",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["session", "block"] })
      .notNull()
      .default("session"),
    status: text("status", {
      enum: ["agendada", "realizada", "no_show", "cancelada"],
    })
      .notNull()
      .default("agendada"),
    source: text("source", { enum: ["manual", "ai"] })
      .notNull()
      .default("manual"),
    contactId: text("contact_id").references(() => contact.id, {
      onDelete: "restrict",
    }),
    conversationId: text("conversation_id").references(() => conversation.id, {
      onDelete: "set null",
    }),
    leadId: text("lead_id").references(() => lead.id, { onDelete: "set null" }),
    blockGroupId: text("block_group_id"),
    entryKind: text("entry_kind", {enum:["scheduled","walk_in"]}).notNull().default("scheduled"),
    timeBasis: text("time_basis", {enum:["estimated","actual"]}).notNull().default("estimated"),
    extendedUntilUtc: timestamp("extended_until_utc"),
    historicalTermsReason: text("historical_terms_reason"),
    creationChannel: text("creation_channel").notNull().default("legacy_unknown"),
    attendanceConfirmedAt: timestamp("attendance_confirmed_at"),
    attendanceActor: text("attendance_actor"),
    actualStartedAt: timestamp("actual_started_at"),
    actualEndedAt: timestamp("actual_ended_at"),
    completedRecordedAt: timestamp("completed_recorded_at"),
    cancelledAt: timestamp("cancelled_at"),
    noShowMarkedAt: timestamp("no_show_marked_at"),
    agendaVersion: integer("agenda_version").notNull().default(1),
    professionalId: text("professional_id"),
    serviceId: text("service_id"),
    professionalNameSnapshot: text("professional_name_snapshot"),
    serviceNameSnapshot: text("service_name_snapshot"),
    priceAmountSnapshot: numeric("price_amount_snapshot"),
    currencySnapshot: text("currency_snapshot"),
    countsAsHaircutSnapshot: boolean("counts_as_haircut_snapshot"),
    bufferAfterMinutes: integer("buffer_after_minutes").notNull().default(0),
    endsAtUtc: timestamp("ends_at_utc"),
    occupiedUntilUtc: timestamp("occupied_until_utc"),
    version: integer("version").notNull().default(1),
    origin: text("origin").notNull().default("native"),
    /** Instante UTC. El horario semanal es de pared; esto ya está resuelto. */
    scheduledAt: timestamp("scheduled_at").notNull(),
    /** Capturada al crear: cambiar la configuración no reescribe el pasado. */
    durationMinutes: integer("duration_minutes").notNull(),
    /**
     * Con qué conector nació la ENTREGA. Reprogramar y cancelar hablan con
     * ESTE, no con el activo: si el negocio cambia de proveedor, las citas ya
     * confirmadas siguen viviendo donde se crearon.
     */
    connector: text("connector"),
    /** Id de la reunión/evento en el proveedor; null en `enlace-fijo`. */
    externalRef: text("external_ref"),
    /**
     * El link que se le dio al cliente. Se COPIA, no se lee de la
     * configuración: la cita es un hecho histórico, no una vista del presente.
     */
    meetingLink: text("meeting_link"),
    /**
     * El proveedor falló al crear la reunión. La cita existe igual —un tercero
     * caído no cuesta la conversión— y el operador reintenta desde "Citas".
     */
    linkPending: boolean("link_pending").notNull().default(false),
    /** Conversación del Laboratorio: jamás llama a un conector real. */
    isTest: boolean("is_test").notNull().default(false),
    notes: text("notes"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("booking_org_id_uq").on(t.organizationId,t.id),
    uniqueIndex("booking_group_professional_uq").on(t.organizationId,t.blockGroupId,t.professionalId).where(sql`${t.blockGroupId} is not null`),
    foreignKey({name:"booking_contact_tenant_fk",columns:[t.organizationId,t.contactId],foreignColumns:[contact.organizationId,contact.id]}).onDelete("restrict"),
    foreignKey({name:"booking_group_tenant_fk",columns:[t.organizationId,t.blockGroupId],foreignColumns:[barberBlockGroup.organizationId,barberBlockGroup.id]}).onDelete("restrict"),
    foreignKey({name: "booking_professional_tenant_fk", columns: [t.organizationId, t.professionalId], foreignColumns: [professional.organizationId, professional.id]}).onDelete("restrict"),
    foreignKey({name: "booking_service_tenant_fk", columns: [t.organizationId, t.serviceId], foreignColumns: [service.organizationId, service.id]}).onDelete("restrict"),
    index("booking_org_professional_when_idx").on(t.organizationId, t.professionalId, t.scheduledAt),
    check("booking_agenda_version_ck", sql`${t.agendaVersion} in (1,2) and ${t.version} > 0`),
    check("booking_v2_interval_ck", sql`${t.agendaVersion} = 1 or (${t.professionalId} is not null and ${t.endsAtUtc} is not null and ${t.occupiedUntilUtc} is not null and isfinite(${t.scheduledAt}) and isfinite(${t.endsAtUtc}) and isfinite(${t.occupiedUntilUtc}) and ((${t.kind} = 'session' and ${t.durationMinutes} between 5 and 600) or (${t.kind} = 'block' and ${t.durationMinutes} between 1 and 44640)) and ${t.bufferAfterMinutes} between 0 and 120 and ((${t.timeBasis} = 'estimated' and ${t.endsAtUtc} = ${t.scheduledAt} + ${t.durationMinutes} * interval '1 minute') or (${t.timeBasis} = 'actual' and ${t.entryKind} = 'walk_in' and ${t.actualStartedAt} = ${t.scheduledAt} and ${t.endsAtUtc} = ${t.actualEndedAt})) and ${t.occupiedUntilUtc} = greatest(${t.endsAtUtc},coalesce(${t.actualEndedAt},${t.endsAtUtc}),coalesce(${t.extendedUntilUtc},${t.endsAtUtc})) + ${t.bufferAfterMinutes} * interval '1 minute')`),
    check("booking_v2_result_ck",sql`${t.agendaVersion}=1 or (${t.creationChannel} in ('panel_manual','whatsapp_ai','whatsapp_human','walk_in','web','legacy_unknown') and (${t.kind}<>'block' or (${t.actualStartedAt} is null and ${t.actualEndedAt} is null and ${t.completedRecordedAt} is null and ${t.status} in ('agendada','cancelada'))) and (${t.actualStartedAt} is null or (isfinite(${t.actualStartedAt}) and ${t.actualStartedAt}>=${t.scheduledAt})) and (${t.actualEndedAt} is null or (${t.actualStartedAt} is not null and isfinite(${t.actualEndedAt}) and ${t.actualEndedAt}>${t.actualStartedAt})) and (${t.origin}<>'native' or ${t.kind}<>'session' or ${t.status}<>'realizada' or (${t.actualStartedAt} is not null and ${t.actualEndedAt} is not null and ${t.completedRecordedAt} is not null)))`),
    check("booking_v4_operation_ck",sql`${t.agendaVersion}=1 or (${t.entryKind} in ('scheduled','walk_in') and ${t.timeBasis} in ('estimated','actual') and (${t.entryKind}<>'walk_in' or (${t.kind}='session' and ${t.creationChannel}='walk_in' and ${t.status}<>'no_show')) and (${t.timeBasis}<>'actual' or (${t.entryKind}='walk_in' and ${t.actualStartedAt} is not null and ${t.actualEndedAt} is not null)) and (${t.extendedUntilUtc} is null or (isfinite(${t.extendedUntilUtc}) and ${t.extendedUntilUtc}>=${t.endsAtUtc} and ${t.kind}='session')) and (${t.completedRecordedAt} is null or (isfinite(${t.completedRecordedAt}) and ${t.actualEndedAt} is not null and ${t.completedRecordedAt}>=${t.actualEndedAt})))`),
    index("booking_completed_idx").on(t.organizationId,t.actualEndedAt,t.professionalId).where(sql`${t.kind}='session' and ${t.status}='realizada' and ${t.isTest}=false`),
    index("booking_received_idx").on(t.organizationId,t.createdAt,t.creationChannel).where(sql`${t.kind}='session' and ${t.entryKind}='scheduled' and ${t.isTest}=false`),
    check("booking_v2_values_ck", sql`${t.agendaVersion} = 1 or (${t.kind} in ('session','block') and ${t.status} in ('agendada','realizada','no_show','cancelada') and ${t.source} in ('manual','ai') and ${t.origin} in ('native','legacy_import'))`),
    check("booking_v2_snapshot_ck", sql`${t.agendaVersion} = 1 or (${t.kind} = 'block' and ${t.serviceId} is null and ${t.priceAmountSnapshot} is null and ${t.currencySnapshot} is null and ${t.countsAsHaircutSnapshot} is null) or (${t.kind} = 'session' and (${t.origin} = 'legacy_import' or ((${t.entryKind} = 'walk_in' or ${t.contactId} is not null) and ${t.serviceId} is not null and length(btrim(${t.professionalNameSnapshot})) > 0 and ${t.professionalNameSnapshot} is not null and length(btrim(${t.serviceNameSnapshot})) > 0 and ${t.serviceNameSnapshot} is not null and ${t.priceAmountSnapshot} is not null and ${t.priceAmountSnapshot} between 0 and 99999999999999 and ${t.priceAmountSnapshot} = trunc(${t.priceAmountSnapshot}) and ${t.currencySnapshot} is not null and ${t.currencySnapshot} = 'PYG' and ${t.countsAsHaircutSnapshot} is not null)))`),
    index("booking_org_when_idx").on(t.organizationId, t.scheduledAt),
    index("booking_org_status_idx").on(t.organizationId, t.status),
    /**
     * Anti doble-booking ATÓMICO. La re-validación al confirmar deja una
     * ventana entre leer y escribir; esto la cierra en la BASE: dos
     * confirmaciones simultáneas del mismo instante no pueden ganar las dos, y
     * la perdedora recibe un 23505 que el servicio traduce a `slot_taken` con
     * alternativas frescas. Las citas de prueba quedan fuera: no consumen la
     * agenda real.
     */
    uniqueIndex("booking_org_active_slot_uq")
      .on(t.organizationId, t.scheduledAt)
      .where(
        sql`${t.status} in ('agendada','realizada') and ${t.isTest} = false and ${t.agendaVersion} = 1`
      ),
  ]
);

/**
 * La memoria de lo ofrecido. Es lo que hace verificable el requisito
 * innegociable: sin fila aquí, no hay reserva.
 *
 * Vive en el CRM y no en quien conduce la conversación porque Vocero promete
 * "conecta TU propio cerebro": con la garantía del lado del cliente, cualquier
 * cerebro podría reservar un instante que jamás se ofreció y el CRM lo
 * aceptaría.
 */
export const offeredSlot = pgTable(
  "offered_slot",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversation.id, { onDelete: "cascade" }),
    startUtc: timestamp("start_utc").notNull(),
    /** La etiqueta EXACTA que se le mostró al cliente. */
    label: text("label").notNull(),
    offeredAt: timestamp("offered_at").notNull().defaultNow(),
  },
  (t) => [index("offered_slot_conv_idx").on(t.conversationId, t.startUtc)]
);

/**
 * Credenciales del conector Zoom (app Server-to-Server del propio negocio).
 * Tabla explícita como las de WhatsApp e Instagram: unas credenciales tienen
 * forma fija y conocida, y así conservan tipado e índices. El secreto se cifra
 * con los mismos helpers; un segundo mecanismo sería otro que auditar.
 */
export const zoomCredentials = pgTable(
  "zoom_credentials",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    clientId: text("client_id").notNull(),
    secretCipher: text("secret_cipher").notNull(),
    secretIv: text("secret_iv").notNull(),
    secretTag: text("secret_tag").notNull(),
    /** `error` SE ESCRIBE cuando el proveedor rechaza la autenticación. */
    status: text("status", { enum: ["connected", "error"] })
      .notNull()
      .default("connected"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("zoom_credentials_org_uq").on(t.organizationId)]
);

/**
 * Credenciales del conector Google (Calendar + Meet), de la app de Google
 * Cloud del propio negocio. DOS secretos cifrados: el client secret y el
 * refresh token pegado una sola vez.
 */
export const googleCredentials = pgTable(
  "google_credentials",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    clientId: text("client_id").notNull(),
    clientSecretCipher: text("client_secret_cipher").notNull(),
    clientSecretIv: text("client_secret_iv").notNull(),
    clientSecretTag: text("client_secret_tag").notNull(),
    refreshTokenCipher: text("refresh_token_cipher").notNull(),
    refreshTokenIv: text("refresh_token_iv").notNull(),
    refreshTokenTag: text("refresh_token_tag").notNull(),
    calendarId: text("calendar_id").notNull().default("primary"),
    status: text("status", { enum: ["connected", "error"] })
      .notNull()
      .default("connected"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("google_credentials_org_uq").on(t.organizationId)]
);

export const agentTestCase = pgTable(
  "agent_test_case",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    runId: text("run_id")
      .notNull()
      .references(() => agentTestRun.id, { onDelete: "cascade" }),
    persona: text("persona").notNull(),
    conversationId: text("conversation_id").references(() => conversation.id, {
      onDelete: "set null",
    }),
    transcript: jsonb("transcript"),
    veredicto: text("veredicto", { enum: ["verde", "amarillo", "rojo"] }),
    hallazgos: jsonb("hallazgos"),
    status: text("status", {
      enum: ["pending", "running", "done", "judge_failed", "agent_failed"],
    })
      .notNull()
      .default("pending"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("test_case_run_idx").on(t.runId)]
);

/* ============================================================
 * 016 — Atribución de anuncios y Conversions API
 * (detrás de la bandera ATRIBUCION)
 * ============================================================ */

/**
 * De qué anuncio vino una conversación. El primer referral gana: el UNIQUE de
 * abajo es lo que vuelve idempotente la captura ante los reintentos de Meta,
 * en vez de un "consulta y luego inserta" que dos webhooks simultáneos
 * ganarían los dos.
 */
export const adAttribution = pgTable(
  "ad_attribution",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    contactId: text("contact_id")
      .notNull()
      .references(() => contact.id, { onDelete: "cascade" }),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversation.id, { onDelete: "cascade" }),
    /**
     * El identificador del clic en el anuncio. Es la llave de TODO: sin él no
     * hay nada que reportarle a Meta. Nullable porque hay referrals sin clid,
     * y porque sin la bandera ATRIBUCION no se guarda (018): el origen del
     * anuncio se ve siempre, el identificador de clic solo si se atribuye.
     */
    ctwaClid: text("ctwa_clid"),
    sourceId: text("source_id"),
    sourceType: text("source_type"),
    sourceUrl: text("source_url"),
    headline: text("headline"),
    body: text("body"),
    mediaType: text("media_type"),
    /**
     * 018 — La imagen del creativo, copiada del CDN de Meta (su URL caduca en
     * días). Compartida por todas las conversaciones del mismo `source_id`: se
     * descarga una vez por anuncio. Borrar el adjunto deja la fila sin imagen,
     * no apuntando a nada.
     */
    imageAssetId: text("image_asset_id").references(() => mediaAsset.id, {
      onDelete: "set null",
    }),
    /**
     * El referral recortado a sus claves conocidas (018: con cotas de tamaño,
     * y sin `ctwa_clid` si la bandera estaba apagada). Es la póliza contra
     * "Meta agregó un campo", y de aquí se vuelve a leer la URL de la imagen
     * cuando hay que reparar la copia.
     */
    raw: jsonb("raw").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("ad_attribution_org_conversation_uq").on(
      t.organizationId,
      t.conversationId
    ),
    index("ad_attribution_org_contact_idx").on(t.organizationId, t.contactId),
    // 018 — la imagen ya guardada de un anuncio, y a qué filas asignarla.
    index("ad_attribution_org_source_idx").on(t.organizationId, t.sourceId),
  ]
);

/**
 * Cada intento de reportarle un desenlace a Meta. Las filas `skipped` no son
 * basura: son la respuesta a "¿por qué este lead no aparece en Meta?", que sin
 * ellas se contesta adivinando.
 */
export const conversionEvent = pgTable(
  "conversion_event",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversation.id, { onDelete: "cascade" }),
    attributionId: text("attribution_id").references(() => adAttribution.id, {
      onDelete: "set null",
    }),
    /** Nombre del catálogo de Meta tal cual (`QualifiedLead`, `Purchase`). */
    eventName: text("event_name").notNull(),
    status: text("status", { enum: ["pending", "sent", "failed", "skipped"] })
      .notNull()
      .default("pending"),
    /** Motivo legible: por qué se omitió, o qué contestó Meta. */
    error: text("error"),
    /**
     * Acuse del envío. Es la única referencia que Meta pide para rastrear un
     * evento de su lado; sin persistirla, un `sent` no se puede reclamar.
     */
    fbTraceId: text("fb_trace_id"),
    sentAt: timestamp("sent_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    // El dedup ES este índice: la fila se inserta ANTES de hablar con Meta y
    // con ON CONFLICT DO NOTHING. Dos movimientos simultáneos del mismo lead
    // no pueden mandar dos compras.
    uniqueIndex("conversion_event_org_conv_name_uq").on(
      t.organizationId,
      t.conversationId,
      t.eventName
    ),
    index("conversion_event_org_created_idx").on(
      t.organizationId,
      t.createdAt
    ),
  ]
);

/** Conexión del negocio con su dataset de Meta (token cifrado en reposo). */
export const capiSettings = pgTable(
  "capi_settings",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    datasetId: text("dataset_id").notNull(),
    tokenCipher: text("token_cipher").notNull(),
    tokenIv: text("token_iv").notNull(),
    tokenTag: text("token_tag").notNull(),
    /**
     * Qué etapa significa "lead calificado" PARA ESTE NEGOCIO. Las etapas
     * sembradas de Vocero no incluyen ninguna con ese nombre y cada quien
     * renombra las suyas, así que se elige en vez de adivinarse. NULL = ese
     * evento no se emite. `set null` a propósito: borrar la etapa apaga el
     * evento, no rompe la configuración.
     */
    qualifiedStageId: text("qualified_stage_id").references(
      () => pipelineStage.id,
      { onDelete: "set null" }
    ),
    status: text("status", { enum: ["connected", "error"] })
      .notNull()
      .default("connected"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("capi_settings_org_uq").on(t.organizationId)]
);

/* ============================================================
 * Proveedor de IA (Ajustes → IA)
 * ============================================================ */

/**
 * Credencial del proveedor de IA de la organización (puerto de `ai_credentials`
 * de Vocero Cloud, issue #85). Una fila por organización: proveedor (su
 * `base_url` OpenAI-compatible), modelo y token cifrado con los mismos helpers
 * que el de WhatsApp; hacia fuera solo `token_last4`.
 *
 * `status` lo escribe el adaptador según lo que respondió QUIEN COBRA: 401 →
 * `paused_invalid_token`, 402 → `paused_no_credit`. Un 429 o un 500 no pausan
 * (ver `server/ai/credentials.ts`). Guardar un token nuevo vuelve a `active`.
 *
 * Sin fila, el adaptador cae a las variables `OPENROUTER_*` del entorno
 * (respaldo para instalaciones automatizadas); con fila, la fila manda.
 */
export const aiCredentials = pgTable(
  "ai_credentials",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /** Preset de la UI; `base_url` es lo que de verdad identifica al proveedor. */
    provider: text("provider", { enum: ["openrouter", "openai_compatible"] })
      .notNull()
      .default("openrouter"),
    baseUrl: text("base_url").notNull(),
    model: text("model").notNull(),
    tokenCipher: text("token_cipher").notNull(),
    tokenIv: text("token_iv").notNull(),
    tokenTag: text("token_tag").notNull(),
    /** Lo ÚNICO del token que puede salir hacia el cliente. */
    tokenLast4: text("token_last4").notNull(),
    status: text("status", {
      enum: ["active", "paused_invalid_token", "paused_no_credit"],
    })
      .notNull()
      .default("active"),
    statusReason: text("status_reason"),
    statusChangedAt: timestamp("status_changed_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("ai_credentials_org_uq").on(t.organizationId)]
);

/* ============================================================
 * 021 — Despacho al cerebro
 * ============================================================ */

/**
 * El outbox del despachador (spec 021): los turnos que el CRM le empuja a un
 * cerebro externo. El mensaje ya está en `message` antes de que exista una
 * fila aquí: bandeja primero, cerebro después.
 *
 * Misma tabla, columnas y estados que `dispatch` de Vocero Cloud, sin lo que
 * allá es de la plataforma (`brain_generation`, `expires_at`, `brain_kind`,
 * `responded_message_id`).
 */
export const dispatch = pgTable(
  "dispatch",
  {
    /** Es el `dispatchId` que viaja al cerebro: la clave de idempotencia. */
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversation.id, { onDelete: "cascade" }),
    status: text("status", {
      enum: [
        "pendiente",
        "en_vuelo",
        "entregado",
        "caducado_a_humano",
        "descartado",
      ],
    })
      .notNull()
      .default("pendiente"),
    /** Sube al tomar la fila: distingue a dos dueños de un mismo lease. */
    attempts: integer("attempts").notNull().default(0),
    /**
     * La ventana de agrupado: cada mensaje nuevo de la conversación la empuja
     * hacia adelante. El worker solo toma filas cuyo `not_before` ya venció,
     * así que una ráfaga se junta sola.
     */
    notBefore: timestamp("not_before").notNull().defaultNow(),
    firstMessageAt: timestamp("first_message_at").notNull(),
    lastMessageAt: timestamp("last_message_at").notNull(),
    leasedUntil: timestamp("leased_until"),
    /**
     * 025 — Los entrantes que este despacho le DEBE al cerebro: los que lo
     * encolaron o lo extendieron.
     *
     * La ráfaga se delimita por el último saliente, y eso confunde «sin
     * responder» con «sin entregar»: lo que el cliente escribe mientras el
     * cerebro piensa queda DETRÁS de su respuesta. Con los ids anotados, ese
     * mensaje viaja aunque ya haya una respuesta después de él. Nulo en filas
     * anteriores a esta columna, que se comportan como antes.
     */
    messageIds: jsonb("message_ids").$type<string[]>(),
    /** Motivo del último fallo. Nunca el cuerpo firmado ni la llave. */
    lastError: text("last_error"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    /**
     * La pieza central de esta tabla: como máximo UN despacho vivo por
     * conversación. De aquí salen el agrupado de ráfagas y el orden, y
     * sobreviven a que alguien reescriba el worker, porque la garantía la da
     * Postgres y no la lógica.
     */
    uniqueIndex("dispatch_conversation_vivo_uq")
      .on(t.conversationId)
      .where(sql`${t.status} in ('pendiente', 'en_vuelo')`),
    /**
     * La tarjeta «Quién responde» pregunta por el último entregado y el último
     * fallido. Con `updated_at` en el índice esa pregunta cuesta lo mismo con
     * cien filas que con un millón; sin él, cada refresco ordenaba todo el
     * histórico. (En Vocero Cloud es `dispatch_org_status_idx`, sin la tercera
     * columna: este es su superconjunto.)
     */
    index("dispatch_org_status_updated_idx").on(
      t.organizationId,
      t.status,
      t.updatedAt
    ),
    // La consulta del worker: pendientes cuya ventana ya venció.
    index("dispatch_status_notbefore_idx").on(t.status, t.notBefore),
  ]
);

/* ============================================================
 * 047 — Eventos de webhook guardados antes de procesarse
 * ============================================================ */

/**
 * El cuerpo de cada entrega de Meta o Zernio, tal como llegó, guardado ANTES
 * de acusar recibo. Si procesarlo falla, el barrido lo reintenta con espera
 * creciente (`src/server/webhooks/`); si no se pudo ni guardar, la ruta
 * responde 503 y reintenta quien lo mandó.
 *
 * Trae datos del cliente: se borra a los 7 días de procesado y a los 30 de
 * agotado, y nunca sale a la API ni a los logs.
 */
export const webhookEvent = pgTable(
  "webhook_event",
  {
    id: text("id").primaryKey(),
    /** Resuelto al recibir, con las mismas credenciales que usa la ingesta. */
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /** Quién lo procesa: el adaptador del canal y la fuente. */
    fuente: text("fuente", {
      enum: ["whatsapp", "meta_instagram", "meta_messenger", "zernio"],
    }).notNull(),
    payload: jsonb("payload").notNull(),
    /** SHA-256 del cuerpo crudo: la misma entrega dos veces es una fila. */
    huella: text("huella").notNull(),
    status: text("status", {
      enum: ["pendiente", "en_proceso", "procesado", "agotado"],
    })
      .notNull()
      .default("pendiente"),
    /** Sube al reclamar: distingue a dos dueños de una misma reserva. */
    attempts: integer("attempts").notNull().default(0),
    notBefore: timestamp("not_before").notNull().defaultNow(),
    leasedUntil: timestamp("leased_until"),
    /** El mensaje de la excepción, recortado. Nunca el cuerpo. */
    lastError: text("last_error"),
    processedAt: timestamp("processed_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("webhook_event_huella_uq").on(t.huella),
    // El barrido solo lee lo vivo: con el índice parcial, una tabla llena de
    // procesados no lo hace más lento.
    index("webhook_event_barrido_idx")
      .on(t.status, t.notBefore)
      .where(sql`${t.status} in ('pendiente', 'en_proceso')`),
    // Los conteos de Ajustes → WhatsApp.
    index("webhook_event_org_status_idx").on(t.organizationId, t.status),
  ]
);

/* ============================================================
 * 049 — Respuestas rápidas («/atajo» en el compositor)
 * ============================================================ */

/**
 * Textos que el equipo inserta con `/atajo` en vez de teclearlos otra vez
 * (horario, pago, envío…). Compartidas por la organización: las administra
 * quien configura y las usa cualquiera. No son plantillas de Meta: solo sirven
 * con la ventana abierta.
 */
export const quickReply = pgTable(
  "quick_reply",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /** Normalizado: minúsculas, sin acentos, `[a-z0-9_-]{1,32}`. */
    atajo: text("atajo").notNull(),
    /** Hasta 4 096 caracteres (el tope de WhatsApp). Admite `{nombre}`. */
    texto: text("texto").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("quick_reply_org_atajo_uq").on(t.organizationId, t.atajo)]
);

/* ============================================================
 * 050 — Notas internas en el hilo
 * ============================================================ */

/**
 * Lo que el equipo se anota dentro de una conversación y el cliente nunca ve.
 *
 * Tabla propia A PROPÓSITO, no un tipo de `message`: el envío a Meta, el
 * despacho al cerebro, «sin responder», la ventana y las métricas leen
 * `message`, y así ninguno puede tocar una nota por descuido. Una prueba
 * vigila que esas rutas no la mencionen.
 */
export const conversationNote = pgTable(
  "conversation_note",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversation.id, { onDelete: "cascade" }),
    /** Si se borra la cuenta, la nota queda («Alguien del equipo»). */
    authorUserId: text("author_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    texto: text("texto").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("conversation_note_conv_idx").on(t.organizationId, t.conversationId, t.createdAt),
  ]
);

// 063 — Catálogo de barbería. No modifica el motor de reservas original.
export const professional = pgTable("professional", {
  hoursMode: text("hours_mode", {enum: ["inherit", "custom"]}).notNull().default("inherit"),
  id: text("id").primaryKey(),
  organizationId: text("organization_id").notNull().references(() => organization.id, { onDelete: "restrict" }),
  name: text("name").notNull(),
  active: boolean("active").notNull().default(true),
  version: integer("version").notNull().default(1),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  /** Parte 3 — la cuenta del profesional (rol «profesional»), si tiene. */
  userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
}, (t) => [
  uniqueIndex("professional_org_id_uq").on(t.organizationId, t.id),
  uniqueIndex("professional_org_user_uq").on(t.organizationId, t.userId).where(sql`${t.userId} is not null`),
  uniqueIndex("professional_org_name_uq").on(t.organizationId, sql`lower(${t.name})`),
  check("professional_name_ck", sql`length(btrim(${t.name})) between 1 and 120 and ${t.name} = btrim(${t.name})`),
  check("professional_hours_mode_ck", sql`${t.hoursMode} in ('inherit','custom')`),
  check("professional_version_ck", sql`${t.version} > 0`),
]);

export const service = pgTable("service", {
  id: text("id").primaryKey(),
  organizationId: text("organization_id").notNull().references(() => organization.id, { onDelete: "restrict" }),
  name: text("name").notNull(),
  description: text("description"),
  priceAmount: numeric("price_amount").notNull(),
  currency: text("currency").notNull().default("PYG"),
  durationMinutes: integer("duration_minutes").notNull(),
  bufferAfterMinutes: integer("buffer_after_minutes").notNull().default(0),
  countsAsHaircut: boolean("counts_as_haircut").notNull(),
  isComplimentary: boolean("is_complimentary").notNull().default(false),
  active: boolean("active").notNull().default(true),
  version: integer("version").notNull().default(1),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  uniqueIndex("service_org_id_uq").on(t.organizationId, t.id),
  uniqueIndex("service_org_name_uq").on(t.organizationId, sql`lower(${t.name})`),
  check("service_name_ck", sql`length(btrim(${t.name})) between 1 and 120 and ${t.name} = btrim(${t.name})`),
  check("service_description_ck", sql`${t.description} is null or length(${t.description}) <= 500`),
  check("service_price_ck", sql`${t.priceAmount} >= 0 and ${t.priceAmount} <= 99999999999999 and ${t.priceAmount} = trunc(${t.priceAmount})`),
  check("service_currency_ck", sql`${t.currency} = 'PYG'`),
  check("service_complimentary_ck", sql`(${t.priceAmount} = 0) = ${t.isComplimentary}`),
  check("service_duration_ck", sql`${t.durationMinutes} between 5 and 600`),
  check("service_buffer_ck", sql`${t.bufferAfterMinutes} between 0 and 120`),
  check("service_version_ck", sql`${t.version} > 0`),
]);

export const professionalService = pgTable("professional_service", {
  organizationId: text("organization_id").notNull().references(() => organization.id, { onDelete: "restrict" }),
  professionalId: text("professional_id").notNull(),
  serviceId: text("service_id").notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.organizationId, t.professionalId, t.serviceId] }),
  foreignKey({ columns: [t.organizationId, t.professionalId], foreignColumns: [professional.organizationId, professional.id] }).onDelete("restrict"),
  foreignKey({ columns: [t.organizationId, t.serviceId], foreignColumns: [service.organizationId, service.id] }).onDelete("restrict"),
  index("professional_service_org_service_idx").on(t.organizationId, t.serviceId, t.professionalId),
]);
// 064 — Configuración horaria. La exclusión GiST y el gate de modo están en SQL.
export const barberAgendaPolicy = pgTable("barber_agenda_policy", {
  organizationId: text("organization_id").primaryKey().references(() => organization.id, {onDelete: "restrict"}),
  mode: text("mode", {enum: ["legacy", "transition", "barber"]}).notNull().default("legacy"),
  timezone: text("timezone").notNull().default("America/Asuncion"),
  stepMinutes: integer("step_minutes").notNull().default(15),
  noShowGraceMinutes: integer("no_show_grace_minutes").notNull().default(10),
  minNoticeMinutes: integer("min_notice_minutes").notNull().default(0),
  maxDaysAhead: integer("max_days_ahead").notNull().default(30),
  revision: integer("revision").notNull().default(1),
}, t => [check("barber_policy_ck", sql`${t.mode} in ('legacy','transition','barber') and ${t.timezone} = 'America/Asuncion' and ${t.stepMinutes} between 1 and 120 and ${t.minNoticeMinutes} between 0 and 43200 and ${t.maxDaysAhead} between 1 and 365 and ${t.revision} > 0 and ${t.noShowGraceMinutes} between 0 and 1440`)]);

export const scheduleWeeklyInterval = pgTable("schedule_weekly_interval", {
  id: text("id").primaryKey(),
  organizationId: text("organization_id").notNull().references(() => organization.id, {onDelete: "restrict"}),
  scope: text("scope", {enum: ["shop", "professional"]}).notNull(),
  professionalId: text("professional_id"),
  weekday: integer("weekday").notNull(),
  startMinute: integer("start_minute").notNull(),
  endMinute: integer("end_minute").notNull(),
}, t => [
  foreignKey({columns: [t.organizationId, t.professionalId], foreignColumns: [professional.organizationId, professional.id]}).onDelete("restrict"),
  index("schedule_weekly_scope_idx").on(t.organizationId,t.scope,t.professionalId,t.weekday),
  check("schedule_weekly_ck", sql`${t.scope} in ('shop','professional') and ((${t.scope} = 'shop' and ${t.professionalId} is null) or (${t.scope} = 'professional' and ${t.professionalId} is not null)) and ${t.weekday} between 0 and 6 and ${t.startMinute} >= 0 and ${t.startMinute} < ${t.endMinute} and ${t.endMinute} <= 1440`),
]);
export const scheduleDayOverride = pgTable("schedule_day_override", {
  id: text("id").primaryKey(),
  organizationId: text("organization_id").notNull().references(() => organization.id, {onDelete: "restrict"}),
  scope: text("scope", {enum: ["shop", "professional"]}).notNull(),
  professionalId: text("professional_id"),
  day: date("day").notNull(),
  mode: text("mode", {enum: ["closed", "replace"]}).notNull(),
  intervals: jsonb("intervals").$type<{start: number; end: number}[]>().notNull(),
  reason: text("reason"),
}, t => [
  foreignKey({columns: [t.organizationId,t.professionalId], foreignColumns: [professional.organizationId,professional.id]}).onDelete("restrict"),
  uniqueIndex("schedule_override_shop_uq").on(t.organizationId,t.day).where(sql`${t.scope} = 'shop'`),
  uniqueIndex("schedule_override_pro_uq").on(t.organizationId,t.professionalId,t.day).where(sql`${t.scope} = 'professional'`),
  check("schedule_override_ck", sql`${t.scope} in ('shop','professional') and ((${t.scope} = 'shop' and ${t.professionalId} is null) or (${t.scope} = 'professional' and ${t.professionalId} is not null)) and ${t.mode} in ('closed','replace') and jsonb_typeof(${t.intervals}) = 'array' and (${t.mode} != 'closed' or ${t.intervals} = '[]'::jsonb) and (${t.reason} is null or length(${t.reason}) <= 300)`),
]);
// 065 — Reservas administrativas: sin IA, cobros o atenciones sin turno.
export const barberBlockGroup = pgTable("barber_block_group", {
  id:text("id").primaryKey(),organizationId:text("organization_id").notNull().references(()=>organization.id,{onDelete:"restrict"}),
  target:text("target",{enum:["all","selected"]}).notNull(),startUtc:timestamp("start_utc").notNull(),endUtc:timestamp("end_utc").notNull(),
  reason:text("reason"),status:text("status",{enum:["active","removed"]}).notNull().default("active"),version:integer("version").notNull().default(1),
  actorId:text("actor_id").notNull(),createdAt:timestamp("created_at").notNull().defaultNow(),removedAt:timestamp("removed_at"),
},t=>[uniqueIndex("barber_block_group_org_id_uq").on(t.organizationId,t.id),index("barber_block_group_active_idx").on(t.organizationId,t.status,t.endUtc),check("barber_block_group_ck",sql`${t.target} in ('all','selected') and ${t.status} in ('active','removed') and isfinite(${t.startUtc}) and isfinite(${t.endUtc}) and ${t.endUtc}>${t.startUtc} and ${t.endUtc}<=${t.startUtc}+interval '31 days' and ${t.version}>0 and (${t.reason} is null or length(${t.reason})<=300)`) ]);
export const barberSlotOffer = pgTable("barber_slot_offer",{
  id:text("id").primaryKey(),organizationId:text("organization_id").notNull().references(()=>organization.id,{onDelete:"restrict"}),
  tokenHash:text("token_hash").notNull(),actorId:text("actor_id").notNull(),purpose:text("purpose",{enum:["create","reschedule"]}).notNull(),
  serviceId:text("service_id").notNull(),bookingId:text("booking_id"),bookingVersion:integer("booking_version"),
  policyRevision:integer("policy_revision").notNull(),serviceVersion:integer("service_version").notNull(),
  startUtc:timestamp("start_utc").notNull(),expiresAt:timestamp("expires_at").notNull(),terms:jsonb("terms").$type<Record<string,unknown>>().notNull(),
  consumedBookingId:text("consumed_booking_id"),consumedAt:timestamp("consumed_at"),createdAt:timestamp("created_at").notNull().defaultNow(),
},t=>[uniqueIndex("barber_offer_token_uq").on(t.tokenHash),uniqueIndex("barber_offer_org_id_uq").on(t.organizationId,t.id),index("barber_offer_expiry_idx").on(t.organizationId,t.expiresAt),
foreignKey({columns:[t.organizationId,t.serviceId],foreignColumns:[service.organizationId,service.id]}).onDelete("restrict"),
foreignKey({columns:[t.organizationId,t.bookingId],foreignColumns:[booking.organizationId,booking.id]}).onDelete("restrict"),
foreignKey({columns:[t.organizationId,t.consumedBookingId],foreignColumns:[booking.organizationId,booking.id]}).onDelete("restrict"),
check("barber_offer_purpose_ck",sql`(${t.purpose}='create' and ${t.bookingId} is null and ${t.bookingVersion} is null) or (${t.purpose}='reschedule' and ${t.bookingId} is not null and ${t.bookingVersion}>0)`) ]);
export const barberOfferProfessional=pgTable("barber_offer_professional",{
 organizationId:text("organization_id").notNull(),offerId:text("offer_id").notNull(),professionalId:text("professional_id").notNull(),professionalVersion:integer("professional_version").notNull(),
},t=>[primaryKey({columns:[t.organizationId,t.offerId,t.professionalId]}),foreignKey({columns:[t.organizationId,t.offerId],foreignColumns:[barberSlotOffer.organizationId,barberSlotOffer.id]}).onDelete("restrict"),foreignKey({columns:[t.organizationId,t.professionalId],foreignColumns:[professional.organizationId,professional.id]}).onDelete("restrict")]);
export const barberAgendaOperation=pgTable("barber_agenda_operation",{
 id:text("id").primaryKey(),organizationId:text("organization_id").notNull().references(()=>organization.id,{onDelete:"restrict"}),actorId:text("actor_id").notNull(),operationType:text("operation_type").notNull(),key:text("key").notNull(),requestHash:text("request_hash").notNull(),result:jsonb("result").$type<{ids:string[];groupId?:string}>().notNull(),createdAt:timestamp("created_at").notNull().defaultNow(),
},t=>[uniqueIndex("barber_operation_key_uq").on(t.organizationId,t.actorId,t.operationType,t.key)]);
export const barberBookingEvent=pgTable("barber_booking_event",{
 id:text("id").primaryKey(),organizationId:text("organization_id").notNull().references(()=>organization.id,{onDelete:"restrict"}),bookingId:text("booking_id").notNull(),version:integer("version").notNull(),action:text("action").notNull(),actorId:text("actor_id").notNull(),actorRole:text("actor_role").notNull(),reason:text("reason"),before:jsonb("before").$type<Record<string,unknown>|null>(),after:jsonb("after").$type<Record<string,unknown>>().notNull(),recordedAt:timestamp("recorded_at").notNull().defaultNow(),
},t=>[uniqueIndex("barber_event_booking_version_uq").on(t.organizationId,t.bookingId,t.version),foreignKey({columns:[t.organizationId,t.bookingId],foreignColumns:[booking.organizationId,booking.id]}).onDelete("restrict")]);
/** Cobro lógico único; entero exacto sin redondeo implícito de numeric(14,0). */
export const servicePayment=pgTable("service_payment",{
 id:text("id").primaryKey(),organizationId:text("organization_id").notNull().references(()=>organization.id,{onDelete:"restrict"}),
 bookingId:text("booking_id").notNull(),amount:numeric("amount").notNull(),currency:text("currency").notNull().default("PYG"),
 method:text("method",{enum:["cash","transfer","card"]}).notNull(),paidAt:timestamp("paid_at").notNull(),
 status:text("status",{enum:["valid","voided"]}).notNull().default("valid"),version:integer("version").notNull().default(1),
 actorId:text("actor_id").notNull(),adjustmentReason:text("adjustment_reason"),correctionReason:text("correction_reason"),
 createdAt:timestamp("created_at").notNull().defaultNow(),updatedAt:timestamp("updated_at").notNull().defaultNow(),
},t=>[
 uniqueIndex("service_payment_org_id_uq").on(t.organizationId,t.id),
 uniqueIndex("service_payment_booking_uq").on(t.organizationId,t.bookingId),
 foreignKey({name:"payment_booking_tenant_fk",columns:[t.organizationId,t.bookingId],foreignColumns:[booking.organizationId,booking.id]}).onDelete("restrict"),
 index("service_payment_effective_idx").on(t.organizationId,t.paidAt,t.id).where(sql`${t.status}='valid'`),
 check("service_payment_values_ck",sql`${t.amount}>0 and ${t.amount}<=99999999999999 and ${t.amount}=trunc(${t.amount}) and ${t.currency}='PYG' and ${t.method} in ('cash','transfer','card') and ${t.status} in ('valid','voided') and ${t.version}>0 and isfinite(${t.paidAt})`),
]);
export const paymentRevision=pgTable("payment_revision",{
 id:text("id").primaryKey(),organizationId:text("organization_id").notNull().references(()=>organization.id,{onDelete:"restrict"}),
 paymentId:text("payment_id").notNull(),version:integer("version").notNull(),action:text("action",{enum:["create","correct","void","revalidate"]}).notNull(),
 actorId:text("actor_id").notNull(),reason:text("reason").notNull(),before:jsonb("before"),after:jsonb("after").notNull(),
 recordedAt:timestamp("recorded_at").notNull().defaultNow(),
},t=>[
 uniqueIndex("payment_revision_version_uq").on(t.organizationId,t.paymentId,t.version),
 foreignKey({name:"revision_payment_tenant_fk",columns:[t.organizationId,t.paymentId],foreignColumns:[servicePayment.organizationId,servicePayment.id]}).onDelete("restrict"),
 check("payment_revision_values_ck",sql`${t.version}>0 and ${t.action} in ('create','correct','void','revalidate') and length(${t.reason}) between 1 and 300`),
]);
/** Verificación de canal: no deriva de teléfono escrito ni de nombre. */
export const barberChannelPrincipal=pgTable("barber_channel_principal",{
 organizationId:text("organization_id").notNull().references(()=>organization.id,{onDelete:"restrict"}),conversationId:text("conversation_id").notNull(),contactId:text("contact_id").notNull(),identity:text("identity").notNull(),source:text("source",{enum:["simulator","whatsapp"]}).notNull(),createdAt:timestamp("created_at").notNull().defaultNow(),
},t=>[primaryKey({columns:[t.organizationId,t.conversationId]}),foreignKey({name:"principal_conversation_fk",columns:[t.organizationId,t.conversationId],foreignColumns:[conversation.organizationId,conversation.id]}).onDelete("restrict"),foreignKey({name:"principal_contact_fk",columns:[t.organizationId,t.contactId],foreignColumns:[contact.organizationId,contact.id]}).onDelete("restrict"),check("principal_source_ck",sql`${t.source} in ('simulator','whatsapp') and length(${t.identity}) between 1 and 150`)]);
export const barberReservationIntent=pgTable("barber_reservation_intent",{
 id:text("id").primaryKey(),organizationId:text("organization_id").notNull().references(()=>organization.id,{onDelete:"restrict"}),conversationId:text("conversation_id").notNull(),contactId:text("contact_id").notNull(),purpose:text("purpose",{enum:["create","reschedule","cancel"]}).notNull(),offerTokenHash:text("offer_token_hash"),offerCipher:jsonb("offer_cipher").$type<{cipher:string;iv:string;tag:string}>(),bookingId:text("booking_id"),bookingVersion:integer("booking_version"),status:text("status",{enum:["pending_delivery","awaiting_confirmation","confirmed","consumed","rejected","superseded","expired"]}).notNull().default("pending_delivery"),summary:text("summary").notNull(),terms:jsonb("terms").notNull(),buttonHash:text("button_hash").notNull(),buttonCipher:jsonb("button_cipher").$type<{cipher:string;iv:string;tag:string}>().notNull(),deliveryMessageId:text("delivery_message_id"),confirmedMessageId:text("confirmed_message_id"),expiresAt:timestamp("expires_at").notNull(),consumedBookingId:text("consumed_booking_id"),operationKey:text("operation_key").notNull(),createdAt:timestamp("created_at").notNull().defaultNow(),updatedAt:timestamp("updated_at").notNull().defaultNow(),
},t=>[uniqueIndex("intent_org_id_uq").on(t.organizationId,t.id),uniqueIndex("intent_confirm_message_uq").on(t.organizationId,t.confirmedMessageId).where(sql`${t.confirmedMessageId} is not null`),uniqueIndex("intent_operation_uq").on(t.organizationId,t.conversationId,t.operationKey),index("intent_conversation_idx").on(t.organizationId,t.conversationId,t.createdAt),foreignKey({name:"intent_principal_fk",columns:[t.organizationId,t.conversationId],foreignColumns:[barberChannelPrincipal.organizationId,barberChannelPrincipal.conversationId]}).onDelete("restrict"),foreignKey({name:"intent_contact_fk",columns:[t.organizationId,t.contactId],foreignColumns:[contact.organizationId,contact.id]}).onDelete("restrict"),foreignKey({name:"intent_booking_fk",columns:[t.organizationId,t.bookingId],foreignColumns:[booking.organizationId,booking.id]}).onDelete("restrict"),foreignKey({name:"intent_consumed_booking_fk",columns:[t.organizationId,t.consumedBookingId],foreignColumns:[booking.organizationId,booking.id]}).onDelete("restrict"),foreignKey({name:"intent_delivery_fk",columns:[t.organizationId,t.deliveryMessageId],foreignColumns:[message.organizationId,message.id]}).onDelete("restrict"),foreignKey({name:"intent_confirmation_fk",columns:[t.organizationId,t.confirmedMessageId],foreignColumns:[message.organizationId,message.id]}).onDelete("restrict"),check("intent_values_ck",sql`${t.purpose} in ('create','reschedule','cancel') and ${t.status} in ('pending_delivery','awaiting_confirmation','confirmed','consumed','rejected','superseded','expired') and isfinite(${t.expiresAt}) and ${t.expiresAt}>${t.createdAt} and ((${t.purpose}='create' and ${t.bookingId} is null and ${t.bookingVersion} is null) or (${t.purpose}<>'create' and ${t.bookingId} is not null and ${t.bookingVersion}>0)) and (${t.purpose}='cancel' or (${t.offerCipher} is not null and ${t.offerTokenHash} is not null)) and (${t.status} not in ('awaiting_confirmation','confirmed','consumed') or ${t.deliveryMessageId} is not null) and (${t.status} not in ('confirmed','consumed') or ${t.confirmedMessageId} is not null) and (${t.status}<>'consumed' or ${t.consumedBookingId} is not null)`)]);
export const barberAiUsage=pgTable("barber_ai_usage",{
 id:text("id").primaryKey(),organizationId:text("organization_id").notNull().references(()=>organization.id,{onDelete:"restrict"}),conversationId:text("conversation_id").notNull(),operationId:text("operation_id").notNull(),provider:text("provider").notNull(),model:text("model").notNull(),inputTokens:integer("input_tokens"),outputTokens:integer("output_tokens"),calls:integer("calls").notNull().default(1),result:text("result").notNull(),occurredAt:timestamp("occurred_at").notNull().defaultNow(),basis:text("basis",{enum:["reported","simulated","unknown"]}).notNull(),recordedAt:timestamp("recorded_at").notNull().defaultNow(),
},t=>[uniqueIndex("ai_usage_operation_uq").on(t.organizationId,t.operationId),index("ai_usage_org_when_idx").on(t.organizationId,t.recordedAt),foreignKey({name:"ai_usage_conversation_fk",columns:[t.organizationId,t.conversationId],foreignColumns:[conversation.organizationId,conversation.id]}).onDelete("restrict"),check("ai_usage_values_ck",sql`${t.calls}=1 and ${t.basis} in ('reported','simulated','unknown') and ${t.result} in ('success','error','empty') and (${t.inputTokens} is null or ${t.inputTokens}>=0) and (${t.outputTokens} is null or ${t.outputTokens}>=0) and (${t.basis}<>'unknown' or (${t.inputTokens} is null and ${t.outputTokens} is null))`)]);
/* ============================================================
 * Parte 3 — Roles: ajustes del equipo y registro de auditoría
 * ============================================================ */

/** Lo que el dueño decide sobre su equipo. Sin fila = todo apagado. */
export const organizationTeamSetting = pgTable("organization_team_setting", {
  organizationId: text("organization_id").primaryKey().references(() => organization.id, { onDelete: "cascade" }),
  /** Los profesionales ven la grilla de los demás como bloques «Ocupado». */
  professionalsSeeOthers: boolean("professionals_see_others").notNull().default(false),
  /** Parte 6 — Recepción puede cargar movimientos de caja (sin ver totales). */
  receptionFinanceEntry: boolean("reception_finance_entry").notNull().default(false),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/**
 * Quién hizo qué sobre las cuentas: altas, roles, vínculos, accesos y
 * contraseñas. Se guarda el nombre de cada lado además del id, para que el
 * registro siga legible si la cuenta se borra. Lo reutiliza el «entrar como
 * soporte» del superadministrador (Parte 7).
 */
export const auditLog = pgTable("audit_log", {
  id: text("id").primaryKey(),
  organizationId: text("organization_id").notNull().references(() => organization.id, { onDelete: "cascade" }),
  actorUserId: text("actor_user_id").references(() => user.id, { onDelete: "set null" }),
  actorLabel: text("actor_label").notNull(),
  targetUserId: text("target_user_id").references(() => user.id, { onDelete: "set null" }),
  targetLabel: text("target_label"),
  action: text("action").notNull(),
  detail: jsonb("detail").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [index("audit_log_org_created_idx").on(t.organizationId, t.createdAt)]);

/**
 * Parte 4 — Los planes que se venden. Son datos, no código: nombre, módulos y
 * límites se editan desde la pantalla Plataforma. Un límite en null es «sin
 * límite». Los módulos van completos en cada plan (acumulativos por
 * convención, no por herencia: cada plan se puede ajustar suelto).
 */
export const plan = pgTable("plan", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  position: integer("position").notNull(),
  modules: jsonb("modules").$type<string[]>().notNull().default([]),
  maxProfessionals: integer("max_professionals"),
  maxUsers: integer("max_users"),
  aiMessagesPerMonth: integer("ai_messages_per_month"),
  broadcastsPerMonth: integer("broadcasts_per_month"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/**
 * Parte 4 — El plan de cada negocio y sus módulos «a medida» (prendidos a
 * mano por el superadministrador encima del plan). Bajar de plan no borra
 * datos: solo deja de mostrar lo que el plan nuevo no incluye.
 */
export const organizationPlan = pgTable("organization_plan", {
  organizationId: text("organization_id").primaryKey().references(() => organization.id, { onDelete: "cascade" }),
  planId: text("plan_id").notNull().references(() => plan.id),
  extraModules: jsonb("extra_modules").$type<string[]>().notNull().default([]),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
});

/* ============================================================
 * Parte 5 — Confirmación «Confirmo / Necesito cambiar» por WhatsApp
 * ============================================================ */

/** Lo que elige cada negocio. Sin fila: encendida, 24 h antes. */
export const barberConfirmationPolicy = pgTable(
  "barber_confirmation_policy",
  {
    organizationId: text("organization_id").primaryKey().references(() => organization.id, { onDelete: "cascade" }),
    enabled: boolean("enabled").notNull().default(true),
    hoursBefore: integer("hours_before").notNull().default(24),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
    updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
  },
  (t) => [check("confirmation_policy_hours_ck", sql`${t.hoursBefore} in (2, 24, 48)`)]
);

/**
 * Un pedido por turno y por horario: si el turno se mueve, el horario nuevo
 * puede recibir el suyo, y los botones del pedido viejo dejan de valer.
 * Se reclama ANTES de llamar a Meta: nunca dos pedidos del mismo turno.
 */
export const barberConfirmationRequest = pgTable(
  "barber_confirmation_request",
  {
    organizationId: text("organization_id").notNull().references(() => organization.id, { onDelete: "cascade" }),
    bookingId: text("booking_id").notNull(),
    scheduledAt: timestamp("scheduled_at").notNull(),
    status: text("status", { enum: ["claimed", "sent", "failed"] }).notNull().default("claimed"),
    messageId: text("message_id"),
    error: text("error"),
    response: text("response", { enum: ["confirmo", "cambiar"] }),
    requestedAt: timestamp("requested_at").notNull().defaultNow(),
    respondedAt: timestamp("responded_at"),
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.bookingId, t.scheduledAt] }),
    foreignKey({ name: "confirmation_request_booking_fk", columns: [t.organizationId, t.bookingId], foreignColumns: [booking.organizationId, booking.id] }).onDelete("cascade"),
    check("confirmation_request_values_ck", sql`${t.status} in ('claimed','sent','failed') and (${t.response} is null or ${t.response} in ('confirmo','cambiar')) and ((${t.response} is null) = (${t.respondedAt} is null))`),
  ]
);

/* ============================================================
 * Parte 6 — Finanzas básicas: gastos y cierres de caja
 * ============================================================ */

/**
 * Un gasto cargado a mano. No se borra: se anula con motivo. Entra en la
 * caja abierta en el momento en que se carga (`created_at`), si se pagó con
 * efectivo de la caja.
 */
export const barberExpense = pgTable(
  "barber_expense",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id").notNull().references(() => organization.id, { onDelete: "restrict" }),
    amount: numeric("amount").notNull(),
    category: text("category", { enum: ["productos", "alquiler", "servicios", "limpieza", "sueldos", "otros"] }).notNull(),
    detail: text("detail"),
    method: text("method", { enum: ["cash", "other"] }).notNull(),
    status: text("status", { enum: ["valid", "voided"] }).notNull().default("valid"),
    voidReason: text("void_reason"),
    voidedAt: timestamp("voided_at"),
    voidedBy: text("voided_by"),
    voidedByName: text("voided_by_name"),
    createdBy: text("created_by").notNull(),
    createdByName: text("created_by_name").notNull(),
    createdByRole: text("created_by_role").notNull(),
    operationKey: text("operation_key").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("expense_operation_uq").on(t.organizationId, t.createdBy, t.operationKey),
    index("expense_org_created_idx").on(t.organizationId, t.createdAt),
    check(
      "expense_values_ck",
      sql`${t.amount}>0 and ${t.amount}<=99999999999999 and ${t.amount}=trunc(${t.amount}) and ${t.category} in ('productos','alquiler','servicios','limpieza','sueldos','otros') and ${t.method} in ('cash','other') and ${t.status} in ('valid','voided') and (${t.detail} is null or length(${t.detail}) between 1 and 120) and ((${t.status}='voided') = (${t.voidedAt} is not null)) and (${t.status}<>'voided' or length(${t.voidReason}) between 1 and 200)`
    ),
  ]
);

/**
 * Un cierre de caja: la caja va de un cierre al siguiente (`opened_at` es el
 * `closed_at` del anterior; el primero abre al empezar el día en que se usó).
 * Todo queda congelado al cerrar: un cobro o gasto cargado después entra en
 * la caja siguiente. No se borra ni se edita.
 */
export const barberCashClose = pgTable(
  "barber_cash_close",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id").notNull().references(() => organization.id, { onDelete: "restrict" }),
    openedAt: timestamp("opened_at").notNull(),
    closedAt: timestamp("closed_at").notNull(),
    /** Lo que quedó del cierre anterior. */
    openingAmount: numeric("opening_amount").notNull(),
    cashIn: numeric("cash_in").notNull(),
    cashInCount: integer("cash_in_count").notNull(),
    cashOut: numeric("cash_out").notNull(),
    cashOutCount: integer("cash_out_count").notNull(),
    expected: numeric("expected").notNull(),
    counted: numeric("counted").notNull(),
    difference: numeric("difference").notNull(),
    reason: text("reason"),
    withdrawn: numeric("withdrawn").notNull(),
    remaining: numeric("remaining").notNull(),
    /** Recepción cuenta sin ver cuánto debería haber. */
    blind: boolean("blind").notNull().default(false),
    closedBy: text("closed_by").notNull(),
    closedByName: text("closed_by_name").notNull(),
    closedByRole: text("closed_by_role").notNull(),
    operationKey: text("operation_key").notNull(),
  },
  (t) => [
    uniqueIndex("cash_close_opened_uq").on(t.organizationId, t.openedAt),
    uniqueIndex("cash_close_operation_uq").on(t.organizationId, t.operationKey),
    index("cash_close_org_closed_idx").on(t.organizationId, t.closedAt),
    check(
      "cash_close_values_ck",
      sql`${t.closedAt}>${t.openedAt} and ${t.openingAmount}>=0 and ${t.cashIn}>=0 and ${t.cashOut}>=0 and ${t.cashInCount}>=0 and ${t.cashOutCount}>=0 and ${t.counted}>=0 and ${t.counted}<=99999999999999 and ${t.withdrawn}>=0 and ${t.withdrawn}<=${t.counted} and ${t.expected}=${t.openingAmount}+${t.cashIn}-${t.cashOut} and ${t.difference}=${t.counted}-${t.expected} and ${t.remaining}=${t.counted}-${t.withdrawn} and (${t.reason} is null or length(${t.reason}) between 1 and 300)`
    ),
  ]
);
