"""Entrega durable de metadata de consumo; nunca guarda mensajes ni prompts."""
from __future__ import annotations
import logging
from typing import Any
logger=logging.getLogger("nea.barberia.usage")
async def record(ctx:Any,runtime:Any,events:list[dict[str,Any]])->None:
    for event in events:
        await ctx.store.queue_barber_usage({**event,"conversationId":runtime._crm_conv_id})
    for payload in await ctx.store.pending_barber_usage():
        try:
            conv=payload["conversationId"]
            await ctx.crm.barberia_request("POST","usage",conv,{k:v for k,v in payload.items() if k!="conversationId"})
            await ctx.store.delivered_barber_usage(payload["operationId"])
        except Exception:
            logger.warning("consumo pendiente de entrega; no se repite la llamada al proveedor")
            break