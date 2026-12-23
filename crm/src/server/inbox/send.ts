import { tieneModulo } from "@/server/planes/modulos";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { newId } from "@/lib/db/ids";
import { graphRequest, MetaApiError, normalizeRecipient } from "@/lib/meta/client";
import { destinatarioMeta, type Destinatario } from "@/lib/meta/destinatario";
import { publish } from "@/server/events/bus";
import {
  getCredentialsByOrg,
  markReconnectRequired,
  type Credentials,
} from "@/server/whatsapp/credentials";
import { isWindowOpen } from "@/server/inbox/window";
import { plainSocialText } from "@/lib/social-text";
import { prepararAudioSaliente } from "@/server/whatsapp/nota-de-voz";
import {
  capabilitiesFor,
  textFits,
  textLimitMessage,
  windowClosedMessage,
} from "@/server/channels/capabilities";
import { serializeMessage } from "@/server/inbox/ingest";
import { conCita, type CitaEncontrada } from "@/server/inbox/quotes";
import {
  saveMediaFile,
  uploadGraphMedia,
  validateOutgoing,
} from "@/server/whatsapp/media";

/** Error tipado del envío; `code` mapea a HTTP en la capa de API. */
export class SendError extends Error {
  code:
    | "sandbox_violation"
    | "not_connected"
    | "reconnect_required"
    | "window_closed"
    /** 022: el canal no admite más mensajes hasta que el cliente escriba. */
    | "message_limit"
    /** 022: el texto no cabe en el canal de esa conversación. */
    | "text_too_long"
    | "meta_error"
    | "meta_unavailable"
    | "upload_failed"
    /** 039: el mensaje a citar no es de aquí, no salió a la plataforma, o el canal no cita. */
    | "reply_unavailable";
  /** 008: presente cuando el fallo ocurrió TRAS persistir el mensaje (failed). */
  messageId?: string;

  constructor(code: SendError["code"], message: string) {
    super(message);
    this.name = "SendError";
    this.code = code;
  }
}

type SendResult = { messageId: string };

type SendTarget = {
  conversation: typeof schema.conversation.$inferSelect;
  /** null cuando el destino no es WhatsApp (014). */
  credentials: Credentials | null;
  /** El destinatario en la forma que Meta espera: `to` o `recipient`. */
  destinatario: Destinatario;
  /** El identificador a secas, para lo que no arma un payload de Graph. */
  recipient: string;
};

/**
 * Pre-flight común de todo envío por la conversación (008): existencia +
 * tenant, sandbox del Laboratorio (ASERCIÓN DURA, FR-031: jamás toca la API
 * real), ventana de 24 h, credenciales y destinatario.
 */
export async function prepareSend(
  conversationId: string,
  organizationId: string,
  /** 024: quién escribe (la extensión humana era de Instagram y Messenger, ya podados). */
  _aiGenerated: boolean = false
): Promise<SendTarget> {
  // Parte 4 — Sin bandeja en el plan (Básico) no sale ningún WhatsApp, por
  // ningún camino: este es el único punto de salida.
  if (!(await tieneModulo(organizationId, "bandeja"))) {
    throw new SendError("not_connected", "El plan de este negocio no incluye WhatsApp");
  }
  const db = getDb();
  const rows = await db
    .select({
      conversation: schema.conversation,
      contact: schema.contact,
    })
    .from(schema.conversation)
    .innerJoin(
      schema.contact,
      eq(schema.conversation.contactId, schema.contact.id)
    )
    .where(eq(schema.conversation.id, conversationId))
    .limit(1);
  const row = rows[0];
  if (!row || row.conversation.organizationId !== organizationId) {
    throw new SendError("meta_error", "Conversación no encontrada");
  }

  if (row.conversation.isTest) {
    throw new SendError(
      "sandbox_violation",
      "Conversación de prueba del Laboratorio: el envío real está prohibido"
    );
  }

  // Instagram, Messenger y TikTok se podaron: una conversación vieja de esos
  // canales no tiene por dónde salir.
  if (row.conversation.channel !== "whatsapp") {
    throw new SendError(
      "not_connected",
      "Este canal no está disponible: el sistema solo envía por WhatsApp"
    );
  }

  // El nucleo no decide la politica: la consulta. WhatsApp exige plantilla
  // fuera de ventana; Instagram etiqueta y sigue; otro canal podria no tener
  // ventana en absoluto.
  const caps = capabilitiesFor(row.conversation.channel);
  if (
    caps.windowMs !== null &&
    caps.outsideWindow === "template" &&
    !isWindowOpen(row.conversation.lastInboundAt)
  ) {
    throw new SendError(
      "window_closed",
      windowClosedMessage(row.conversation.channel)
    );
  }

  const credentials = await getCredentialsByOrg(organizationId);
  if (!credentials) {
    throw new SendError("not_connected", "No hay número de WhatsApp conectado");
  }
  if (credentials.status === "reconnect_required") {
    throw new SendError(
      "reconnect_required",
      "El token de WhatsApp expiró: reconecta el número en Configuración"
    );
  }

  /**
   * 003 — El destinatario, en el campo que Meta espera para cada forma.
   *
   * Un teléfono va en `to`; un BSUID va en `recipient` con
   * `recipient_type: "individual"`. Se mandaba el BSUID en `to` y Meta
   * respondía 131026, que en la bandeja se lee como si el número del cliente
   * no existiera.
   */
  const destinatario = destinatarioMeta(
    row.contact.phone ? normalizeRecipient(row.contact.phone) : null,
    row.contact.waUserId
  );
  const recipient = destinatario
    ? "to" in destinatario
      ? destinatario.to
      : destinatario.recipient
    : null;
  if (!destinatario || !recipient) {
    throw new SendError(
      "meta_error",
      "El contacto no tiene teléfono ni identidad de WhatsApp utilizable"
    );
  }

  return { conversation: row.conversation, credentials, destinatario, recipient };
}

/**
 * 039 — El mensaje al que se responde citando, validado ANTES de enviar: de
 * esta conversación, con id en la plataforma y en un canal que cita. Si no,
 * no se envía: mandarlo sin la cita en silencio haría creer al operador que
 * el cliente verá a qué responde.
 */
async function resolverMensajeCitado(
  target: SendTarget,
  replyToMessageId: string | undefined
): Promise<CitaEncontrada | null> {
  if (!replyToMessageId) return null;
  const caps = capabilitiesFor(target.conversation.channel);
  if (!caps.quoteReplies) {
    throw new SendError(
      "reply_unavailable",
      `${caps.label} no permite responder citando un mensaje`
    );
  }
  const rows = await getDb()
    .select({ message: schema.message, media: schema.mediaAsset })
    .from(schema.message)
    .leftJoin(
      schema.mediaAsset,
      eq(schema.message.mediaAssetId, schema.mediaAsset.id)
    )
    .where(
      and(
        eq(schema.message.organizationId, target.conversation.organizationId),
        eq(schema.message.conversationId, target.conversation.id),
        eq(schema.message.id, replyToMessageId)
      )
    )
    .limit(1);
  const row = rows[0];
  if (!row) {
    throw new SendError(
      "reply_unavailable",
      "El mensaje que quieres citar no es de esta conversación"
    );
  }
  if (!row.message.waMessageId) {
    throw new SendError(
      "reply_unavailable",
      "Ese mensaje no llegó a WhatsApp, así que no se puede citar"
    );
  }
  return row;
}

async function persistOutbound(input: {
  organizationId: string;
  conversationId: string;
  waMessageId: string | null;
  type: string;
  text: string | null;
  /**
   * 014: 'sent' existe porque no todos los canales confirman por webhook.
   * WhatsApp entra como 'pending' y avanza con los `statuses` de Meta;
   * Instagram no manda ese evento salvo que se suscriba aparte, asi que la
   * aceptacion de la plataforma ES la confirmacion. Sin esto el mensaje se
   * queda con el reloj puesto para siempre aunque ya se haya entregado.
   */
  status: "pending" | "sent" | "failed";
  error?: string | null;
  aiGenerated?: boolean;
  origin: "ai" | "operator";
  mediaAssetId?: string | null;
  media?: typeof schema.mediaAsset.$inferSelect | null;
  /** 039: el mensaje citado, ya validado por `resolverMensajeCitado`. */
  cita?: CitaEncontrada | null;
}): Promise<string> {
  const db = getDb();
  const inserted = await db
    .insert(schema.message)
    .values({
      id: newId("message"),
      organizationId: input.organizationId,
      conversationId: input.conversationId,
      waMessageId: input.waMessageId,
      direction: "out",
      type: input.type,
      text: input.text,
      status: input.status,
      error: input.error ?? null,
      aiGenerated: input.aiGenerated ?? false,
      origin: input.origin,
      mediaAssetId: input.mediaAssetId ?? null,
      replyToWaMessageId: input.cita?.message.waMessageId ?? null,
    })
    .returning();
  const message = inserted[0]!;

  await db
    .update(schema.conversation)
    .set({ lastMessageAt: new Date(), updatedAt: new Date() })
    .where(eq(schema.conversation.id, input.conversationId));

  publish(input.organizationId, {
    type: "message.new",
    data: {
      conversationId: input.conversationId,
      message: serializeMessage(message, input.media ?? null, input.cita ?? null),
    },
  });

  return message.id;
}

/** Envía un mensaje de texto libre por WhatsApp. */
export async function sendText(input: {
  conversationId: string;
  organizationId: string;
  text: string;
  aiGenerated?: boolean;
  /** 039: id local del mensaje al que se responde citando. */
  replyToMessageId?: string;
}): Promise<SendResult> {
  const target = await prepareSend(
    input.conversationId,
    input.organizationId,
    input.aiGenerated ?? false
  );
  const { credentials } = target;
  const canal = target.conversation.channel;

  // 024: la IA escribe con formato de WhatsApp (y a veces Markdown). En un
  // canal que no lo dibuja se le quitan las marcas ANTES de medir, enviar y
  // guardar: lo que queda en el hilo es lo que el cliente leyó. Lo que escribe
  // una persona no se toca.
  const text =
    input.aiGenerated && capabilitiesFor(canal).textFormat === "plain"
      ? plainSocialText(input.text)
      : input.text;

  // 022: el límite de longitud es del canal. WhatsApp y TikTok lo declaran en
  // caracteres y se comprueba aquí, antes de llamar a nadie; Instagram y
  // Messenger (en bytes) lo siguen comprobando en su propio camino.
  if (capabilitiesFor(canal).maxTextChars !== null && !textFits(canal, text)) {
    throw new SendError("text_too_long", textLimitMessage(canal));
  }

  const cita = await resolverMensajeCitado(target, input.replyToMessageId);

  const waMessageId = await callGraphSend(
          credentials!,
          conCita(
            {
              messaging_product: "whatsapp",
              ...target.destinatario,
              type: "text",
              text: { body: text },
            },
            cita?.message.waMessageId
          )
        );

  const messageId = await persistOutbound({
    organizationId: input.organizationId,
    conversationId: input.conversationId,
    waMessageId,
    type: "text",
    text,
    // Un canal sin acuses de entrega confirma al aceptar; uno con acuses
    // avanza despues por webhook. Sin esta distincion el mensaje se queda
    // con el reloj puesto para siempre.
    status: capabilitiesFor(target.conversation.channel).deliveryReceipts
      ? "pending"
      : "sent",
    aiGenerated: input.aiGenerated,
    origin: input.aiGenerated ? "ai" : "operator",
    cita,
  });

  return { messageId };
}

/**
 * Parte 5 — Envía un mensaje interactivo de WhatsApp (botón con enlace o
 * botones de respuesta) armado por el sistema, no por el modelo. Solo dentro
 * de la ventana de 24 h, como cualquier mensaje de sesión. En el hilo queda
 * `text`: lo que el cliente lee, con los rótulos de los botones.
 */
export async function sendInteractive(input: {
  conversationId: string;
  organizationId: string;
  interactive: Record<string, unknown>;
  text: string;
}): Promise<SendResult> {
  const target = await prepareSend(input.conversationId, input.organizationId, true);
  if (!target.credentials) {
    throw new SendError("meta_error", "Este canal no admite botones");
  }
  const waMessageId = await callGraphSend(target.credentials, {
    messaging_product: "whatsapp",
    ...target.destinatario,
    type: "interactive",
    interactive: input.interactive,
  });
  const messageId = await persistOutbound({
    organizationId: input.organizationId,
    conversationId: input.conversationId,
    waMessageId,
    type: "interactive",
    text: input.text,
    status: "pending",
    aiGenerated: true,
    origin: "ai",
  });
  return { messageId };
}

/**
 * 008 — Envía un adjunto de archivo (imagen/video/audio/documento).
 * El archivo queda ANTES en el volumen local (fuente durable de la preview);
 * si Graph falla tras eso, el mensaje se persiste `failed` (visible en el
 * hilo, nunca se pierde en silencio) y el SendError lleva `messageId`.
 */
export async function sendMediaMessage(input: {
  conversationId: string;
  organizationId: string;
  file: { data: Buffer; mimeType: string; fileName?: string };
  caption?: string;
  /** 039: id local del mensaje al que se responde citando. */
  replyToMessageId?: string;
  /** 044: grabado en el compositor; sale como nota de voz si es Ogg/Opus. */
  voz?: boolean;
}): Promise<SendResult> {
  // 044: un WebM grabado se pasa a Ogg antes de validar (WhatsApp no acepta WebM).
  const audio = input.file.mimeType.startsWith("audio/")
    ? prepararAudioSaliente(input.file, input.voz === true)
    : { file: input.file, voice: false };
  const file = audio.file;
  // Validación previa (FR-007): tipo y tamaño antes de tocar disco o red.
  const kind = validateOutgoing(file.mimeType, file.data.byteLength);

  const target = await prepareSend(input.conversationId, input.organizationId);
  const { credentials } = target;
  const sendCaps = capabilitiesFor(target.conversation.channel);
  if (!sendCaps.outboundMedia) {
    throw new SendError(
      "meta_error",
      `Todavía no se pueden enviar adjuntos por ${sendCaps.label}; manda el texto`
    );
  }
  const cita = await resolverMensajeCitado(target, input.replyToMessageId);

  const db = getDb();
  const assetId = newId("mediaAsset");
  const storagePath = await saveMediaFile(
    input.organizationId,
    assetId,
    file.data,
    file.mimeType
  );
  const assetRows = await db
    .insert(schema.mediaAsset)
    .values({
      id: assetId,
      organizationId: input.organizationId,
      kind,
      mimeType: file.mimeType,
      fileName: file.fileName ?? null,
      fileSize: file.data.byteLength,
      caption: input.caption ?? null,
      storagePath,
      fetchStatus: "available",
    })
    .returning();
  const asset = assetRows[0]!;

  try {
    const waMediaId = await uploadGraphMedia(credentials!, file);
    await db
      .update(schema.mediaAsset)
      .set({ waMediaId, updatedAt: new Date() })
      .where(eq(schema.mediaAsset.id, assetId));

    const mediaPayload: Record<string, unknown> = { id: waMediaId };
    if (input.caption && kind !== "audio") mediaPayload.caption = input.caption;
    if (kind === "audio" && audio.voice) mediaPayload.voice = true;
    if (kind === "document" && file.fileName) {
      mediaPayload.filename = file.fileName;
    }
    const waMessageId = await callGraphSend(
      credentials!,
      conCita(
        {
          messaging_product: "whatsapp",
          ...target.destinatario,
          type: kind,
          [kind]: mediaPayload,
        },
        cita?.message.waMessageId
      )
    );

    const messageId = await persistOutbound({
      organizationId: input.organizationId,
      conversationId: input.conversationId,
      waMessageId,
      type: kind,
      text: null,
      status: "pending",
      origin: "operator",
      mediaAssetId: assetId,
      media: asset,
      cita,
    });
    return { messageId };
  } catch (err) {
    let sendErr: SendError;
    if (err instanceof SendError) {
      sendErr = err;
    } else if (err instanceof MetaApiError && err.isAuthError) {
      // Mismo criterio que el texto: SOLO 401/código 190 (fix 2026-08-04).
      await markReconnectRequired(input.organizationId);
      sendErr = new SendError(
        "reconnect_required",
        "El token de WhatsApp expiró: reconecta el número en Configuración"
      );
    } else {
      sendErr = new SendError(
        "upload_failed",
        "No se pudo subir el adjunto a WhatsApp"
      );
    }
    // El contenido NO se pierde: mensaje failed con el asset ya en disco.
    sendErr.messageId = await persistOutbound({
      organizationId: input.organizationId,
      conversationId: input.conversationId,
      waMessageId: null,
      type: kind,
      text: null,
      status: "failed",
      error: sendErr.message,
      origin: "operator",
      mediaAssetId: assetId,
      media: asset,
      cita,
    });
    throw sendErr;
  }
}

export type LocationInput = {
  latitude: number;
  longitude: number;
  name?: string;
  address?: string;
};

export type ContactInput = { name: string; phone: string };

/** 008 — Envía una ubicación o contactos (payload estructurado, sin archivo). */
export async function sendStructured(
  input: {
    conversationId: string;
    organizationId: string;
    /** 039: id local del mensaje al que se responde citando. */
    replyToMessageId?: string;
  } & (
    | { kind: "location"; location: LocationInput }
    | { kind: "contacts"; contacts: ContactInput[] }
  )
): Promise<SendResult> {
  const target = await prepareSend(
    input.conversationId,
    input.organizationId
  );
  // Ubicaciones y contactos son mensajes de WhatsApp: en los demás canales no
  // hay credenciales de WhatsApp que usar y Graph los rechazaría.
  if (!target.credentials) {
    throw new SendError(
      "meta_error",
      "Este canal no admite ubicaciones ni contactos; manda el texto"
    );
  }
  const cita = await resolverMensajeCitado(target, input.replyToMessageId);

  const payload =
    input.kind === "location"
      ? { type: "location", location: input.location }
      : {
          type: "contacts",
          contacts: input.contacts.map((c) => ({
            name: { formatted_name: c.name, first_name: c.name },
            phones: [{ phone: c.phone, type: "CELL" }],
          })),
        };

  const waMessageId = await callGraphSend(
    target.credentials,
    conCita(
      {
        messaging_product: "whatsapp",
        ...target.destinatario,
        ...payload,
      },
      cita?.message.waMessageId
    )
  );

  const db = getDb();
  const assetRows = await db
    .insert(schema.mediaAsset)
    .values({
      id: newId("mediaAsset"),
      organizationId: input.organizationId,
      kind: input.kind,
      payload: input.kind === "location" ? input.location : input.contacts,
      fetchStatus: "available",
    })
    .returning();
  const asset = assetRows[0]!;

  const messageId = await persistOutbound({
    organizationId: input.organizationId,
    conversationId: input.conversationId,
    waMessageId,
    type: input.kind,
    text: null,
    status: "pending",
    origin: "operator",
    mediaAssetId: asset.id,
    media: asset,
    cita,
  });
  return { messageId };
}

/** Llama a Graph /messages y traduce errores de Meta a SendError. */
export async function callGraphSend(
  credentials: Credentials,
  payload: unknown
): Promise<string> {
  try {
    const res = await graphRequest<{ messages?: { id: string }[] }>(
      `${credentials.phoneNumberId}/messages`,
      { method: "POST", token: credentials.token, body: payload }
    );
    const id = res.messages?.[0]?.id;
    if (!id) throw new SendError("meta_error", "Meta no devolvió ID de mensaje");
    return id;
  } catch (err) {
    if (err instanceof MetaApiError) {
      if (err.isAuthError) {
        await markReconnectRequired(credentials.organizationId);
        throw new SendError(
          "reconnect_required",
          "El token de WhatsApp expiró: reconecta el número en Configuración"
        );
      }
      if (err.status === 0 || err.status >= 500) {
        throw new SendError("meta_unavailable", "Meta no está disponible ahora");
      }
      throw new SendError("meta_error", err.message);
    }
    throw err;
  }
}
